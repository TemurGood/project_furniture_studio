import * as THREE from 'three';

/**
 * Procedural low-poly furniture in unit space:
 * X ∈ [-0.5, 0.5], Y ∈ [0, 1], Z ∈ [-0.5, 0.5]
 * Scaled later by real size (width, height, length) in meters.
 */

export interface FurnitureBuild {
  group: THREE.Group;
  /** Materials that tint on collision / selection */
  bodyMats: THREE.MeshStandardMaterial[];
}

function woodMat(hex: string, roughness = 0.75): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness: 0.04,
  });
}

function fabricMat(hex: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness: 0.92,
    metalness: 0,
  });
}

function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  cast = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function darker(hex: string, amount = 0.22): string {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, -amount);
  return `#${c.getHexString()}`;
}

function lighter(hex: string, amount = 0.12): string {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, -0.05, amount);
  return `#${c.getHexString()}`;
}

function buildSofa(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const body = fabricMat(color);
  const frame = woodMat(darker(color, 0.28), 0.65);
  const cushion = fabricMat(lighter(color, 0.1));

  // Base / plinth
  box(group, 0.96, 0.12, 0.72, 0, 0.06, 0.02, frame);
  // Seat
  box(group, 0.92, 0.22, 0.58, 0, 0.23, 0.04, cushion);
  // Back cushion
  box(group, 0.92, 0.42, 0.14, 0, 0.55, -0.28, body);
  // Back frame
  box(group, 0.96, 0.48, 0.08, 0, 0.52, -0.36, frame);
  // Arms
  box(group, 0.1, 0.38, 0.7, -0.43, 0.31, 0, frame);
  box(group, 0.1, 0.38, 0.7, 0.43, 0.31, 0, frame);
  // Seat split hint (middle seam)
  box(group, 0.02, 0.2, 0.54, 0, 0.24, 0.04, frame, false);
  // Legs
  const leg = woodMat(darker(color, 0.4), 0.55);
  for (const [lx, lz] of [
    [-0.4, -0.28],
    [0.4, -0.28],
    [-0.4, 0.28],
    [0.4, 0.28],
  ] as const) {
    box(group, 0.06, 0.08, 0.06, lx, 0.04, lz, leg);
  }

  return { group, bodyMats: [body, cushion, frame, leg] };
}

function buildArmchair(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const body = fabricMat(color);
  const frame = woodMat(darker(color, 0.25));
  const cushion = fabricMat(lighter(color, 0.08));

  box(group, 0.88, 0.14, 0.82, 0, 0.1, 0.02, frame);
  box(group, 0.78, 0.2, 0.62, 0, 0.27, 0.05, cushion);
  box(group, 0.78, 0.48, 0.16, 0, 0.58, -0.28, body);
  box(group, 0.12, 0.42, 0.78, -0.38, 0.36, 0, frame);
  box(group, 0.12, 0.42, 0.78, 0.38, 0.36, 0, frame);
  const leg = woodMat(darker(color, 0.38));
  for (const [lx, lz] of [
    [-0.32, -0.3],
    [0.32, -0.3],
    [-0.32, 0.3],
    [0.32, 0.3],
  ] as const) {
    box(group, 0.07, 0.1, 0.07, lx, 0.05, lz, leg);
  }

  return { group, bodyMats: [body, cushion, frame, leg] };
}

function buildDiningTable(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const top = woodMat(color, 0.55);
  const apron = woodMat(darker(color, 0.15), 0.6);
  const leg = woodMat(darker(color, 0.3), 0.5);

  box(group, 1, 0.06, 1, 0, 0.97, 0, top);
  box(group, 0.9, 0.06, 0.88, 0, 0.91, 0, apron);
  for (const [lx, lz] of [
    [-0.42, -0.4],
    [0.42, -0.4],
    [-0.42, 0.4],
    [0.42, 0.4],
  ] as const) {
    box(group, 0.07, 0.88, 0.07, lx, 0.44, lz, leg);
  }

  return { group, bodyMats: [top, apron, leg] };
}

function buildChair(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const seat = woodMat(color, 0.6);
  const frame = woodMat(darker(color, 0.2), 0.55);
  const back = woodMat(lighter(color, 0.05), 0.65);

  box(group, 0.82, 0.08, 0.78, 0, 0.48, 0.04, seat);
  // Backrest
  box(group, 0.78, 0.42, 0.07, 0, 0.75, -0.34, back);
  box(group, 0.08, 0.5, 0.08, -0.35, 0.7, -0.34, frame);
  box(group, 0.08, 0.5, 0.08, 0.35, 0.7, -0.34, frame);
  // Crossbar
  box(group, 0.7, 0.05, 0.05, 0, 0.62, -0.34, frame, false);
  const leg = woodMat(darker(color, 0.35));
  for (const [lx, lz] of [
    [-0.34, -0.3],
    [0.34, -0.3],
    [-0.34, 0.32],
    [0.34, 0.32],
  ] as const) {
    box(group, 0.06, 0.44, 0.06, lx, 0.22, lz, leg);
  }

  return { group, bodyMats: [seat, frame, back, leg] };
}

function buildBed(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const frame = woodMat(darker(color, 0.15), 0.6);
  const mattress = fabricMat(lighter(color, 0.25));
  const linen = fabricMat(lighter(color, 0.35));
  const pillow = fabricMat('#E8E0D4');

  // Frame base
  box(group, 0.98, 0.18, 0.96, 0, 0.14, 0, frame);
  // Mattress
  box(group, 0.92, 0.22, 0.9, 0, 0.34, 0.02, mattress);
  // Blanket fold at foot
  box(group, 0.9, 0.08, 0.35, 0, 0.48, 0.28, linen);
  // Headboard
  box(group, 1, 0.55, 0.08, 0, 0.55, -0.46, frame);
  // Pillows
  box(group, 0.38, 0.12, 0.22, -0.22, 0.52, -0.28, pillow);
  box(group, 0.38, 0.12, 0.22, 0.22, 0.52, -0.28, pillow);
  // Legs
  const leg = woodMat(darker(color, 0.35));
  for (const [lx, lz] of [
    [-0.42, -0.4],
    [0.42, -0.4],
    [-0.42, 0.4],
    [0.42, 0.4],
  ] as const) {
    box(group, 0.07, 0.1, 0.07, lx, 0.05, lz, leg);
  }

  return { group, bodyMats: [frame, mattress, linen, pillow, leg] };
}

function buildWardrobe(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const body = woodMat(color, 0.7);
  const door = woodMat(lighter(color, 0.06), 0.65);
  const trim = woodMat(darker(color, 0.2), 0.55);
  const handle = woodMat(darker(color, 0.45), 0.4);

  // Cabinet body
  box(group, 0.96, 0.96, 0.9, 0, 0.5, 0, body);
  // Left / right doors (slightly proud)
  box(group, 0.44, 0.88, 0.04, -0.23, 0.5, 0.46, door);
  box(group, 0.44, 0.88, 0.04, 0.23, 0.5, 0.46, door);
  // Center seam
  box(group, 0.02, 0.88, 0.05, 0, 0.5, 0.47, trim, false);
  // Top crown
  box(group, 1, 0.04, 0.95, 0, 0.98, 0, trim);
  // Handles
  box(group, 0.03, 0.12, 0.03, -0.06, 0.5, 0.5, handle);
  box(group, 0.03, 0.12, 0.03, 0.06, 0.5, 0.5, handle);
  // Plinth
  box(group, 0.94, 0.06, 0.88, 0, 0.03, 0, trim);

  return { group, bodyMats: [body, door, trim, handle] };
}

function buildTvStand(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const body = woodMat(color, 0.65);
  const door = woodMat(lighter(color, 0.08), 0.6);
  const niche = woodMat(darker(color, 0.25), 0.8);
  const leg = woodMat(darker(color, 0.3));

  box(group, 0.98, 0.7, 0.9, 0, 0.45, 0, body);
  // Open niche center
  box(group, 0.4, 0.35, 0.7, 0, 0.55, 0.05, niche);
  // Side doors
  box(group, 0.24, 0.5, 0.04, -0.34, 0.45, 0.46, door);
  box(group, 0.24, 0.5, 0.04, 0.34, 0.45, 0.46, door);
  // Top slab
  box(group, 1, 0.08, 0.95, 0, 0.86, 0, woodMat(lighter(color, 0.05)));
  for (const [lx, lz] of [
    [-0.42, -0.35],
    [0.42, -0.35],
    [-0.42, 0.35],
    [0.42, 0.35],
  ] as const) {
    box(group, 0.06, 0.12, 0.06, lx, 0.06, lz, leg);
  }

  return { group, bodyMats: [body, door, niche, leg] };
}

function buildDesk(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const top = woodMat(color, 0.5);
  const frame = woodMat(darker(color, 0.18), 0.55);
  const drawer = woodMat(lighter(color, 0.05), 0.6);
  const leg = woodMat(darker(color, 0.32));

  box(group, 1, 0.06, 1, 0, 0.97, 0, top);
  // Pedestal left
  box(group, 0.28, 0.7, 0.85, -0.32, 0.4, 0, frame);
  box(group, 0.24, 0.18, 0.04, -0.32, 0.55, 0.44, drawer);
  box(group, 0.24, 0.18, 0.04, -0.32, 0.32, 0.44, drawer);
  // Right legs
  box(group, 0.07, 0.88, 0.07, 0.42, 0.44, -0.38, leg);
  box(group, 0.07, 0.88, 0.07, 0.42, 0.44, 0.38, leg);
  // Modesty panel
  box(group, 0.55, 0.28, 0.04, 0.1, 0.55, -0.42, frame, false);

  return { group, bodyMats: [top, frame, drawer, leg] };
}

function buildNightstand(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const body = woodMat(color, 0.65);
  const drawer = woodMat(lighter(color, 0.07), 0.6);
  const top = woodMat(lighter(color, 0.04), 0.5);
  const handle = woodMat(darker(color, 0.4));

  box(group, 0.9, 0.78, 0.88, 0, 0.45, 0, body);
  box(group, 0.96, 0.06, 0.94, 0, 0.9, 0, top);
  box(group, 0.78, 0.22, 0.05, 0, 0.58, 0.45, drawer);
  box(group, 0.78, 0.22, 0.05, 0, 0.3, 0.45, drawer);
  box(group, 0.2, 0.03, 0.03, 0, 0.58, 0.49, handle);
  box(group, 0.2, 0.03, 0.03, 0, 0.3, 0.49, handle);
  const leg = woodMat(darker(color, 0.3));
  for (const [lx, lz] of [
    [-0.35, -0.32],
    [0.35, -0.32],
    [-0.35, 0.32],
    [0.35, 0.32],
  ] as const) {
    box(group, 0.07, 0.1, 0.07, lx, 0.05, lz, leg);
  }

  return { group, bodyMats: [body, drawer, top, handle, leg] };
}

function buildShelf(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const side = woodMat(color, 0.65);
  const board = woodMat(lighter(color, 0.08), 0.55);
  const back = woodMat(darker(color, 0.12), 0.8);

  // Sides
  box(group, 0.08, 1, 0.95, -0.46, 0.5, 0, side);
  box(group, 0.08, 1, 0.95, 0.46, 0.5, 0, side);
  // Back panel
  box(group, 0.92, 1, 0.04, 0, 0.5, -0.45, back);
  // Shelves
  for (const y of [0.08, 0.32, 0.56, 0.8, 0.96]) {
    box(group, 0.88, 0.04, 0.9, 0, y, 0.02, board);
  }

  return { group, bodyMats: [side, board, back] };
}

function buildFallbackBox(color: string): FurnitureBuild {
  const group = new THREE.Group();
  const mat = woodMat(color);
  box(group, 1, 1, 1, 0, 0.5, 0, mat);
  return { group, bodyMats: [mat] };
}

const BUILDERS: Record<string, (color: string) => FurnitureBuild> = {
  'sofa-2': buildSofa,
  armchair: buildArmchair,
  'table-dining': buildDiningTable,
  chair: buildChair,
  'bed-160': buildBed,
  wardrobe: buildWardrobe,
  'tv-stand': buildTvStand,
  desk: buildDesk,
  nightstand: buildNightstand,
  shelf: buildShelf,
};

export function createFurnitureMesh(catalogId: string, color: string): FurnitureBuild {
  const build = BUILDERS[catalogId] ?? buildFallbackBox;
  return build(color);
}

export function disposeFurnitureGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const m = obj.material;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else m.dispose();
    }
  });
}
