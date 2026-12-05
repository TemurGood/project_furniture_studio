import { footprint } from '../collide/aabb';
import type { CatalogItem, Placement, Room } from '../types';
import { snapCm } from '../units';
import {
  doorFromWall,
  entranceDoor,
  type DoorDef,
} from './doors';
import { keepClearOfDoors } from './restage';
import { unitsOnFloor } from './generate';
import type { ApartmentUnit, Building, InteriorWall, Zone } from './types';

export interface Volume {
  x: number;
  z: number;
  w: number;
  l: number;
  kind: 'apt' | 'corridor' | 'elevator' | 'stairs' | 'parking';
  unitId?: string;
}

export interface FloorWorld {
  room: Room;
  walls: InteriorWall[];
  zones: Zone[];
  doors: DoorDef[];
  placements: Placement[];
  volumes: Volume[];
  spawn: { x: number; z: number };
  label: { ru: string; uz: string };
  elevatorSpawn: { x: number; z: number };
  corridorSpawn: { x: number; z: number };
  unitSpawns: Record<string, { x: number; z: number }>;
  stairUpSpawn: { x: number; z: number };
  stairDownSpawn: { x: number; z: number };
  stairMidSpawn: { x: number; z: number };
}

type Xf = { ox: number; oz: number; rot: 0 | 180 };

function toWorld(x: number, z: number, xf: Xf): { x: number; z: number } {
  if (xf.rot === 180) return { x: xf.ox - x, z: xf.oz - z };
  return { x: xf.ox + x, z: xf.oz + z };
}

function xformWall(w: InteriorWall, xf: Xf): InteriorWall {
  const a = toWorld(w.x, w.z, xf);
  const b = toWorld(w.x + w.dx, w.z + w.dz, xf);
  const x = Math.min(a.x, b.x);
  const z = Math.min(a.z, b.z);
  const dx = Math.abs(a.x - b.x);
  const dz = Math.abs(a.z - b.z);
  let door = w.door;
  if (door && xf.rot === 180) {
    const len = (w.dx || w.dz) || 1;
    door = { offset: Math.max(0, len - door.offset - door.width), width: door.width };
  }
  return { x, z, dx, dz, thickness: w.thickness, door };
}

function xformDoor(d: DoorDef, xf: Xf): DoorDef {
  const p = toWorld(d.x, d.z, xf);
  return {
    ...d,
    x: p.x,
    z: p.z,
    hinge: (xf.rot === 180 ? -d.hinge : d.hinge) as 1 | -1,
    portal: undefined,
  };
}

function shiftAll(world: Omit<FloorWorld, 'room' | 'label'>, dx: number, dz: number): void {
  for (const w of world.walls) {
    w.x += dx;
    w.z += dz;
  }
  for (const z of world.zones) {
    z.x += dx;
    z.z += dz;
  }
  for (const d of world.doors) {
    d.x += dx;
    d.z += dz;
  }
  for (const p of world.placements) {
    p.x += dx;
    p.z += dz;
  }
  for (const v of world.volumes) {
    v.x += dx;
    v.z += dz;
  }
  for (const id of Object.keys(world.unitSpawns)) {
    const s = world.unitSpawns[id]!;
    s.x += dx;
    s.z += dz;
  }
}

function splitEdge(
  alongX: boolean,
  x0: number,
  z0: number,
  length: number,
  doors: DoorDef[],
  t: number,
): InteriorWall[] {
  const hits = doors
    .filter((d) => {
      if (alongX && (d.axis !== 'x' || Math.abs(d.z - z0) > 18)) return false;
      if (!alongX && (d.axis !== 'z' || Math.abs(d.x - x0) > 18)) return false;
      const pos = alongX ? d.x : d.z;
      const a = alongX ? x0 : z0;
      return pos > a + 10 && pos < a + length - 10;
    })
    .map((d) => {
      const pos = alongX ? d.x : d.z;
      const a = alongX ? x0 : z0;
      return { from: pos - d.width / 2 - a, to: pos + d.width / 2 - a };
    })
    .sort((a, b) => a.from - b.from);
  const segs: InteriorWall[] = [];
  let cursor = 0;
  for (const h of hits) {
    if (h.from - cursor > 8) {
      segs.push(
        alongX
          ? { x: x0 + cursor, z: z0, dx: h.from - cursor, dz: 0, thickness: t }
          : { x: x0, z: z0 + cursor, dx: 0, dz: h.from - cursor, thickness: t },
      );
    }
    cursor = Math.max(cursor, h.to);
  }
  if (length - cursor > 8) {
    segs.push(
      alongX
        ? { x: x0 + cursor, z: z0, dx: length - cursor, dz: 0, thickness: t }
        : { x: x0, z: z0 + cursor, dx: 0, dz: length - cursor, thickness: t },
    );
  }
  return segs;
}

function perimeterWalls(vol: Volume, doors: DoorDef[], t = 12): InteriorWall[] {
  const { x, z, w, l } = vol;
  const skipWest = vol.kind === 'elevator';
  return [
    ...splitEdge(true, x, z, w, doors, t),
    ...splitEdge(true, x, z + l, w, doors, t),
    ...(skipWest ? [] : splitEdge(false, x, z, l, doors, t)),
    ...splitEdge(false, x + w, z, l, doors, t),
  ];
}

const NORTH_CODES = ['A', 'B', 'C'] as const;
const SOUTH_CODES = ['D', 'E', 'F'] as const;
const APT_GAP = 80;

export function buildFloorWorld(
  building: Building,
  floor: number,
  catalog: CatalogItem[],
  focusUnitId?: string | null,
): FloorWorld {
  const units = unitsOnFloor(building, floor);
  const corrL = 620;
  const walls: InteriorWall[] = [];
  const zones: Zone[] = [];
  const doors: DoorDef[] = [];
  const placements: Placement[] = [];
  const volumes: Volume[] = [];
  const unitSpawns: Record<string, { x: number; z: number }> = {};

  const placeUnit = (unit: ApartmentUnit, doorX: number, doorZ: number, rot: 0 | 180) => {
    const layout = unit.layout;
    const hall = layout.zones.find((z) => z.kind === 'hall');
    const entry = entranceDoor(hall, layout.room.width, layout.room.length, { space: 'corridor' });
    const xf: Xf =
      rot === 0
        ? { ox: doorX - entry.x, oz: doorZ - layout.room.length, rot: 0 }
        : { ox: doorX + entry.x, oz: doorZ + layout.room.length, rot: 180 };

    volumes.push({
      x: rot === 0 ? xf.ox : xf.ox - layout.room.width,
      z: rot === 0 ? xf.oz : xf.oz - layout.room.length,
      w: layout.room.width,
      l: layout.room.length,
      kind: 'apt',
      unitId: unit.id,
    });

    for (const w of layout.walls) walls.push(xformWall(w, xf));
    layout.walls.forEach((w, i) => {
      const d = doorFromWall(w, `int-${unit.id}-${i}`, true);
      if (d) doors.push(xformDoor(d, xf));
    });
    for (const z of layout.zones) {
      const p = toWorld(z.x, z.z, xf);
      const p2 = toWorld(z.x + z.w, z.z + z.l, xf);
      zones.push({
        ...z,
        id: `${unit.id}-${z.id}`,
        x: Math.min(p.x, p2.x),
        z: Math.min(p.z, p2.z),
        w: Math.abs(p2.x - p.x),
        l: Math.abs(p2.z - p.z),
      });
    }
    const raw: Placement[] = layout.furniture.map((spec, i) => {
      const item = catalog.find((c) => c.id === spec.catalogId);
      const size = spec.size ?? (item ? { ...item.defaultSize } : { width: 80, height: 80, length: 80 });
      let rotation = spec.rotation;
      if (rot === 180) rotation = ((rotation + 180) % 360) as Placement['rotation'];
      const { w, l } = footprint(size, rotation);
      const wp = toWorld(spec.x + w / 2, spec.z + l / 2, xf);
      return {
        id: `${unit.id}-${spec.catalogId}-${i}`,
        catalogId: spec.catalogId,
        size,
        x: snapCm(wp.x - w / 2),
        z: snapCm(wp.z - l / 2),
        rotation,
      };
    });
    placements.push(...raw);
    const sp = toWorld(layout.spawn.x, layout.spawn.z, xf);
    unitSpawns[unit.id] = sp;
  };

  const packRow = (codes: readonly string[], doorZ: number, rot: 0 | 180) => {
    let left = 0;
    for (const code of codes) {
      const unit = units.find((u) => u.slot.code === code);
      if (!unit) continue;
      const W = unit.layout.room.width;
      const hall = unit.layout.zones.find((z) => z.kind === 'hall');
      const entry = entranceDoor(hall, W, unit.layout.room.length, { space: 'corridor' });
      const doorX = rot === 0 ? left + entry.x : left + W - entry.x;
      placeUnit(unit, doorX, doorZ, rot);
      doors.push({
        id: `unit-${unit.id}`,
        x: doorX,
        z: doorZ,
        width: 90,
        axis: 'x',
        hinge: rot === 0 ? 1 : -1,
        kind: 'unit',
        label: { ru: unit.number, uz: unit.number },
        open: true,
      });
      left += W + APT_GAP;
    }
    return Math.max(0, left - APT_GAP);
  };

  const northW = packRow(NORTH_CODES, 0, 0);
  const southW = packRow(SOUTH_CODES, corrL, 180);
  const corrW = Math.max(1800, northW, southW);

  const corr = { x: 0, z: 0, w: corrW, l: corrL };
  zones.push({
    id: `corr-${floor}`,
    kind: 'hall',
    name: { ru: `Коридор ${floor}`, uz: `Koridor ${floor}` },
    x: corr.x,
    z: corr.z,
    w: corr.w,
    l: corr.l,
  });
  volumes.push({ ...corr, kind: 'corridor' });

  const elev: Volume = { x: corr.w, z: 200, w: 220, l: 220, kind: 'elevator' };
  volumes.push(elev);
  zones.push({
    id: `elev-${floor}`,
    kind: 'hall',
    name: { ru: 'Лифт', uz: 'Lift' },
    x: elev.x,
    z: elev.z,
    w: elev.w,
    l: elev.l,
  });
  doors.push({
    id: `elev-${floor}`,
    x: corr.w,
    z: 310,
    width: 200,
    axis: 'z',
    hinge: 1,
    kind: 'elevator',
    label: { ru: 'Лифт', uz: 'Lift' },
    open: true,
  });

  const stairs: Volume = { x: -280, z: -140, w: 280, l: 900, kind: 'stairs' };
  volumes.push(stairs);
  zones.push({
    id: `stair-${floor}`,
    kind: 'hall',
    name: { ru: 'Лестница', uz: 'Zina' },
    x: stairs.x,
    z: stairs.z,
    w: stairs.w,
    l: stairs.l,
  });
  doors.push({
    id: `stair-open-${floor}`,
    x: 0,
    z: 310,
    width: 180,
    axis: 'z',
    hinge: -1,
    kind: 'stair',
    label: { ru: 'Лестница', uz: 'Zina' },
    open: true,
  });
  walls.push({
    x: stairs.x + stairs.w / 2,
    z: stairs.z + 50,
    dx: 0,
    dz: stairs.l - 100,
    thickness: 10,
  });

  for (const v of volumes) {
    walls.push(...perimeterWalls(v, doors));
  }

  const cleared = keepClearOfDoors(placements, doors, walls, 20000, 20000);

  const pack = {
    walls,
    zones,
    doors,
    placements: cleared,
    volumes,
    spawn: { x: 0, z: 0 },
    elevatorSpawn: { x: 0, z: 0 },
    corridorSpawn: { x: 0, z: 0 },
    stairUpSpawn: { x: 0, z: 0 },
    stairDownSpawn: { x: 0, z: 0 },
    stairMidSpawn: { x: 0, z: 0 },
    unitSpawns,
  };
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const v of volumes) {
    minX = Math.min(minX, v.x);
    minZ = Math.min(minZ, v.z);
    maxX = Math.max(maxX, v.x + v.w);
    maxZ = Math.max(maxZ, v.z + v.l);
  }
  const pad = 40;
  shiftAll(pack, -minX + pad, -minZ + pad);
  maxX += -minX + pad;
  maxZ += -minZ + pad;
  minX = pad;
  minZ = pad;

  const corrV = volumes.find((v) => v.kind === 'corridor')!;
  const elevV = volumes.find((v) => v.kind === 'elevator')!;
  const stV = volumes.find((v) => v.kind === 'stairs')!;
  pack.corridorSpawn = { x: corrV.x + corrV.w / 2, z: corrV.z + corrV.l / 2 };
  pack.elevatorSpawn = { x: elevV.x + 70, z: elevV.z + elevV.l / 2 };
  pack.stairUpSpawn = { x: stV.x + stV.w / 2, z: stV.z + 90 };
  pack.stairDownSpawn = { x: stV.x + stV.w / 2, z: stV.z + stV.l - 90 };
  pack.stairMidSpawn = { x: stV.x + stV.w / 2, z: stV.z + stV.l / 2 };
  const focus = focusUnitId ? pack.unitSpawns[focusUnitId] : undefined;
  pack.spawn = focus ?? pack.corridorSpawn;

  return {
    ...pack,
    room: { width: Math.ceil(maxX + pad), length: Math.ceil(maxZ + pad), height: 300 },
    label: { ru: `Этаж ${floor}`, uz: `${floor}-qavat` },
  };
}

/** Underground garage with marked lift and stairs back to floor 1. */
export function buildParkingWorld(): FloorWorld {
  const walls: InteriorWall[] = [];
  const zones: Zone[] = [];
  const doors: DoorDef[] = [];
  const volumes: Volume[] = [];
  const garage: Volume = { x: 0, z: 0, w: 2800, l: 2200, kind: 'parking' };
  const elev: Volume = { x: 2580, z: 80, w: 220, l: 220, kind: 'elevator' };
  const stairs: Volume = { x: 40, z: 40, w: 280, l: 900, kind: 'stairs' };
  volumes.push(elev, stairs, garage);
  zones.push(
    {
      id: 'park-hall',
      kind: 'hall',
      name: { ru: 'Паркинг', uz: 'Parking' },
      x: garage.x,
      z: garage.z,
      w: garage.w,
      l: garage.l,
    },
    {
      id: 'park-elev',
      kind: 'hall',
      name: { ru: 'Лифт', uz: 'Lift' },
      x: elev.x,
      z: elev.z,
      w: elev.w,
      l: elev.l,
    },
    {
      id: 'park-stairs',
      kind: 'hall',
      name: { ru: 'Лестница', uz: 'Zina' },
      x: stairs.x,
      z: stairs.z,
      w: stairs.w,
      l: stairs.l,
    },
  );
  doors.push({
    id: 'park-elev',
    x: elev.x,
    z: elev.z + elev.l / 2,
    width: 200,
    axis: 'z',
    hinge: 1,
    kind: 'elevator',
    label: { ru: 'Лифт', uz: 'Lift' },
    open: true,
  });
  doors.push({
    id: 'park-stairs',
    x: stairs.x + stairs.w,
    z: stairs.z + 310,
    width: 180,
    axis: 'z',
    hinge: 1,
    kind: 'stair',
    label: { ru: 'Лестница', uz: 'Zina' },
    open: true,
  });
  walls.push({
    x: stairs.x + stairs.w / 2,
    z: stairs.z + 50,
    dx: 0,
    dz: stairs.l - 100,
    thickness: 10,
  });
  walls.push(...perimeterWalls(garage, doors));
  walls.push(...perimeterWalls(elev, doors));
  walls.push(...perimeterWalls(stairs, doors));

  const corridorSpawn = { x: 520, z: 520 };
  const elevatorSpawn = { x: elev.x + 70, z: elev.z + elev.l / 2 };
  const stairDownSpawn = { x: stairs.x + stairs.w * 0.25, z: stairs.z + stairs.l - 90 };
  const stairUpSpawn = { x: stairs.x + stairs.w * 0.75, z: stairs.z + 90 };
  const stairMidSpawn = { x: stairs.x + 90, z: stairs.z + 310 };
  return {
    room: { width: garage.w, length: garage.l, height: 280 },
    walls,
    zones,
    doors,
    placements: [],
    volumes,
    spawn: stairDownSpawn,
    label: { ru: 'Подземный паркинг', uz: 'Yer osti parking' },
    elevatorSpawn,
    corridorSpawn,
    unitSpawns: {},
    stairUpSpawn,
    stairDownSpawn,
    stairMidSpawn,
  };
}
