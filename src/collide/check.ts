import type { CollisionReason, Placement, Room } from '../types';
import { aabbOverlap, placementAABB, wallViolation } from './aabb';

export function checkPlacement(
  candidate: Placement,
  room: Room,
  others: Placement[],
  nameOf: (catalogId: string) => string,
): CollisionReason | null {
  const box = placementAABB(candidate);
  const wall = wallViolation(box, room);
  if (wall) {
    return { kind: 'wall', axis: wall.axis, shortfallCm: wall.shortfallCm };
  }
  for (const other of others) {
    if (other.id === candidate.id) continue;
    if (aabbOverlap(box, placementAABB(other))) {
      return {
        kind: 'overlap',
        otherId: other.id,
        otherName: nameOf(other.catalogId),
      };
    }
  }
  return null;
}

export function isValidPlacement(
  candidate: Placement,
  room: Room,
  others: Placement[],
): boolean {
  return checkPlacement(candidate, room, others, () => '') === null;
}
