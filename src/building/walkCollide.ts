import { footprint } from '../collide/aabb';
import type { Placement } from '../types';
import { cmToM } from '../units';
import { closedDoorBox, type DoorDef } from './doors';
import type { InteriorWall } from './types';

const MARGIN = 0.18;

function wallBoxes(wall: InteriorWall): Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> {
  const t = wall.thickness;
  const boxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  if (wall.dx !== 0) {
    const z0 = wall.z - t / 2;
    const z1 = wall.z + t / 2;
    const x0 = wall.x;
    const x1 = wall.x + wall.dx;
    if (!wall.door) {
      boxes.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
    } else {
      const d0 = wall.x + wall.door.offset;
      const d1 = d0 + wall.door.width;
      boxes.push({ minX: x0, maxX: d0, minZ: z0, maxZ: z1 });
      boxes.push({ minX: d1, maxX: x1, minZ: z0, maxZ: z1 });
    }
  } else {
    const x0 = wall.x - t / 2;
    const x1 = wall.x + t / 2;
    const z0 = wall.z;
    const z1 = wall.z + wall.dz;
    if (!wall.door) {
      boxes.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
    } else {
      const d0 = wall.z + wall.door.offset;
      const d1 = d0 + wall.door.width;
      boxes.push({ minX: x0, maxX: x1, minZ: z0, maxZ: d0 });
      boxes.push({ minX: x0, maxX: x1, minZ: d1, maxZ: z1 });
    }
  }
  return boxes;
}

function pushOut(
  x: number,
  z: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): { x: number; z: number } {
  if (x <= minX || x >= maxX || z <= minZ || z >= maxZ) return { x, z };
  const dxL = x - minX;
  const dxR = maxX - x;
  const dzT = z - minZ;
  const dzB = maxZ - z;
  const m = Math.min(dxL, dxR, dzT, dzB);
  if (m === dxL) return { x: minX, z };
  if (m === dxR) return { x: maxX, z };
  if (m === dzT) return { x, z: minZ };
  return { x, z: maxZ };
}

export function resolveWalk(
  xM: number,
  zM: number,
  walls: InteriorWall[],
  roomW: number,
  roomL: number,
  doors: DoorDef[],
  placements: Placement[],
  openSouth = false,
  openNorth = false,
  openWest = false,
  openEast = false,
): { x: number; z: number } {
  const r = MARGIN;
  let x = xM;
  let z = zM;
  const minX = openWest ? -0.4 : r;
  const maxX = openEast ? cmToM(roomW) + 0.4 : cmToM(roomW) - r;
  const minZ = openNorth ? -0.4 : r;
  const maxZ = openSouth ? cmToM(roomL) + 0.4 : cmToM(roomL) - r;
  x = Math.min(maxX, Math.max(minX, x));
  z = Math.min(maxZ, Math.max(minZ, z));

  for (const wall of walls) {
    for (const b of wallBoxes(wall)) {
      const out = pushOut(x, z, cmToM(b.minX) - r, cmToM(b.maxX) + r, cmToM(b.minZ) - r, cmToM(b.maxZ) + r);
      x = out.x;
      z = out.z;
    }
  }

  for (const d of doors) {
    if (d.open) continue;
    const b = closedDoorBox(d);
    const out = pushOut(x, z, cmToM(b.minX) - r, cmToM(b.maxX) + r, cmToM(b.minZ) - r, cmToM(b.maxZ) + r);
    x = out.x;
    z = out.z;
  }

  for (const p of placements) {
    const { w, l } = footprint(p.size, p.rotation);
    const out = pushOut(
      x,
      z,
      cmToM(p.x) - r,
      cmToM(p.x + w) + r,
      cmToM(p.z) - r,
      cmToM(p.z + l) + r,
    );
    x = out.x;
    z = out.z;
  }

  return { x, z };
}

export function nearDoor(xM: number, zM: number, d: DoorDef, maxM = 1.15): boolean {
  const dx = xM - cmToM(d.x);
  const dz = zM - cmToM(d.z);
  return Math.hypot(dx, dz) < maxM;
}
