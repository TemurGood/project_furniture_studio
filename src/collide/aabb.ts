import type { AABB, Placement, Room, Rotation, Size3 } from '../types';

/** Footprint after yaw: 90/270 swap width ↔ length. */
export function footprint(size: Size3, rotation: Rotation): { w: number; l: number } {
  if (rotation === 90 || rotation === 270) {
    return { w: size.length, l: size.width };
  }
  return { w: size.width, l: size.length };
}

export function placementAABB(p: Placement): AABB {
  const { w, l } = footprint(p.size, p.rotation);
  return {
    minX: p.x,
    maxX: p.x + w,
    minZ: p.z,
    maxZ: p.z + l,
  };
}

/** Edge-touch allowed: a.max <= b.min is OK (no overlap). */
export function aabbOverlap(a: AABB, b: AABB): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

export function wallViolation(
  box: AABB,
  room: Room,
): { axis: 'width' | 'length'; shortfallCm: number } | null {
  if (box.minX < 0) {
    return { axis: 'width', shortfallCm: Math.ceil(-box.minX) };
  }
  if (box.maxX > room.width) {
    return { axis: 'width', shortfallCm: Math.ceil(box.maxX - room.width) };
  }
  if (box.minZ < 0) {
    return { axis: 'length', shortfallCm: Math.ceil(-box.minZ) };
  }
  if (box.maxZ > room.length) {
    return { axis: 'length', shortfallCm: Math.ceil(box.maxZ - room.length) };
  }
  return null;
}

export function nextRotation(r: Rotation): Rotation {
  return ((r + 90) % 360) as Rotation;
}
