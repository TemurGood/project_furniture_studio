import type {
  CatalogItem,
  CollisionReason,
  Lang,
  Placement,
  Room,
  Rotation,
  Size3,
} from './types';
import { checkPlacement } from './collide/check';
import { findPlace } from './collide/findPlace';
import { footprint, nextRotation } from './collide/aabb';
import { cmToM, snapCm, uid } from './units';
import { loadLang, saveLang, t } from './i18n';
import type { ApartmentSale, ApartmentUnit, Building, Facade, InteriorWall, Zone } from './building/types';
import { generateBuilding, mulberry } from './building/generate';
import { type DoorDef, type WalkSpaceKind } from './building/doors';
import { restagePlacements } from './building/restage';
import { buildFloorWorld, buildParkingWorld, type Volume } from './building/floorWorld';

export type Listener = () => void;

export interface AppState {
  lang: Lang;
  room: Room;
  userHeightCm: number;
  catalog: CatalogItem[];
  placements: Placement[];
  selectedId: string | null;
  pickerCatalogId: string | null;
  pickerSize: Size3;
  violations: Record<string, CollisionReason>;
  walkMode: boolean;
  placeholderNote: boolean;
  building: Building;
  selectedFloor: number;
  selectedUnitId: string | null;
  interiorWalls: InteriorWall[];
  zones: Zone[];
  facades: Facade[];
  spawn: { x: number; z: number };
  walkSpace: WalkSpaceKind;
  walkFloor: number;
  doors: DoorDef[];
  spaceLabel: { ru: string; uz: string };
  volumes: Volume[];
  unitSpawns: Record<string, { x: number; z: number }>;
  walkResume: { x: number; z: number } | null;
}

const DEFAULT_ROOM: Room = { width: 400, length: 500, height: 270 };

function catalogName(catalog: CatalogItem[], id: string, lang: Lang): string {
  const item = catalog.find((c) => c.id === id);
  return item ? item.name[lang] : id;
}

export class Store {
  state: AppState;
  private listeners = new Set<Listener>();

  constructor(catalog: CatalogItem[], sales: ApartmentSale[] = []) {
    const first = catalog[0];
    const building = generateBuilding(sales);
    const firstUnit = building.units[0]!;
    this.state = {
      lang: loadLang(),
      room: { ...DEFAULT_ROOM },
      userHeightCm: 170,
      catalog,
      placements: [],
      selectedId: null,
      pickerCatalogId: first?.id ?? null,
      pickerSize: first ? { ...first.defaultSize } : { width: 100, height: 80, length: 100 },
      violations: {},
      walkMode: false,
      placeholderNote: true,
      building,
      selectedFloor: 1,
      selectedUnitId: firstUnit.id,
      interiorWalls: [],
      zones: [],
      facades: [...firstUnit.slot.facades],
      spawn: { x: 80, z: 80 },
      walkSpace: 'unit',
      walkFloor: 1,
      doors: [],
      spaceLabel: { ru: 'Квартира', uz: 'Kvartira' },
      volumes: [],
      unitSpawns: {},
      walkResume: null,
    };
    this.loadLivingFloor(firstUnit.floor, false, 'unit', firstUnit.id);
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  private recheckAll(): void {
    const { placements, room, catalog, lang } = this.state;
    const violations: Record<string, CollisionReason> = {};
    for (const p of placements) {
      const reason = checkPlacement(
        p,
        room,
        placements,
        (cid) => catalogName(catalog, cid, lang),
      );
      if (reason) violations[p.id] = reason;
    }
    this.state.violations = violations;
  }

  setLang(lang: Lang): void {
    this.state.lang = lang;
    saveLang(lang);
    this.recheckAll();
    this.emit();
  }

  setRoom(partial: Partial<Room>): void {
    this.state.room = {
      width: snapCm(partial.width ?? this.state.room.width),
      length: snapCm(partial.length ?? this.state.room.length),
      height: snapCm(partial.height ?? this.state.room.height),
    };
    this.recheckAll();
    this.emit();
  }

  setUserHeight(cm: number): void {
    this.state.userHeightCm = snapCm(Math.max(100, Math.min(230, cm)));
    this.emit();
  }

  setPickerCatalog(id: string): void {
    const item = this.state.catalog.find((c) => c.id === id);
    if (!item) return;
    this.state.pickerCatalogId = id;
    this.state.pickerSize = { ...item.defaultSize };
    this.emit();
  }

  setPickerSize(partial: Partial<Size3>): void {
    this.state.pickerSize = {
      width: snapCm(partial.width ?? this.state.pickerSize.width),
      height: snapCm(partial.height ?? this.state.pickerSize.height),
      length: snapCm(partial.length ?? this.state.pickerSize.length),
    };
    this.emit();
  }

  select(id: string | null): void {
    this.state.selectedId = id;
    // Keep catalog highlight / picker sizes in sync with the selected placement
    if (id) {
      const p = this.state.placements.find((x) => x.id === id);
      const item = p ? this.state.catalog.find((c) => c.id === p.catalogId) : undefined;
      if (p && item) {
        this.state.pickerCatalogId = item.id;
        this.state.pickerSize = { ...p.size };
      }
    }
    this.emit();
  }

  setWalkMode(on: boolean): void {
    this.state.walkMode = on;
    this.emit();
  }

  addFromPicker(): Placement | null {
    const { pickerCatalogId, pickerSize, room, placements } = this.state;
    if (!pickerCatalogId) return null;
    const size = { ...pickerSize };
    const id = uid('furn');
    const draft: Placement = {
      id,
      catalogId: pickerCatalogId,
      size,
      x: 0,
      z: 0,
      rotation: 0,
    };
    const result = findPlace(draft, room, placements, { x: room.width / 2, z: room.length / 2 });
    if (result.ok) {
      draft.x = result.x;
      draft.z = result.z;
      draft.rotation = result.rotation;
    } else {
      // Place at origin even if invalid so user can see / find-place
      draft.x = 0;
      draft.z = 0;
    }
    this.state.placements = [...placements, draft];
    this.state.selectedId = id;
    this.recheckAll();
    this.emit();
    return draft;
  }

  updatePlacement(id: string, patch: Partial<Pick<Placement, 'x' | 'z' | 'rotation' | 'size'>>): void {
    this.state.placements = this.state.placements.map((p) => {
      if (p.id !== id) return p;
      return {
        ...p,
        ...patch,
        x: patch.x !== undefined ? snapCm(patch.x) : p.x,
        z: patch.z !== undefined ? snapCm(patch.z) : p.z,
        size: patch.size
          ? {
              width: snapCm(patch.size.width),
              height: snapCm(patch.size.height),
              length: snapCm(patch.size.length),
            }
          : p.size,
      };
    });
    this.recheckAll();
    this.emit();
  }

  rotateSelected(): void {
    const id = this.state.selectedId;
    if (!id) return;
    const p = this.state.placements.find((x) => x.id === id);
    if (!p) return;
    this.updatePlacement(id, { rotation: nextRotation(p.rotation) });
  }

  removeSelected(): void {
    const id = this.state.selectedId;
    if (!id) return;
    this.state.placements = this.state.placements.filter((p) => p.id !== id);
    this.state.selectedId = null;
    this.recheckAll();
    this.emit();
  }

  updateSelectedSize(partial: Partial<Size3>): void {
    const id = this.state.selectedId;
    if (!id) return;
    const p = this.state.placements.find((x) => x.id === id);
    if (!p) return;
    this.updatePlacement(id, {
      size: {
        width: partial.width ?? p.size.width,
        height: partial.height ?? p.size.height,
        length: partial.length ?? p.size.length,
      },
    });
  }

  findPlaceSelected(): { ok: boolean; messageKey: string; vars?: Record<string, string | number> } {
    const id = this.state.selectedId;
    if (!id) return { ok: false, messageKey: 'empty.cta' };
    const p = this.state.placements.find((x) => x.id === id);
    if (!p) return { ok: false, messageKey: 'empty.cta' };
    const others = this.state.placements.filter((x) => x.id !== id);
    const result = findPlace(p, this.state.room, others, { x: p.x, z: p.z });
    if (result.ok) {
      this.updatePlacement(id, { x: result.x, z: result.z, rotation: result.rotation });
      return { ok: true, messageKey: 'toast.findOk' };
    }
    if (result.reason === 'too-large') {
      const axisKey =
        result.axis === 'both'
          ? 'axis.both'
          : result.axis === 'length'
            ? 'axis.length'
            : 'axis.width';
      return {
        ok: false,
        messageKey: 'toast.findFailLarge',
        vars: {
          n: result.shortfallCm,
          axis: t(this.state.lang, axisKey),
        },
      };
    }
    return {
      ok: false,
      messageKey: 'toast.findFailBlocked',
      vars: { n: result.shortfallCm },
    };
  }

  getSelected(): Placement | undefined {
    return this.state.placements.find((p) => p.id === this.state.selectedId);
  }

  getCatalogItem(id: string): CatalogItem | undefined {
    return this.state.catalog.find((c) => c.id === id);
  }

  nameOf(catalogId: string): string {
    return catalogName(this.state.catalog, catalogId, this.state.lang);
  }

  getSelectedUnit(): ApartmentUnit | undefined {
    return this.state.building.units.find((u) => u.id === this.state.selectedUnitId);
  }

  setFloor(floor: number): void {
    const f = Math.max(0, Math.min(this.state.building.floors, Math.round(floor)));
    this.state.selectedFloor = f;
    if (this.state.walkMode) {
      const here =
        (f === 0 && this.state.walkSpace === 'parking') ||
        (f > 0 && this.state.walkSpace === 'floor' && this.state.walkFloor === f);
      if (here) {
        this.emit();
        return;
      }
      this.rideElevator(f);
      return;
    }
    if (f === 0) this.loadParking(false);
    else this.loadLivingFloor(f, false, 'corridor');
    this.emit();
  }

  selectUnit(id: string, keepWalk = false): void {
    const unit = this.state.building.units.find((u) => u.id === id);
    if (!unit) return;
    this.state.selectedFloor = unit.floor;
    this.state.selectedUnitId = unit.id;
    const sameFloor = this.state.walkSpace === 'floor' && this.state.walkFloor === unit.floor;
    if (sameFloor) {
      if (!this.state.walkMode) this.spawnAtSelectedUnit();
      this.emit();
      return;
    }
    this.loadLivingFloor(unit.floor, keepWalk || this.state.walkMode, 'unit', unit.id);
    this.emit();
  }

  noteWalkUnit(unitId: string | undefined): void {
    if (!unitId || unitId === this.state.selectedUnitId) return;
    this.state.selectedUnitId = unitId;
    const unit = this.getSelectedUnit();
    this.state.facades = unit ? [...unit.slot.facades] : [];
    this.emit();
  }

  toggleDoor(id: string): void {
    this.state.doors = this.state.doors.map((d) => (d.id === id ? { ...d, open: !d.open } : d));
    this.emit();
  }

  restageFurniture(): void {
    if (this.state.walkSpace !== 'unit' && this.state.walkSpace !== 'floor') return;
    const rnd = mulberry(Date.now() & 0xfffffff);
    this.state.placements = restagePlacements(
      this.state.placements,
      this.state.zones,
      this.state.doors,
      this.state.interiorWalls,
      this.state.room.width,
      this.state.room.length,
      rnd,
    );
    this.recheckAll();
    this.emit();
  }

  rideElevator(floor: number): void {
    const f = Math.max(0, Math.min(this.state.building.floors, floor));
    this.state.walkFloor = f;
    this.state.selectedFloor = f === 0 ? 0 : f;
    if (f === 0) {
      this.loadParking(true);
      const ev = this.state.volumes.find((v) => v.kind === 'elevator');
      if (ev) {
        const sp = { x: ev.x + 70, z: ev.z + ev.l / 2 };
        this.state.spawn = sp;
        this.state.walkResume = sp;
      }
    } else this.loadLivingFloor(f, true, 'elevator');
    this.emit();
  }

  enterPortal(door: DoorDef): void {
    const p = door.portal;
    if (!p) return;
    const keep = this.state.walkMode;
    const dest = p.floor ?? this.state.walkFloor;
    if (p.space === 'parking' || dest === 0) {
      this.loadParking(keep);
      if (p.spawn) this.state.spawn = { ...p.spawn };
      this.emit();
      return;
    }
    let spawn: 'unit' | 'corridor' | 'elevator' | 'stair-up' | 'stair-down' | 'stair-mid' = 'corridor';
    if (p.space === 'elevator') spawn = 'elevator';
    else if (p.space === 'unit') spawn = 'unit';
    else if (p.space === 'stairs' || p.space === 'floor') spawn = 'stair-mid';
    this.loadLivingFloor(dest, keep, spawn, p.unitId);
    this.emit();
  }

  loadParking(keepWalk: boolean): void {
    const bp = buildParkingWorld();
    this.state.walkSpace = 'parking';
    this.state.walkFloor = 0;
    this.state.selectedFloor = 0;
    this.state.room = { ...bp.room };
    this.state.interiorWalls = bp.walls;
    this.state.zones = bp.zones;
    this.state.doors = bp.doors;
    this.state.spawn = { ...bp.stairDownSpawn };
    this.state.facades = [];
    this.state.placements = [];
    this.state.selectedId = null;
    this.state.spaceLabel = bp.label;
    this.state.volumes = bp.volumes;
    this.state.unitSpawns = {};
    this.state.walkResume = { ...bp.stairDownSpawn };
    if (!keepWalk) this.state.walkMode = false;
    this.state.violations = {};
  }

  goToHallway(): void {
    if (this.state.walkMode && this.state.walkSpace === 'floor') {
      this.emit();
      return;
    }
    const floor = this.getSelectedUnit()?.floor ?? (this.state.walkFloor || 1);
    this.loadLivingFloor(Math.max(1, floor), this.state.walkMode, 'corridor');
    this.emit();
  }

  spawnAtSelectedUnit(): void {
    const id = this.state.selectedUnitId;
    const sp = id ? this.state.unitSpawns[id] : undefined;
    if (sp) this.state.spawn = { ...sp };
  }

  inElevator(xM: number, zM: number): boolean {
    const v = this.state.volumes.find((vol) => vol.kind === 'elevator');
    if (!v) return this.state.walkSpace === 'elevator';
    const doorInset = 0.45;
    return (
      xM > cmToM(v.x) + doorInset &&
      xM < cmToM(v.x + v.w) - 0.12 &&
      zM > cmToM(v.z) + 0.12 &&
      zM < cmToM(v.z + v.l) - 0.12
    );
  }

  volumeAt(xM: number, zM: number): Volume | undefined {
    const pad = 0.04;
    const hits = this.state.volumes.filter(
      (v) =>
        xM >= cmToM(v.x) - pad &&
        xM <= cmToM(v.x + v.w) + pad &&
        zM >= cmToM(v.z) - pad &&
        zM <= cmToM(v.z + v.l) + pad,
    );
    hits.sort((a, b) => a.w * a.l - b.w * b.l);
    return hits[0];
  }

  walkLocation(xM: number, zM: number): { title: string; detail: string } {
    const lang = this.state.lang;
    const floor = this.state.walkFloor;
    const floorTxt =
      floor === 0
        ? t(lang, 'hud.parking')
        : t(lang, 'hud.floor', { n: floor });
    const vol = this.volumeAt(xM, zM);
    const zone = this.state.zones
      .filter(
        (z) =>
          xM >= cmToM(z.x) &&
          xM <= cmToM(z.x + z.w) &&
          zM >= cmToM(z.z) &&
          zM <= cmToM(z.z + z.l),
      )
      .sort((a, b) => a.w * a.l - b.w * b.l)[0];
    if (this.state.walkSpace === 'parking' || vol?.kind === 'parking') {
      return { title: floorTxt, detail: t(lang, 'hud.parking') };
    }
    if (vol?.kind === 'elevator') {
      return { title: floorTxt, detail: t(lang, 'hud.elevator') };
    }
    if (vol?.kind === 'stairs') {
      return { title: floorTxt, detail: t(lang, 'hud.stairs') };
    }
    if (vol?.kind === 'apt' && vol.unitId) {
      const unit = this.state.building.units.find((u) => u.id === vol.unitId);
      const apt = unit ? t(lang, 'hud.apt', { n: unit.number }) : t(lang, 'hud.apt', { n: vol.unitId });
      const room = zone ? zone.name[lang] : t(lang, 'hud.inside');
      return { title: `${floorTxt} · ${apt}`, detail: room };
    }
    if (vol?.kind === 'corridor') {
      return { title: floorTxt, detail: t(lang, 'hud.corridor') };
    }
    return { title: floorTxt, detail: this.state.spaceLabel[lang] };
  }

  private loadLivingFloor(
    floor: number,
    keepWalk: boolean,
    spawn: 'unit' | 'corridor' | 'elevator' | 'stair-up' | 'stair-down' | 'stair-mid',
    unitId?: string,
  ): void {
    const f = Math.max(1, Math.min(this.state.building.floors, floor));
    const world = buildFloorWorld(this.state.building, f, this.state.catalog, unitId ?? this.state.selectedUnitId);
    this.state.walkSpace = 'floor';
    this.state.walkFloor = f;
    this.state.selectedFloor = f;
    this.state.room = { ...world.room };
    this.state.interiorWalls = world.walls;
    this.state.zones = world.zones;
    this.state.doors = world.doors;
    this.state.volumes = world.volumes;
    this.state.unitSpawns = { ...world.unitSpawns };
    this.state.placements = world.placements;
    this.state.selectedId = null;
    this.state.spaceLabel = { ...world.label };
    const unit = this.getSelectedUnit();
    this.state.facades = unit ? [...unit.slot.facades] : [];
    if (spawn === 'unit' && unitId && world.unitSpawns[unitId]) this.state.spawn = { ...world.unitSpawns[unitId]! };
    else if (spawn === 'elevator') this.state.spawn = { ...world.elevatorSpawn };
    else if (spawn === 'stair-up') this.state.spawn = { ...world.stairUpSpawn };
    else if (spawn === 'stair-down') this.state.spawn = { ...world.stairDownSpawn };
    else if (spawn === 'stair-mid') this.state.spawn = { ...world.stairMidSpawn };
    else this.state.spawn = { ...world.corridorSpawn };
    if (!keepWalk) this.state.walkMode = false;
    this.state.walkResume = spawn === 'elevator' ? { ...world.elevatorSpawn } : null;
    this.recheckAll();
  }

  climbStairs(dir: 1 | -1): void {
    const dest = this.state.walkFloor + dir;
    if (dest < 1) {
      this.loadParking(true);
      this.emit();
      return;
    }
    if (dest > this.state.building.floors) return;
    const fromPark = this.state.walkFloor === 0;
    this.loadLivingFloor(dest, true, fromPark ? 'stair-down' : 'stair-mid');
    const st = this.state.volumes.find((v) => v.kind === 'stairs');
    const corr = this.state.volumes.find((v) => v.kind === 'corridor');
    if (fromPark && st) {
      this.state.walkResume = {
        x: st.x + st.w * 0.25,
        z: st.z + st.l - 90,
      };
    } else if (st && corr) {
      this.state.walkResume = {
        x: corr.x + 90,
        z: st.z + st.l * 0.5,
      };
    }
    this.emit();
  }

  footprintOf(p: Placement): { w: number; l: number } {
    return footprint(p.size, p.rotation);
  }

  violationMessage(reason: CollisionReason): string {
    const lang = this.state.lang;
    if (reason.kind === 'wall') {
      return t(lang, 'toast.wallOverflow', {
        n: reason.shortfallCm,
        axis: t(lang, reason.axis === 'width' ? 'axis.width' : 'axis.length'),
      });
    }
    return t(lang, 'toast.overlap', { name: reason.otherName });
  }
}

export type { Rotation };
