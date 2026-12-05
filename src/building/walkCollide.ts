import { cmToM } from '../units';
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

/** Keep a camera (meters) outside interior walls (cm). */
export function resolveWalk(xM: number, zM: number, walls: InteriorWall[], roomW: number, roomL: number): {
  x: number;
  z: number;
} {
  let x = xM;
  let z = zM;
  const r = MARGIN;
  x = Math.min(cmToM(roomW) - r, Math.max(r, x));
  z = Math.min(cmToM(roomL) - r, Math.max(r, z));

  for (const wall of walls) {
    for (const b of wallBoxes(wall)) {
      const minX = cmToM(b.minX) - r;
      const maxX = cmToM(b.maxX) + r;
      const minZ = cmToM(b.minZ) - r;
      const maxZ = cmToM(b.maxZ) + r;
      if (x > minX && x < maxX && z > minZ && z < maxZ) {
        const dxL = x - minX;
        const dxR = maxX - x;
        const dzT = z - minZ;
        const dzB = maxZ - z;
        const m = Math.min(dxL, dxR, dzT, dzB);
        if (m === dxL) x = minX;
        else if (m === dxR) x = maxX;
        else if (m === dzT) z = minZ;
        else z = maxZ;
      }
    }
  }
  return { x, z };
}
