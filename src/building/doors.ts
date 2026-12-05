import type { InteriorWall, Zone } from './types';

export type WalkSpaceKind = 'unit' | 'corridor' | 'elevator' | 'stairs' | 'parking' | 'floor';

export interface WalkPortal {
  space: WalkSpaceKind;
  floor?: number;
  unitId?: string;
  spawn?: { x: number; z: number };
}

export interface DoorDef {
  id: string;
  x: number;
  z: number;
  width: number;
  /** Wall runs along this axis. */
  axis: 'x' | 'z';
  hinge: 1 | -1;
  kind: 'interior' | 'entry' | 'elevator' | 'stair' | 'unit';
  label?: { ru: string; uz: string };
  portal?: WalkPortal;
  open: boolean;
}

export function doorFromWall(wall: InteriorWall, id: string, open = true): DoorDef | null {
  if (!wall.door) return null;
  if (wall.dx !== 0) {
    return {
      id,
      x: wall.x + wall.door.offset + wall.door.width / 2,
      z: wall.z,
      width: wall.door.width,
      axis: 'x',
      hinge: 1,
      kind: 'interior',
      open,
    };
  }
  return {
    id,
    x: wall.x,
    z: wall.z + wall.door.offset + wall.door.width / 2,
    width: wall.door.width,
    axis: 'z',
    hinge: 1,
    kind: 'interior',
    open,
  };
}

export function entranceDoor(hall: Zone | undefined, roomW: number, roomL: number, portal: WalkPortal): DoorDef {
  const width = 90;
  const x = hall ? Math.min(roomW - width / 2 - 20, Math.max(width / 2 + 20, hall.x + Math.min(hall.w, 120) / 2)) : roomW / 2;
  return {
    id: 'entry',
    x,
    z: roomL,
    width,
    axis: 'x',
    hinge: -1,
    kind: 'entry',
    label: { ru: 'Выход', uz: 'Chiqish' },
    portal,
    open: false,
  };
}

/** Keep-out AABB around a doorway, expanded into both rooms. */
export function doorClearance(d: DoorDef, pad = 70): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const hw = d.width / 2;
  if (d.axis === 'x') {
    return { minX: d.x - hw, maxX: d.x + hw, minZ: d.z - pad, maxZ: d.z + pad };
  }
  return { minX: d.x - pad, maxX: d.x + pad, minZ: d.z - hw, maxZ: d.z + hw };
}

export function aabbHits(
  a: { minX: number; maxX: number; minZ: number; maxZ: number },
  b: { minX: number; maxX: number; minZ: number; maxZ: number },
): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

/** Closed-door collision slab (cm). */
export function closedDoorBox(d: DoorDef, thickness = 8): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const hw = d.width / 2;
  const ht = thickness / 2;
  if (d.axis === 'x') {
    return { minX: d.x - hw, maxX: d.x + hw, minZ: d.z - ht, maxZ: d.z + ht };
  }
  return { minX: d.x - ht, maxX: d.x + ht, minZ: d.z - hw, maxZ: d.z + hw };
}
