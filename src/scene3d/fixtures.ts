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

export function addStairMesh(
  parent: THREE.Group,
  lengthM: number,
  widthM: number,
  originX = 0,
  originZ = 0,
): void {
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a6550, roughness: 0.7 });
  const steps = 14;
  const stepL = lengthM / steps;
  const stepH = 0.16;
  for (let i = 0; i < steps; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(widthM * 0.85, stepH, stepL * 0.92), wood);
    m.position.set(originX + widthM / 2, stepH / 2 + i * 0.02, originZ + stepL * (i + 0.5));
    m.receiveShadow = true;
    parent.add(m);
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
      const x = 4 + c * (bayW + 0.45);
      const z = r === 0 ? 6 : cmToM(lengthCm) - 6;
      const rot = r === 0 ? 0 : Math.PI;
      addCar(parent, x, z, rot, colors[Math.floor(rnd() * colors.length)]!);
    }
  }
}
