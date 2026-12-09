import type { Placement, Room, Rotation, Size3 } from '../types';

export type Facade = 'N' | 'S' | 'E' | 'W';
export type RoomCount = 1 | 2 | 3;
export type ZoneKind = 'living' | 'bedroom' | 'kitchen' | 'bath' | 'hall' | 'closet';

export interface InteriorWall {
  /** Axis-aligned segment in cm. Either dx≈0 or dz≈0. */
  x: number;
  z: number;
  dx: number;
  dz: number;
  thickness: number;
  /** Door opening along the wall, offset from (x,z) in cm, width cm. */
  door?: { offset: number; width: number };
}

export interface Zone {
  id: string;
  kind: ZoneKind;
  name: { ru: string; uz: string };
  x: number;
  z: number;
  w: number;
  l: number;
}

export interface FurnSpec {
  catalogId: string;
  x: number;
  z: number;
  rotation: Rotation;
  size?: Size3;
}

export interface ApartmentLayout {
  room: Room;
  walls: InteriorWall[];
  zones: Zone[];
  furniture: FurnSpec[];
  spawn: { x: number; z: number };
  areaM2: number;
}

export interface UnitSlot {
  code: string;
  corner: boolean;
  facades: Facade[];
  /** Floor-plate grid */
  col: number;
  row: number;
}

export type ApartmentSaleStatus = 'в продаже' | 'продана';

export interface ApartmentSale {
  number: string;
  rooms: number;
  area: number;
  floor: number;
  price: number;
  status: ApartmentSaleStatus;
}

export interface ApartmentUnit {
  id: string;
  number: string;
  floor: number;
  slot: UnitSlot;
  rooms: RoomCount;
  layout: ApartmentLayout;
  areaM2: number;
  price?: number;
  status?: ApartmentSaleStatus;
}

export interface Building {
  id: string;
  name: { ru: string; uz: string };
  floors: number;
  slots: UnitSlot[];
  units: ApartmentUnit[];
}

export type LoadedPlacement = Placement;
