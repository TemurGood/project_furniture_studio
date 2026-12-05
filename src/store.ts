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
import { snapCm, uid } from './units';
import { loadLang, saveLang, t } from './i18n';
import type { ApartmentUnit, Building, Facade, InteriorWall, Zone } from './building/types';
import { generateBuilding } from './building/generate';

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
}

const DEFAULT_ROOM: Room = { width: 400, length: 500, height: 270 };

function catalogName(catalog: CatalogItem[], id: string, lang: Lang): string {
  const item = catalog.find((c) => c.id === id);
  return item ? item.name[lang] : id;
}

export class Store {
  state: AppState;
  private listeners = new Set<Listener>();

  constructor(catalog: CatalogItem[]) {
    const first = catalog[0];
    const building = generateBuilding();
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
    };
    this.applyUnit(firstUnit, false);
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
    const f = Math.max(1, Math.min(this.state.building.floors, Math.round(floor)));
    this.state.selectedFloor = f;
    this.emit();
  }

  selectUnit(id: string): void {
    const unit = this.state.building.units.find((u) => u.id === id);
    if (!unit) return;
    this.state.selectedFloor = unit.floor;
    this.state.selectedUnitId = unit.id;
    this.applyUnit(unit, true);
  }

  private applyUnit(unit: ApartmentUnit, emit: boolean): void {
    const { layout } = unit;
    this.state.room = { ...layout.room };
    this.state.interiorWalls = layout.walls;
    this.state.zones = layout.zones;
    this.state.facades = [...unit.slot.facades];
    this.state.spawn = { ...layout.spawn };
    this.state.placements = layout.furniture.map((spec, i) => {
      const item = this.state.catalog.find((c) => c.id === spec.catalogId);
      const size = spec.size ?? (item ? { ...item.defaultSize } : { width: 80, height: 80, length: 80 });
      const { w, l } = footprint(size, spec.rotation);
      const x = snapCm(Math.max(0, Math.min(spec.x, layout.room.width - w)));
      const z = snapCm(Math.max(0, Math.min(spec.z, layout.room.length - l)));
      return {
        id: `${unit.id}-${spec.catalogId}-${i}`,
        catalogId: spec.catalogId,
        size,
        x,
        z,
        rotation: spec.rotation,
      };
    });
    this.state.selectedId = null;
    this.state.walkMode = false;
    this.recheckAll();
    if (emit) this.emit();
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
