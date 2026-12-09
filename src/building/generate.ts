import { buildLayout } from './layouts';
import type { ApartmentSale, ApartmentUnit, Building, Facade, RoomCount, UnitSlot } from './types';

export const BUILDING_FLOORS = 16;

export const SLOTS: UnitSlot[] = [
  { code: 'A', col: 0, row: 0, corner: true, facades: ['N', 'W'] },
  { code: 'B', col: 1, row: 0, corner: false, facades: ['N'] },
  { code: 'C', col: 2, row: 0, corner: true, facades: ['N', 'E'] },
  { code: 'D', col: 0, row: 1, corner: true, facades: ['S', 'W'] },
  { code: 'E', col: 1, row: 1, corner: false, facades: ['S'] },
  { code: 'F', col: 2, row: 1, corner: true, facades: ['S', 'E'] },
];

export function mulberry(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRooms(floor: number, slot: UnitSlot, rnd: () => number): RoomCount {
  if (floor === BUILDING_FLOORS) return slot.corner ? 3 : 2;
  if (slot.corner) return rnd() < 0.58 ? 3 : 2;
  return rnd() < 0.42 ? 2 : 1;
}

export function generateBuilding(sales: ApartmentSale[] = []): Building {
  const byNumber = new Map(sales.map((s) => [s.number, s]));
  const units: ApartmentUnit[] = [];
  for (let floor = 1; floor <= BUILDING_FLOORS; floor++) {
    SLOTS.forEach((slot, idx) => {
      const rnd = mulberry(floor * 1009 + idx * 9176 + 42);
      const rooms = pickRooms(floor, slot, rnd);
      const variant = rnd() < 0.5 ? 0 : 1;
      const layout = buildLayout(rooms, slot.corner, variant, slot.facades);
      const number = `${floor}${String(idx + 1).padStart(2, '0')}`;
      const sale = byNumber.get(number);
      units.push({
        id: `${floor}-${slot.code}`,
        number,
        floor,
        slot,
        rooms,
        layout,
        areaM2: sale?.area ?? layout.areaM2,
        price: sale?.price,
        status: sale?.status,
      });
    });
  }
  return {
    id: 'aurora-16',
    name: { ru: 'Residence Aurora', uz: 'Residence Aurora' },
    floors: BUILDING_FLOORS,
    slots: SLOTS,
    units,
  };
}

export function unitsOnFloor(building: Building, floor: number): ApartmentUnit[] {
  return building.units.filter((u) => u.floor === floor);
}

export function facadeLabel(facades: Facade[], lang: 'ru' | 'uz'): string {
  const map: Record<Facade, { ru: string; uz: string }> = {
    N: { ru: 'север', uz: 'shimol' },
    S: { ru: 'юг', uz: 'janub' },
    E: { ru: 'восток', uz: 'sharq' },
    W: { ru: 'запад', uz: 'g‘arb' },
  };
  return facades.map((f) => map[f][lang]).join(' · ');
}
