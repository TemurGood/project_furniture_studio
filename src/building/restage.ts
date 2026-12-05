import { footprint } from '../collide/aabb';
import type { Placement, Rotation } from '../types';
import { snapCm } from '../units';
import { aabbHits, doorClearance, type DoorDef } from './doors';
import type { InteriorWall, Zone } from './types';

function wallBoxes(wall: InteriorWall): Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> {
  const t = wall.thickness + 8;
  if (wall.dx !== 0) {
    const z0 = wall.z - t / 2;
    const z1 = wall.z + t / 2;
    if (!wall.door) return [{ minX: wall.x, maxX: wall.x + wall.dx, minZ: z0, maxZ: z1 }];
    const d0 = wall.x + wall.door.offset;
    const d1 = d0 + wall.door.width;
    return [
      { minX: wall.x, maxX: d0, minZ: z0, maxZ: z1 },
      { minX: d1, maxX: wall.x + wall.dx, minZ: z0, maxZ: z1 },
    ];
  }
  const x0 = wall.x - t / 2;
  const x1 = wall.x + t / 2;
  if (!wall.door) return [{ minX: x0, maxX: x1, minZ: wall.z, maxZ: wall.z + wall.dz }];
  const d0 = wall.z + wall.door.offset;
  const d1 = d0 + wall.door.width;
  return [
    { minX: x0, maxX: x1, minZ: wall.z, maxZ: d0 },
    { minX: x0, maxX: x1, minZ: d1, maxZ: wall.z + wall.dz },
  ];
}

export function zoneOf(x: number, z: number, w: number, l: number, zones: Zone[]): Zone | undefined {
  const cx = x + w / 2;
  const cz = z + l / 2;
  return zones.find((zn) => cx >= zn.x && cx <= zn.x + zn.w && cz >= zn.z && cz <= zn.z + zn.l);
}

export function placementBlocked(
  box: { minX: number; maxX: number; minZ: number; maxZ: number },
  doors: DoorDef[],
  walls: InteriorWall[],
  others: Placement[],
  skipId?: string,
): boolean {
  for (const d of doors) {
    if (aabbHits(box, doorClearance(d, 75))) return true;
  }
  for (const wall of walls) {
    for (const b of wallBoxes(wall)) {
      if (aabbHits(box, b)) return true;
    }
  }
  for (const p of others) {
    if (p.id === skipId) continue;
    const { w, l } = footprint(p.size, p.rotation);
    if (aabbHits(box, { minX: p.x, maxX: p.x + w, minZ: p.z, maxZ: p.z + l })) return true;
  }
  return false;
}

export function restagePlacements(
  items: Placement[],
  zones: Zone[],
  doors: DoorDef[],
  walls: InteriorWall[],
  roomW: number,
  roomL: number,
  rnd: () => number,
): Placement[] {
  const result: Placement[] = [];
  for (const p of items) {
    const { w: fw, l: fl } = footprint(p.size, p.rotation);
    const home = zoneOf(p.x, p.z, fw, fl, zones);
    const area = home ?? { x: 20, z: 20, w: roomW - 40, l: roomL - 40 };
    const pad = 16;
    let placed = p;
    const rots: Rotation[] = [0, 90, 180, 270];
    for (let attempt = 0; attempt < 80; attempt++) {
      const rot = rots[Math.floor(rnd() * 4)]!;
      const { w, l } = footprint(p.size, rot);
      const maxX = area.x + area.w - w - pad;
      const maxZ = area.z + area.l - l - pad;
      const minX = area.x + pad;
      const minZ = area.z + pad;
      if (maxX < minX || maxZ < minZ) continue;
      const x = snapCm(minX + rnd() * (maxX - minX));
      const z = snapCm(minZ + rnd() * (maxZ - minZ));
      const box = { minX: x, maxX: x + w, minZ: z, maxZ: z + l };
      if (x < 0 || z < 0 || x + w > roomW || z + l > roomL) continue;
      if (placementBlocked(box, doors, walls, result)) continue;
      placed = { ...p, x, z, rotation: rot };
      break;
    }
    // If random failed, keep original but nudge out of doorways if possible
    const { w, l } = footprint(placed.size, placed.rotation);
    if (placementBlocked({ minX: placed.x, maxX: placed.x + w, minZ: placed.z, maxZ: placed.z + l }, doors, walls, result, placed.id)) {
      const shifted = { ...placed, x: Math.min(roomW - w, placed.x + 90), z: Math.min(roomL - l, placed.z + 40) };
      placed = shifted;
    }
    result.push(placed);
  }
  return result;
}

export function keepClearOfDoors(
  items: Placement[],
  doors: DoorDef[],
  walls: InteriorWall[],
  roomW: number,
  roomL: number,
): Placement[] {
  return items.map((p) => {
    const { w, l } = footprint(p.size, p.rotation);
    const box = { minX: p.x, maxX: p.x + w, minZ: p.z, maxZ: p.z + l };
    if (!placementBlocked(box, doors, walls, [], p.id)) return p;
    const tries = [
      { x: p.x + 80, z: p.z },
      { x: p.x - 80, z: p.z },
      { x: p.x, z: p.z + 80 },
      { x: p.x, z: p.z - 80 },
      { x: p.x + 80, z: p.z + 80 },
    ];
    for (const t of tries) {
      const x = snapCm(Math.max(0, Math.min(t.x, roomW - w)));
      const z = snapCm(Math.max(0, Math.min(t.z, roomL - l)));
      const b = { minX: x, maxX: x + w, minZ: z, maxZ: z + l };
      if (!placementBlocked(b, doors, walls, [], p.id)) return { ...p, x, z };
    }
    return p;
  });
}
