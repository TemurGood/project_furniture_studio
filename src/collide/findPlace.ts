import type { FindPlaceResult, Placement, Room, Rotation, Size3 } from '../types';
import { footprint } from './aabb';
import { isValidPlacement } from './check';
import { snapCm } from '../units';

function rotationsFor(size: Size3): Rotation[] {
  if (size.width === size.length) return [0];
  return [0, 90];
}

function largestEmptyGap(
  room: Room,
  others: Placement[],
  footW: number,
  footL: number,
): number {
  // Heuristic: scan coarse free spans along X and Z mid-lines for max deficit vs footprint.
  let maxFreeW = 0;
  let maxFreeL = 0;

  // Sample free intervals on a mid-Z strip
  const midZ = Math.floor(room.length / 2);
  const blockedX: Array<[number, number]> = [];
  for (const o of others) {
    const a = {
      minX: o.x,
      maxX: o.x + (o.rotation === 90 || o.rotation === 270 ? o.size.length : o.size.width),
      minZ: o.z,
      maxZ: o.z + (o.rotation === 90 || o.rotation === 270 ? o.size.width : o.size.length),
    };
    if (a.minZ < midZ + 1 && a.maxZ > midZ) blockedX.push([a.minX, a.maxX]);
  }
  blockedX.sort((a, b) => a[0] - b[0]);
  let cursor = 0;
  for (const [lo, hi] of blockedX) {
    if (lo > cursor) maxFreeW = Math.max(maxFreeW, lo - cursor);
    cursor = Math.max(cursor, hi);
  }
  maxFreeW = Math.max(maxFreeW, room.width - cursor);

  const midX = Math.floor(room.width / 2);
  const blockedZ: Array<[number, number]> = [];
  for (const o of others) {
    const a = {
      minX: o.x,
      maxX: o.x + (o.rotation === 90 || o.rotation === 270 ? o.size.length : o.size.width),
      minZ: o.z,
      maxZ: o.z + (o.rotation === 90 || o.rotation === 270 ? o.size.width : o.size.length),
    };
    if (a.minX < midX + 1 && a.maxX > midX) blockedZ.push([a.minZ, a.maxZ]);
  }
  blockedZ.sort((a, b) => a[0] - b[0]);
  cursor = 0;
  for (const [lo, hi] of blockedZ) {
    if (lo > cursor) maxFreeL = Math.max(maxFreeL, lo - cursor);
    cursor = Math.max(cursor, hi);
  }
  maxFreeL = Math.max(maxFreeL, room.length - cursor);

  const shortW = Math.max(0, footW - maxFreeW);
  const shortL = Math.max(0, footL - maxFreeL);
  return Math.max(shortW, shortL, 1);
}

/**
 * Brute-force find-place over rotations and 1 cm grid.
 * Prefer positions near `prefer`, then room center.
 */
export function findPlace(
  item: { id: string; catalogId: string; size: Size3 },
  room: Room,
  others: Placement[],
  prefer?: { x: number; z: number },
): FindPlaceResult {
  const rots = rotationsFor(item.size);
  type Cand = { x: number; z: number; rotation: Rotation; dist: number };
  const hits: Cand[] = [];

  const cx = prefer?.x ?? room.width / 2;
  const cz = prefer?.z ?? room.length / 2;

  for (const rotation of rots) {
    const { w, l } = footprint(item.size, rotation);
    if (w > room.width || l > room.length) continue;

    const maxX = room.width - w;
    const maxZ = room.length - l;
    for (let x = 0; x <= maxX; x += 1) {
      for (let z = 0; z <= maxZ; z += 1) {
        const candidate: Placement = {
          id: item.id,
          catalogId: item.catalogId,
          size: item.size,
          x,
          z,
          rotation,
        };
        if (!isValidPlacement(candidate, room, others)) continue;
        const dist = (x + w / 2 - cx) ** 2 + (z + l / 2 - cz) ** 2;
        hits.push({ x, z, rotation, dist });
      }
    }
  }

  if (hits.length > 0) {
    hits.sort((a, b) => a.dist - b.dist);
    const best = hits[0];
    return {
      ok: true,
      x: snapCm(best.x),
      z: snapCm(best.z),
      rotation: best.rotation,
    };
  }

  // Shortfall reporting
  let aloneTooBig = false;
  let shortfall = 0;
  let axis: 'width' | 'length' | 'both' | undefined;
  for (const rotation of rots) {
    const { w, l } = footprint(item.size, rotation);
    if (w > room.width || l > room.length) {
      aloneTooBig = true;
      const sw = Math.max(0, w - room.width);
      const sl = Math.max(0, l - room.length);
      const s = Math.max(sw, sl);
      if (s >= shortfall) {
        shortfall = s;
        axis = sw > 0 && sl > 0 ? 'both' : sw > 0 ? 'width' : 'length';
      }
    }
  }

  if (aloneTooBig) {
    return { ok: false, shortfallCm: shortfall, reason: 'too-large', axis };
  }

  // Blocked by furniture — use gap heuristic with first rotation footprint
  const { w, l } = footprint(item.size, rots[0]);
  const gapShort = largestEmptyGap(room, others, w, l);
  return { ok: false, shortfallCm: gapShort, reason: 'blocked' };
}
