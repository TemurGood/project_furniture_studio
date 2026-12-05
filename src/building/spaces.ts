import type { Room } from '../types';
import type { DoorDef } from './doors';
import type { InteriorWall, Zone } from './types';
import { BUILDING_FLOORS, SLOTS } from './generate';

export interface SpaceBlueprint {
  room: Room;
  walls: InteriorWall[];
  zones: Zone[];
  doors: DoorDef[];
  spawn: { x: number; z: number };
  label: { ru: string; uz: string };
}

function zone(
  id: string,
  kind: Zone['kind'],
  ru: string,
  uz: string,
  x: number,
  z: number,
  w: number,
  l: number,
): Zone {
  return { id, kind, name: { ru, uz }, x, z, w, l };
}

/** Floor corridor: six apartment doors + elevator + stairs. */
export function corridorSpace(floor: number, fromUnitCode?: string): SpaceBlueprint {
  const room: Room = { width: 1800, length: 620, height: 300 };
  const doors: DoorDef[] = [];
  const north = [
    { code: 'A', x: 220 },
    { code: 'B', x: 900 },
    { code: 'C', x: 1580 },
  ];
  const south = [
    { code: 'D', x: 220 },
    { code: 'E', x: 900 },
    { code: 'F', x: 1580 },
  ];
  for (const u of north) {
    doors.push({
      id: `unit-${floor}-${u.code}`,
      x: u.x,
      z: 0,
      width: 90,
      axis: 'x',
      hinge: 1,
      kind: 'unit',
      label: { ru: `${floor}${u.code}`, uz: `${floor}${u.code}` },
      portal: { space: 'unit', floor, unitId: `${floor}-${u.code}` },
      open: false,
    });
  }
  for (const u of south) {
    doors.push({
      id: `unit-${floor}-${u.code}`,
      x: u.x,
      z: room.length,
      width: 90,
      axis: 'x',
      hinge: -1,
      kind: 'unit',
      label: { ru: `${floor}${u.code}`, uz: `${floor}${u.code}` },
      portal: { space: 'unit', floor, unitId: `${floor}-${u.code}` },
      open: false,
    });
  }
  doors.push({
    id: 'to-elevator',
    x: room.width,
    z: 310,
    width: 100,
    axis: 'z',
    hinge: 1,
    kind: 'elevator',
    label: { ru: 'Лифт', uz: 'Lift' },
    portal: { space: 'elevator', floor, spawn: { x: 40, z: 100 } },
    open: true,
  });
  doors.push({
    id: 'to-stairs',
    x: 0,
    z: 310,
    width: 100,
    axis: 'z',
    hinge: -1,
    kind: 'stair',
    label: { ru: 'Лестница', uz: 'Zina' },
    portal: { space: 'stairs', floor, spawn: { x: 120, z: 400 } },
    open: true,
  });

  let spawn = { x: 900, z: 310 };
  if (fromUnitCode) {
    const n = north.find((u) => u.code === fromUnitCode);
    const s = south.find((u) => u.code === fromUnitCode);
    if (n) spawn = { x: n.x, z: 80 };
    if (s) spawn = { x: s.x, z: room.length - 80 };
  }

  return {
    room,
    walls: [],
    zones: [
      zone('hall', 'hall', `Коридор ${floor} эт.`, `Koridor ${floor}`, 0, 0, room.width, room.length),
    ],
    doors,
    spawn,
    label: { ru: `Коридор, этаж ${floor}`, uz: `Koridor, ${floor}-qavat` },
  };
}

export function elevatorSpace(floor: number): SpaceBlueprint {
  const room: Room = { width: 220, length: 220, height: 240 };
  return {
    room,
    walls: [],
    zones: [zone('hall', 'hall', 'Лифт', 'Lift', 0, 0, 220, 220)],
    doors: [
      {
        id: 'elev-out',
        x: 0,
        z: 110,
        width: 100,
        axis: 'z',
        hinge: 1,
        kind: 'elevator',
        label: { ru: 'Коридор', uz: 'Koridor' },
        portal: {
          space: floor <= 0 ? 'parking' : 'corridor',
          floor: floor <= 0 ? 0 : floor,
          spawn: { x: 1700, z: 310 },
        },
        open: true,
      },
    ],
    spawn: { x: 110, z: 150 },
    label: { ru: floor <= 0 ? 'Лифт · паркинг' : `Лифт · этаж ${floor}`, uz: floor <= 0 ? 'Lift · parking' : `Lift · ${floor}` },
  };
}

export function stairsSpace(floor: number): SpaceBlueprint {
  const room: Room = { width: 280, length: 900, height: 300 };
  const doors: DoorDef[] = [
    {
      id: 'stair-corridor',
      x: 280,
      z: 450,
      width: 100,
      axis: 'z',
      hinge: 1,
      kind: 'stair',
      label: { ru: 'Коридор', uz: 'Koridor' },
      portal: { space: 'corridor', floor: Math.max(1, floor), spawn: { x: 80, z: 310 } },
      open: true,
    },
  ];
  if (floor < BUILDING_FLOORS) {
    doors.push({
      id: 'stair-up',
      x: 140,
      z: 0,
      width: 90,
      axis: 'x',
      hinge: 1,
      kind: 'stair',
      label: { ru: `Вверх · ${floor + 1}`, uz: `Tepaga · ${floor + 1}` },
      portal: { space: 'stairs', floor: floor + 1, spawn: { x: 140, z: 820 } },
      open: true,
    });
  }
  if (floor > 1) {
    doors.push({
      id: 'stair-down',
      x: 140,
      z: 900,
      width: 90,
      axis: 'x',
      hinge: -1,
      kind: 'stair',
      label: { ru: `Вниз · ${floor - 1}`, uz: `Pastga · ${floor - 1}` },
      portal: { space: 'stairs', floor: floor - 1, spawn: { x: 140, z: 80 } },
      open: true,
    });
  } else {
    doors.push({
      id: 'stair-park',
      x: 140,
      z: 900,
      width: 90,
      axis: 'x',
      hinge: -1,
      kind: 'stair',
      label: { ru: 'Паркинг', uz: 'Parking' },
      portal: { space: 'parking', floor: 0, spawn: { x: 200, z: 200 } },
      open: true,
    });
  }
  return {
    room,
    walls: [],
    zones: [zone('hall', 'hall', 'Лестница', 'Zina', 0, 0, 280, 900)],
    doors,
    spawn: { x: 140, z: 450 },
    label: { ru: `Лестница, этаж ${floor}`, uz: `Zina, ${floor}` },
  };
}

export function parkingSpace(): SpaceBlueprint {
  const room: Room = { width: 2800, length: 2200, height: 280 };
  const doors: DoorDef[] = [
    {
      id: 'park-elev',
      x: 2700,
      z: 200,
      width: 120,
      axis: 'z',
      hinge: 1,
      kind: 'elevator',
      label: { ru: 'Лифт', uz: 'Lift' },
      portal: { space: 'elevator', floor: 0, spawn: { x: 40, z: 110 } },
      open: true,
    },
    {
      id: 'park-stairs',
      x: 100,
      z: 200,
      width: 100,
      axis: 'z',
      hinge: -1,
      kind: 'stair',
      label: { ru: 'Лестница', uz: 'Zina' },
      portal: { space: 'stairs', floor: 1, spawn: { x: 140, z: 820 } },
      open: true,
    },
  ];
  return {
    room,
    walls: [],
    zones: [zone('hall', 'hall', 'Паркинг', 'Parking', 0, 0, room.width, room.length)],
    doors,
    spawn: { x: 400, z: 400 },
    label: { ru: 'Подземный паркинг', uz: 'Yer osti parking' },
  };
}

export { SLOTS };
