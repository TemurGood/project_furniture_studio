import { footprint } from '../collide/aabb';
import type { Placement } from '../types';
import { cmToM } from '../units';
import { closedDoorBox, type DoorDef } from './doors';
import type { InteriorWall } from './types';
import type { Volume } from './floorWorld';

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
  volumes: Volume[] = [],
): { x: number; z: number } {
  const r = MARGIN;
  let x = xM;
  let z = zM;
  if (!volumes.length) {
    const minX = openWest ? -0.4 : r;
    const maxX = openEast ? cmToM(roomW) + 0.4 : cmToM(roomW) - r;
    const minZ = openNorth ? -0.4 : r;
    const maxZ = openSouth ? cmToM(roomL) + 0.4 : cmToM(roomL) - r;
    x = Math.min(maxX, Math.max(minX, x));
    z = Math.min(maxZ, Math.max(minZ, z));
  } else {
    const pad = 0.55;
    const inside = volumes.some(
      (v) =>
        x >= cmToM(v.x) - pad &&
        x <= cmToM(v.x + v.w) + pad &&
        z >= cmToM(v.z) - pad &&
        z <= cmToM(v.z + v.l) + pad,
    );
    const atOpening = doors.some(
      (d) =>
        (d.open || d.kind === 'elevator' || d.kind === 'stair') &&
        nearDoor(x, z, d, d.kind === 'elevator' ? 3.2 : 1.6),
    );
    if (!inside && !atOpening) {
      let best = volumes[0]!;
      let bestD = Infinity;
      for (const v of volumes) {
        const cx = cmToM(v.x + v.w / 2);
        const cz = cmToM(v.z + v.l / 2);
        const d = (x - cx) ** 2 + (z - cz) ** 2;
        if (d < bestD) {
          bestD = d;
          best = v;
        }
      }
      x = Math.min(cmToM(best.x + best.w) - r, Math.max(cmToM(best.x) + r, x));
      z = Math.min(cmToM(best.z + best.l) - r, Math.max(cmToM(best.z) + r, z));
    }
  }

  const elevOpen = doors.filter((d) => d.kind === 'elevator' || d.kind === 'stair');
  for (const wall of walls) {
    for (const b of wallBoxes(wall)) {
      const hitsElev = elevOpen.some((d) => {
        const c = closedDoorBox(d, 28);
        return b.maxX > c.minX && b.minX < c.maxX && b.maxZ > c.minZ && b.minZ < c.maxZ;
      });
      if (hitsElev) continue;
      const out = pushOut(x, z, cmToM(b.minX) - r, cmToM(b.maxX) + r, cmToM(b.minZ) - r, cmToM(b.maxZ) + r);
      x = out.x;
      z = out.z;
    }
  }

  for (const d of doors) {
    if (d.open || d.kind === 'elevator') continue;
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
