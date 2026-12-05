import * as THREE from 'three';
import { cmToM } from '../units';
import type { Zone } from '../building/types';

function box(g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material): void {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
}

export function addZoneFixtures(parent: THREE.Group, zone: Zone): void {
  const x0 = cmToM(zone.x);
  const z0 = cmToM(zone.z);
  const w = cmToM(zone.w);
  const l = cmToM(zone.l);
  if (zone.kind === 'bath') {
    const ceramic = new THREE.MeshStandardMaterial({ color: 0xf2f4f5, roughness: 0.35, metalness: 0.08 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xb0b8bc, roughness: 0.25, metalness: 0.7 });
    const g = new THREE.Group();
    // Toilet
    box(g, 0.38, 0.42, 0.55, x0 + 0.35, 0.21, z0 + 0.4, ceramic);
    box(g, 0.36, 0.38, 0.18, x0 + 0.35, 0.62, z0 + 0.22, ceramic);
    // Sink
    box(g, 0.55, 0.12, 0.4, x0 + w - 0.4, 0.82, z0 + 0.35, ceramic);
    box(g, 0.08, 0.7, 0.08, x0 + w - 0.4, 0.35, z0 + 0.35, chrome);
    // Shower tray
    box(g, Math.min(0.9, w * 0.4), 0.08, Math.min(0.9, l * 0.4), x0 + w * 0.55, 0.04, z0 + l - 0.5, ceramic);
    parent.add(g);
  }
  if (zone.kind === 'kitchen') {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b5340, roughness: 0.7 });
    const stone = new THREE.MeshStandardMaterial({ color: 0xd8d2c8, roughness: 0.4 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x8a9094, roughness: 0.3, metalness: 0.55 });
    const g = new THREE.Group();
    const run = Math.min(w - 0.3, 2.4);
    box(g, run, 0.9, 0.55, x0 + run / 2 + 0.1, 0.45, z0 + 0.32, wood);
    box(g, run, 0.06, 0.6, x0 + run / 2 + 0.1, 0.93, z0 + 0.32, stone);
    box(g, 0.55, 1.7, 0.55, x0 + w - 0.4, 0.85, z0 + 0.35, steel);
    box(g, 0.5, 0.08, 0.48, x0 + 0.7, 0.98, z0 + 0.32, steel);
    parent.add(g);
  }
}

export const STAIR_RISE = 2.85;

export function stairSurfaceY(xM: number, zM: number, vol: { x: number; z: number; w: number; l: number }): number {
  const lx = xM - cmToM(vol.x);
  const lz = zM - cmToM(vol.z);
  const w = cmToM(vol.w);
  const l = Math.max(0.2, cmToM(vol.l));
  const tn = 1 - Math.max(0, Math.min(1, lz / l));
  const ts = Math.max(0, Math.min(1, lz / l));
  if (lx < w * 0.5) return tn * (STAIR_RISE / 2);
  return STAIR_RISE / 2 + ts * (STAIR_RISE / 2);
}

export function addStairMesh(
  parent: THREE.Group,
  lengthM: number,
  widthM: number,
  originX = 0,
  originZ = 0,
): void {
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8176, roughness: 0.72 });
  const rail = new THREE.MeshStandardMaterial({ color: 0x3a3530, roughness: 0.45, metalness: 0.35 });
  const soffit = new THREE.MeshStandardMaterial({ color: 0xb8b0a4, roughness: 0.85 });
  const steps = 12;
  const run = widthM * 0.42;
  const stepL = lengthM / steps;
  const half = STAIR_RISE / 2;
  for (let i = 0; i < steps; i++) {
    const y0 = ((i + 0.5) / steps) * half;
    const zNorth = originZ + stepL * (steps - i - 0.5);
    const west = new THREE.Mesh(new THREE.BoxGeometry(run, 0.16, stepL * 0.95), stone);
    west.position.set(originX + run / 2 + 0.08, y0, zNorth);
    west.receiveShadow = true;
    parent.add(west);
    const y1 = half + ((i + 0.5) / steps) * half;
    const zSouth = originZ + stepL * (i + 0.5);
    const east = new THREE.Mesh(new THREE.BoxGeometry(run, 0.16, stepL * 0.95), stone);
    east.position.set(originX + widthM - run / 2 - 0.08, y1, zSouth);
    east.receiveShadow = true;
    parent.add(east);
  }
  const land = new THREE.Mesh(new THREE.BoxGeometry(widthM * 0.92, 0.14, 0.85), stone);
  land.position.set(originX + widthM / 2, half, originZ + 0.42);
  land.receiveShadow = true;
  parent.add(land);
  const divider = new THREE.Mesh(new THREE.BoxGeometry(0.12, STAIR_RISE + 3.1, lengthM * 0.92), soffit);
  divider.position.set(originX + widthM / 2, (STAIR_RISE + 3.1) / 2, originZ + lengthM / 2);
  parent.add(divider);
  const railH = 0.95;
  for (const x of [originX + 0.04, originX + widthM - 0.04]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, railH, lengthM), rail);
    bar.position.set(x, railH / 2 + 0.9, originZ + lengthM / 2);
    parent.add(bar);
  }
}

export function addCorridorDecor(
  parent: THREE.Group,
  corr: { x: number; z: number; w: number; l: number },
  rnd: () => number,
  doors: Array<{ x: number; z: number; width: number; axis: 'x' | 'z' }> = [],
): void {
  const x0 = cmToM(corr.x);
  const z0 = cmToM(corr.z);
  const w = cmToM(corr.w);
  const l = cmToM(corr.l);
  const runner = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.34, l * 0.88),
    new THREE.MeshStandardMaterial({ color: 0x6b3a32, roughness: 0.85 }),
  );
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(x0 + w / 2, 0.02, z0 + l / 2);
  parent.add(runner);

  const pot = new THREE.MeshStandardMaterial({ color: 0x6a4a3a, roughness: 0.7 });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x3d6b4f, roughness: 0.55 });
  const frame = new THREE.MeshStandardMaterial({ color: 0xc9b07a, roughness: 0.4, metalness: 0.25 });
  const paints = [0x7a5a48, 0x4a5c6b, 0x8a6a4a, 0x5c4a62];
  const nearDoorway = (x: number, z: number) =>
    doors.some((d) => {
      const dx = x - cmToM(d.x);
      const dz = z - cmToM(d.z);
      return Math.hypot(dx, dz) < 1.35;
    });
  const plants = Math.max(3, Math.floor(w / 4.2));
  for (let i = 0; i < plants; i++) {
    const t = (i + 0.5) / plants;
    const x = x0 + w * t;
    const z = z0 + (i % 2 === 0 ? 0.45 : l - 0.45);
    if (nearDoorway(x, z)) continue;
    const g = new THREE.Group();
    box(g, 0.28, 0.32, 0.28, 0, 0.16, 0, pot);
    box(g, 0.08, 0.55, 0.08, 0, 0.55, 0, leaf);
    box(g, 0.42, 0.22, 0.18, 0, 0.82, 0, leaf);
    box(g, 0.18, 0.28, 0.36, 0.05, 0.78, 0.02, leaf);
    g.position.set(x, 0, z);
    parent.add(g);
  }
  const pics = Math.max(4, Math.floor(w / 3.2));
  for (let i = 0; i < pics; i++) {
    const t = (i + 0.6) / pics;
    const x = x0 + w * t;
    const z = z0 + (i % 2 === 0 ? 0.08 : l - 0.08);
    if (nearDoorway(x, z)) continue;
    const pw = 0.7 + rnd() * 0.25;
    const ph = 0.5 + rnd() * 0.2;
    const g = new THREE.Group();
    box(g, pw + 0.06, ph + 0.06, 0.03, 0, 0, 0, frame);
    box(g, pw, ph, 0.04, 0, 0, 0.01, new THREE.MeshStandardMaterial({ color: paints[i % paints.length], roughness: 0.6 }));
    g.position.set(x, 1.55, z);
    parent.add(g);
  }
}

export function addCar(parent: THREE.Group, x: number, z: number, rotY: number, color: number): void {
  const body = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9bb4c4, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.55 });
  const g = new THREE.Group();
  box(g, 1.8, 0.55, 4.2, 0, 0.45, 0, body);
  box(g, 1.5, 0.5, 2.0, 0, 0.95, -0.2, glass);
  for (const [wx, wz] of [
    [-0.75, -1.3],
    [0.75, -1.3],
    [-0.75, 1.3],
    [0.75, 1.3],
  ] as const) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), dark);
    wh.rotation.z = Math.PI / 2;
    wh.position.set(wx, 0.32, wz);
    g.add(wh);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  parent.add(g);
}

export function parkingCars(parent: THREE.Group, rnd: () => number, widthCm: number, lengthCm: number): void {
  const colors = [0x8b3a3a, 0x2c3e50, 0xc4c4c0, 0x3d5c46, 0x1c1c1c, 0xb08d57];
  const bayW = 2.5;
  const cols = Math.floor(cmToM(widthCm) / (bayW + 0.4)) - 2;
  const rows = 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rnd() < 0.38) continue;
      const x = 8 + c * (bayW + 0.45);
      const z = r === 0 ? 12 : cmToM(lengthCm) - 6;
      const rot = r === 0 ? 0 : Math.PI;
      addCar(parent, x, z, rot, colors[Math.floor(rnd() * colors.length)]!);
    }
  }
}
