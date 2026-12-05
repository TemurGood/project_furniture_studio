import type { ApartmentLayout, Facade, FurnSpec, InteriorWall, RoomCount, Zone } from './types';

const T = 12;
const DOOR = 90;
const H = 300;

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

function hWall(x: number, z: number, length: number, door?: InteriorWall['door']): InteriorWall {
  return { x, z, dx: length, dz: 0, thickness: T, door };
}

function vWall(x: number, z: number, length: number, door?: InteriorWall['door']): InteriorWall {
  return { x, z, dx: 0, dz: length, thickness: T, door };
}

function furn(catalogId: string, x: number, z: number, rotation: FurnSpec['rotation'] = 0): FurnSpec {
  return { catalogId, x, z, rotation };
}

function area(w: number, l: number): number {
  return Math.round((w * l) / 10000);
}

const DEFAULT_FOOT: Record<string, { w: number; l: number }> = {
  'sofa-2': { w: 180, l: 90 },
  armchair: { w: 80, l: 80 },
  'table-dining': { w: 140, l: 80 },
  chair: { w: 45, l: 50 },
  'bed-160': { w: 160, l: 200 },
  wardrobe: { w: 120, l: 60 },
  'tv-stand': { w: 140, l: 40 },
  desk: { w: 120, l: 60 },
  nightstand: { w: 45, l: 40 },
  shelf: { w: 80, l: 35 },
};

function footW(catalogId: string, rotation: FurnSpec['rotation']): number {
  const s = DEFAULT_FOOT[catalogId] ?? { w: 80, l: 80 };
  return rotation === 90 || rotation === 270 ? s.l : s.w;
}

function mirrorX(layout: ApartmentLayout): ApartmentLayout {
  const W = layout.room.width;
  const walls = layout.walls.map((w) => {
    if (w.dx === 0) {
      return { ...w, x: W - w.x };
    }
    const nx = W - w.x - w.dx;
    const door = w.door
      ? { ...w.door, offset: w.dx - w.door.offset - w.door.width }
      : undefined;
    return { ...w, x: nx, door };
  });
  const zones = layout.zones.map((z) => ({ ...z, x: W - z.x - z.w }));
  const furniture = layout.furniture.map((f) => {
    const w = footW(f.catalogId, f.rotation);
    const rotation = ((360 - f.rotation) % 360) as FurnSpec['rotation'];
    return { ...f, x: W - f.x - w, rotation };
  });
  return {
    ...layout,
    walls,
    zones,
    furniture,
    spawn: { x: W - layout.spawn.x, z: layout.spawn.z },
  };
}

/** 1-room mid / studio — compact living + kitchen, hall, bath. */
function studio(): ApartmentLayout {
  const width = 620;
  const length = 740;
  return {
    room: { width, length, height: H },
    areaM2: area(width, length),
    spawn: { x: 90, z: 700 },
    walls: [
      hWall(0, 560, width, { offset: 40, width: DOOR }),
      vWall(220, 560, 180),
      vWall(400, 560, 180),
    ],
    zones: [
      zone('hall', 'hall', 'Прихожая', 'Dahliz', 0, 560, 220, 180),
      zone('bath', 'bath', 'Санузел', 'Hammom', 220, 560, 180, 180),
      zone('closet', 'closet', 'Гардероб', 'Garderob', 400, 560, 220, 180),
      zone('living', 'living', 'Гостиная-студия', 'Studiya', 0, 0, width, 560),
    ],
    furniture: [
      furn('wardrobe', 430, 590, 0),
      furn('sofa-2', 40, 80, 0),
      furn('armchair', 240, 90, 90),
      furn('tv-stand', 40, 420, 180),
      furn('table-dining', 400, 80, 0),
      furn('chair', 430, 180, 180),
      furn('chair', 490, 180, 180),
      furn('shelf', 520, 300, 90),
    ],
  };
}

/** 2-room mid — bedroom + living/kitchen. */
function twoMid(): ApartmentLayout {
  const width = 780;
  const length = 920;
  return {
    room: { width, length, height: H },
    areaM2: area(width, length),
    spawn: { x: 300, z: 880 },
    walls: [
      hWall(0, 760, width, { offset: 240, width: DOOR }),
      vWall(200, 760, 160),
      vWall(380, 0, 760, { offset: 520, width: DOOR }),
      hWall(0, 420, 380, { offset: 40, width: DOOR }),
    ],
    zones: [
      zone('hall', 'hall', 'Прихожая', 'Dahliz', 200, 760, 280, 160),
      zone('bath', 'bath', 'Санузел', 'Hammom', 0, 760, 200, 160),
      zone('kitchen', 'kitchen', 'Кухня', 'Oshxona', 0, 420, 380, 340),
      zone('bedroom', 'bedroom', 'Спальня', 'Yotoqxona', 0, 0, 380, 420),
      zone('living', 'living', 'Гостиная', 'Mehmonxona', 380, 0, 400, 760),
    ],
    furniture: [
      furn('wardrobe', 480, 780, 0),
      furn('bed-160', 40, 40, 0),
      furn('nightstand', 210, 40, 0),
      furn('wardrobe', 40, 280, 90),
      furn('table-dining', 40, 460, 0),
      furn('chair', 70, 560, 180),
      furn('chair', 130, 560, 180),
      furn('shelf', 280, 460, 90),
      furn('sofa-2', 420, 80, 90),
      furn('armchair', 640, 80, 180),
      furn('tv-stand', 520, 500, 0),
    ],
  };
}

/** 2-room corner — extra facade: kitchen on second street wall. */
function twoCorner(): ApartmentLayout {
  const width = 860;
  const length = 860;
  return {
    room: { width, length, height: H },
    areaM2: area(width, length),
    spawn: { x: 120, z: 820 },
    walls: [
      hWall(0, 700, width, { offset: 60, width: DOOR }),
      vWall(240, 700, 160),
      vWall(480, 0, 700, { offset: 80, width: DOOR }),
      hWall(480, 360, 380, { offset: 40, width: DOOR }),
    ],
    zones: [
      zone('hall', 'hall', 'Прихожая', 'Dahliz', 0, 700, 240, 160),
      zone('bath', 'bath', 'Санузел', 'Hammom', 240, 700, 240, 160),
      zone('closet', 'closet', 'Гардероб', 'Garderob', 480, 700, 380, 160),
      zone('living', 'living', 'Гостиная', 'Mehmonxona', 0, 0, 480, 700),
      zone('kitchen', 'kitchen', 'Кухня с эркером', 'Erkerli oshxona', 480, 360, 380, 340),
      zone('bedroom', 'bedroom', 'Спальня', 'Yotoqxona', 480, 0, 380, 360),
    ],
    furniture: [
      furn('wardrobe', 520, 730, 0),
      furn('sofa-2', 40, 80, 0),
      furn('armchair', 240, 80, 90),
      furn('tv-stand', 40, 420, 180),
      furn('table-dining', 520, 420, 0),
      furn('chair', 550, 520, 180),
      furn('chair', 620, 520, 180),
      furn('shelf', 760, 400, 90),
      furn('bed-160', 520, 40, 0),
      furn('nightstand', 700, 40, 0),
      furn('desk', 520, 260, 0),
    ],
  };
}

/** 3-room mid — two bedrooms along one facade. */
function threeMid(): ApartmentLayout {
  const width = 980;
  const length = 920;
  return {
    room: { width, length, height: H },
    areaM2: area(width, length),
    spawn: { x: 140, z: 880 },
    walls: [
      hWall(0, 760, width, { offset: 80, width: DOOR }),
      vWall(260, 760, 160),
      vWall(320, 0, 760, { offset: 500, width: DOOR }),
      vWall(650, 0, 420, { offset: 160, width: DOOR }),
      hWall(320, 420, 660, { offset: 40, width: DOOR }),
    ],
    zones: [
      zone('hall', 'hall', 'Прихожая', 'Dahliz', 0, 760, 260, 160),
      zone('bath', 'bath', 'Санузел', 'Hammom', 260, 760, 280, 160),
      zone('closet', 'closet', 'Гардероб', 'Garderob', 540, 760, 440, 160),
      zone('kitchen', 'kitchen', 'Кухня', 'Oshxona', 0, 0, 320, 760),
      zone('living', 'living', 'Гостиная', 'Mehmonxona', 320, 420, 660, 340),
      zone('br1', 'bedroom', 'Спальня 1', 'Yotoqxona 1', 320, 0, 330, 420),
      zone('br2', 'bedroom', 'Спальня 2', 'Yotoqxona 2', 650, 0, 330, 420),
    ],
    furniture: [
      furn('wardrobe', 580, 790, 0),
      furn('table-dining', 40, 80, 0),
      furn('chair', 70, 180, 180),
      furn('chair', 140, 180, 180),
      furn('shelf', 40, 400, 0),
      furn('sofa-2', 360, 480, 0),
      furn('armchair', 560, 500, 90),
      furn('tv-stand', 360, 680, 180),
      furn('bed-160', 340, 40, 0),
      furn('nightstand', 520, 40, 0),
      furn('wardrobe', 340, 280, 90),
      furn('bed-160', 680, 40, 0),
      furn('nightstand', 850, 40, 0),
      furn('desk', 680, 280, 0),
    ],
  };
}

/** 3-room corner — bedrooms on both street facades, living in the inner L. */
function threeCorner(): ApartmentLayout {
  const width = 1040;
  const length = 960;
  return {
    room: { width, length, height: H },
    areaM2: area(width, length),
    spawn: { x: 160, z: 920 },
    walls: [
      hWall(0, 800, width, { offset: 80, width: DOOR }),
      vWall(280, 800, 160),
      vWall(420, 0, 800, { offset: 560, width: DOOR }),
      hWall(0, 420, 420, { offset: 40, width: DOOR }),
      hWall(420, 380, 620, { offset: 80, width: DOOR }),
      vWall(720, 0, 380, { offset: 140, width: DOOR }),
    ],
    zones: [
      zone('hall', 'hall', 'Прихожая', 'Dahliz', 0, 800, 280, 160),
      zone('bath', 'bath', 'Санузел', 'Hammom', 280, 800, 260, 160),
      zone('closet', 'closet', 'Гардероб', 'Garderob', 540, 800, 500, 160),
      zone('br1', 'bedroom', 'Спальня (фасад)', 'Yotoqxona (fasad)', 0, 0, 420, 420),
      zone('kitchen', 'kitchen', 'Кухня', 'Oshxona', 0, 420, 420, 380),
      zone('living', 'living', 'Гостиная с эркером', 'Erkerli mehmonxona', 420, 380, 620, 420),
      zone('br2', 'bedroom', 'Спальня 2', 'Yotoqxona 2', 420, 0, 300, 380),
      zone('br3', 'closet', 'Кабинет', 'Kabinet', 720, 0, 320, 380),
    ],
    furniture: [
      furn('wardrobe', 580, 830, 0),
      furn('bed-160', 40, 40, 0),
      furn('nightstand', 220, 40, 0),
      furn('wardrobe', 40, 280, 90),
      furn('table-dining', 40, 460, 0),
      furn('chair', 70, 560, 180),
      furn('chair', 140, 560, 180),
      furn('shelf', 280, 460, 90),
      furn('sofa-2', 460, 440, 0),
      furn('armchair', 680, 460, 90),
      furn('tv-stand', 500, 680, 180),
      furn('bed-160', 440, 40, 0),
      furn('nightstand', 620, 40, 0),
      furn('desk', 760, 40, 0),
      furn('chair', 800, 120, 180),
      furn('shelf', 920, 40, 90),
    ],
  };
}

export function buildLayout(rooms: RoomCount, corner: boolean, variant: number, _facades: Facade[]): ApartmentLayout {
  let layout: ApartmentLayout;
  if (rooms === 1) layout = studio();
  else if (rooms === 2) layout = corner ? twoCorner() : twoMid();
  else layout = corner ? threeCorner() : threeMid();
  if (variant % 2 === 1) layout = mirrorX(layout);
  return layout;
}

export function roomsLabel(rooms: RoomCount, lang: 'ru' | 'uz'): string {
  if (lang === 'uz') {
    if (rooms === 1) return '1 xonali';
    if (rooms === 2) return '2 xonali';
    return '3 xonali';
  }
  if (rooms === 1) return '1-комнатная';
  if (rooms === 2) return '2-комнатная';
  return '3-комнатная';
}
