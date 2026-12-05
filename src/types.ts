export type Lang = 'ru' | 'uz';

export type Rotation = 0 | 90 | 180 | 270;

export interface Room {
  width: number;
  length: number;
  height: number;
}

export interface Size3 {
  width: number;
  height: number;
  length: number;
}

export interface CatalogItem {
  id: string;
  name: { ru: string; uz: string };
  category: string;
  defaultSize: Size3;
  model?: string;
  color?: string;
}

export interface CatalogFile {
  items: CatalogItem[];
}

export interface Placement {
  id: string;
  catalogId: string;
  size: Size3;
  x: number;
  z: number;
  rotation: Rotation;
}

export interface Order {
  createdAt: string;
  lang: Lang;
  room: Room;
  userHeightCm: number;
  placements: Placement[];
  note?: string;
  contact?: string;
  apartment?: {
    number: string;
    floor: number;
    rooms: number;
    areaM2: number;
    corner: boolean;
  };
}

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type CollisionReason =
  | { kind: 'wall'; axis: 'width' | 'length'; shortfallCm: number }
  | { kind: 'overlap'; otherId: string; otherName: string };

export type FindPlaceResult =
  | {
      ok: true;
      x: number;
      z: number;
      rotation: Rotation;
    }
  | {
      ok: false;
      shortfallCm: number;
      reason: 'too-large' | 'blocked';
      axis?: 'width' | 'length' | 'both';
    };
