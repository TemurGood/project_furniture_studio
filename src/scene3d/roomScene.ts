import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Store } from '../store';
import { cmToM } from '../units';
import { t } from '../i18n';
import type { Placement } from '../types';
import { createFurnitureMesh, disposeFurnitureGroup } from './furnitureMeshes';
import { nearDoor, resolveWalk } from '../building/walkCollide';
import type { InteriorWall, Zone } from '../building/types';
import type { DoorDef } from '../building/doors';
import { addCorridorDecor, addStairMesh, addZoneFixtures, parkingCars, stairSurfaceY } from './fixtures';
import {
  asphaltTexture,
  bathTileTexture,
  concreteTexture,
  kitchenTileTexture,
  matFromTex,
  parquetTexture,
  wallpaperTexture,
} from './textures';
import { mulberry } from '../building/generate';

interface FurnMesh {
  group: THREE.Group;
  bodyMats: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
}

export interface WalkHudFrame {
  hint: string;
  locTitle: string;
  locDetail: string;
  xM: number;
  zM: number;
  yaw: number;
  inElevator: boolean;
}

export class RoomScene {
  private store: Store;
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private orbit: OrbitControls;
  private fps: PointerLockControls;
  private roomGroup = new THREE.Group();
  private furnMap = new Map<string, FurnMesh>();
  private unsub: () => void;
  private raf = 0;
  private keys = new Set<string>();
  private clock = new THREE.Clock();
  private onWalkChange?: (on: boolean) => void;
  private onHud?: (frame: WalkHudFrame) => void;
  private doorMeshes = new Map<string, THREE.Group>();
  private portalCool = 0;
  private prompt = '';
  private cabinHold = false;

  constructor(container: HTMLElement, store: Store) {
    this.container = container;
    this.store = store;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1c1814);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 400);
    this.camera.position.set(2, 1.7, 4);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    container.appendChild(this.renderer.domElement);

    const amb = new THREE.AmbientLight(0xfff0e0, 0.55);
    this.scene.add(amb);
    const dir = new THREE.DirectionalLight(0xffe6c8, 1.05);
    dir.position.set(3, 6, 2);
    dir.castShadow = true;
    this.scene.add(dir);
    const fill = new THREE.DirectionalLight(0xc8d8ff, 0.25);
    fill.position.set(-2, 3, -3);
    this.scene.add(fill);

    this.scene.add(this.roomGroup);

    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.enableDamping = true;
    this.orbit.maxPolarAngle = Math.PI * 0.49;
    this.orbit.target.set(1.5, 0.8, 2);

    this.fps = new PointerLockControls(this.camera, this.renderer.domElement);
    this.renderer.domElement.addEventListener('click', () => {
      if (this.store.state.walkMode && !this.cabinHold && !this.fps.isLocked) this.fps.lock();
    });

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.fps.addEventListener('unlock', () => {
      if (this.cabinHold) return;
      if (this.store.state.walkMode) this.exitWalk();
    });

    this.unsub = store.subscribe(() => this.sync());
    this.sync();
    this.resize();
    this.loop();

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(container);
    (this as unknown as { _ro: ResizeObserver })._ro = ro;
  }

  setWalkChangeHandler(fn: (on: boolean) => void): void {
    this.onWalkChange = fn;
  }

  setHudHandler(fn: (frame: WalkHudFrame) => void): void {
    this.onHud = fn;
  }

  relockLook(): void {
    this.cabinHold = false;
    if (this.store.state.walkMode) this.fps.lock();
  }

  walkPrompt(): string {
    return this.prompt;
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.unsub();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private fovForHeight(cm: number): number {
    // Base 60° at 170 cm; mild adjust ± few degrees
    return 60 + ((170 - cm) / 170) * 6;
  }

  applyUserHeight(): void {
    const h = this.store.state.userHeightCm;
    this.camera.fov = this.fovForHeight(h);
    this.camera.updateProjectionMatrix();
    if (this.store.state.walkMode) {
      this.camera.position.y = cmToM(h);
    }
  }

  private placeAtSpawn(): void {
    const { room, userHeightCm, spawn, volumes } = this.store.state;
    const sx = cmToM(spawn.x);
    const sz = cmToM(spawn.z);
    this.camera.position.set(sx, cmToM(userHeightCm), sz);
    const elev = volumes.find((v) => v.kind === 'elevator');
    if (elev && this.store.inElevator(sx, sz)) {
      this.camera.lookAt(cmToM(elev.x) - 1.2, cmToM(userHeightCm), cmToM(elev.z + elev.l / 2));
    } else {
      this.camera.lookAt(cmToM(room.width) / 2, cmToM(userHeightCm), cmToM(room.length) / 2);
    }
    this.applyUserHeight();
  }

  enterWalk(): void {
    this.store.spawnAtSelectedUnit();
    this.orbit.enabled = false;
    this.placeAtSpawn();
    this.store.setWalkMode(true);
    this.fps.lock();
    const el = this.container;
    if (el.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
    this.onWalkChange?.(true);
  }

  exitWalk(): void {
    this.cabinHold = false;
    if (this.fps.isLocked) this.fps.unlock();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    this.orbit.enabled = true;
    this.store.setWalkMode(false);
    this.store.spawnAtSelectedUnit();
    this.frameRoom();
    this.onWalkChange?.(false);
  }

  private frameRoom(): void {
    const { room } = this.store.state;
    const w = cmToM(room.width);
    const l = cmToM(room.length);
    const h = cmToM(room.height);
    // High 3/4 corner view so floor + furniture are visible immediately.
    const span = Math.max(w, l);
    this.camera.position.set(w * 0.55 + span * 0.55, Math.max(h * 1.15, span * 0.7), l * 0.55 + span * 0.55);
    this.orbit.target.set(w / 2, h * 0.2, l / 2);
    this.orbit.update();
    this.applyUserHeight();
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (!this.store.state.walkMode) return;
    if (e.code === 'KeyE') {
      e.preventDefault();
      this.interactDoor();
    }
    if (this.store.inElevator(this.camera.position.x, this.camera.position.z)) {
      if (e.code === 'KeyP') this.store.rideElevator(0);
      const digit = e.code.match(/^(?:Digit|Numpad)([0-9])$/);
      if (digit) {
        const n = Number(digit[1]);
        const floor = e.shiftKey && n >= 1 && n <= 6 ? 10 + n : n === 0 ? 10 : n;
        this.store.rideElevator(floor);
      }
      if (e.code === 'Minus') this.store.rideElevator(Math.max(0, this.store.state.walkFloor - 1));
      if (e.code === 'Equal') this.store.rideElevator(this.store.state.walkFloor + 1);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private rebuildRoom(): void {
    this.doorMeshes.clear();
    while (this.roomGroup.children.length) {
      const c = this.roomGroup.children.pop()!;
      c.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m.dispose();
        }
      });
    }

    const { room, walkSpace, zones, doors, volumes } = this.store.state;
    const w = cmToM(room.width);
    const l = cmToM(room.length);
    const h = cmToM(room.height);

    this.addZoneFloors(w, l, zones, walkSpace, volumes);
    if (volumes.length) {
      this.addVolumeCeilings(volumes, h, walkSpace);
    } else {
      this.addShellWalls(w, l, h, doors);
          const ceil = new THREE.Mesh(
        new THREE.PlaneGeometry(w, l),
        new THREE.MeshStandardMaterial({
          color: walkSpace === 'parking' ? 0x4a4844 : 0xe8e0d4,
          side: THREE.DoubleSide,
        }),
      );
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(w / 2, h, l / 2);
      this.roomGroup.add(ceil);
    }

    this.addInteriorWalls(this.store.state.interiorWalls, h, zones, volumes);
    this.addOpeningLintel(doors, volumes, h);
    if (walkSpace === 'unit') this.addWindows(w, l, h);
    for (const z of zones) addZoneFixtures(this.roomGroup, z);
    const corr = volumes.find((v) => v.kind === 'corridor');
    if (corr) addCorridorDecor(this.roomGroup, corr, mulberry(this.store.state.walkFloor * 91 + 4), doors);
    this.buildDoors(doors, h);
    if (walkSpace === 'stairs') addStairMesh(this.roomGroup, l, w);
    const stairVol = volumes.find((v) => v.kind === 'stairs');
    if (stairVol) addStairMesh(this.roomGroup, cmToM(stairVol.l), cmToM(stairVol.w), cmToM(stairVol.x), cmToM(stairVol.z));
    if (walkSpace === 'parking') {
      parkingCars(this.roomGroup, mulberry(9041), room.width, room.length);
    }
  }

  private addVolumeCeilings(
    volumes: { x: number; z: number; w: number; l: number; kind: string }[],
    h: number,
    space: string,
  ): void {
    for (const v of volumes) {
      if (v.kind === 'parking') continue;
      const stair = v.kind === 'stairs';
      const ch = stair ? Math.max(h, 6.15) : h;
      const ceil = new THREE.Mesh(
        new THREE.PlaneGeometry(cmToM(v.w), cmToM(v.l)),
        new THREE.MeshStandardMaterial({
          color: space === 'parking' || v.kind === 'parking' ? 0x4a4844 : 0xe8e0d4,
          side: THREE.DoubleSide,
        }),
      );
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(cmToM(v.x + v.w / 2), ch, cmToM(v.z + v.l / 2));
      this.roomGroup.add(ceil);
    }
  }

  private addZoneFloors(
    w: number,
    l: number,
    zones: Zone[],
    space: string,
    volumes: { x: number; z: number; w: number; l: number; kind: string }[] = [],
  ): void {
    const parquet = matFromTex(parquetTexture(), 8, 8);
    const bath = matFromTex(bathTileTexture(), 6, 6);
    const kit = matFromTex(kitchenTileTexture(), 6, 6);
    const conc = matFromTex(concreteTexture(), 10, 6);
    const asphalt = matFromTex(asphaltTexture(), 14, 10);
    if (!volumes.length) {
      const base =
        space === 'parking'
          ? asphalt
          : space === 'corridor' || space === 'elevator' || space === 'stairs'
            ? conc
            : parquet;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, l), base);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(w / 2, 0, l / 2);
      floor.receiveShadow = true;
      this.roomGroup.add(floor);
    } else {
      for (const v of volumes) {
        if (v.kind === 'parking') continue;
        const mat = v.kind === 'apt' ? parquet : conc;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cmToM(v.w), cmToM(v.l)), mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(cmToM(v.x + v.w / 2), 0, cmToM(v.z + v.l / 2));
        mesh.receiveShadow = true;
        this.roomGroup.add(mesh);
      }
    }
    for (const z of zones) {
      let mat = parquet;
      if (z.kind === 'bath') mat = bath;
      else if (z.kind === 'kitchen') mat = kit;
      else if (z.kind === 'hall') mat = matFromTex(concreteTexture(), 4, 3, { color: 0xcfc6b8 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cmToM(z.w), cmToM(z.l)), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(cmToM(z.x + z.w / 2), 0.012, cmToM(z.z + z.l / 2));
      mesh.receiveShadow = true;
      this.roomGroup.add(mesh);
    }
  }

  private addShellWalls(w: number, l: number, h: number, doors: DoorDef[]): void {
    const paper = matFromTex(wallpaperTexture(), 4, 2, { side: THREE.FrontSide });
    const tile = matFromTex(bathTileTexture(), 5, 3, { side: THREE.FrontSide });
    const conc = matFromTex(concreteTexture(), 6, 2, { side: THREE.FrontSide });
    const space = this.store.state.walkSpace;
    const wallMat = space === 'unit' ? paper : conc;
    const entry = doors.find((d) => d.kind === 'entry' || (d.kind === 'unit' && Math.abs(cmToM(d.z) - l) < 0.2));
    const elevW = doors.find((d) => d.kind === 'elevator' && d.axis === 'z' && d.x > this.store.state.room.width * 0.8);
    const stairW = doors.find((d) => d.kind === 'stair' && d.axis === 'z' && d.x < 40);

    const addPlane = (ww: number, hh: number, x: number, y: number, z: number, ry: number, mat = wallMat) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), mat);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.receiveShadow = true;
      this.roomGroup.add(mesh);
    };

    addPlane(w, h, w / 2, h / 2, 0, 0);
    addPlane(l, h, 0, h / 2, l / 2, Math.PI / 2);
    addPlane(l, h, w, h / 2, l / 2, -Math.PI / 2);

    const southDoor = doors.find((d) => d.axis === 'x' && Math.abs(cmToM(d.z) - l) < 0.25);
    if (southDoor) {
      const dw = cmToM(southDoor.width);
      const cx = cmToM(southDoor.x);
      const left = cx - dw / 2;
      const right = cx + dw / 2;
      if (left > 0.05) addPlane(left, h, left / 2, h / 2, l, Math.PI);
      if (w - right > 0.05) addPlane(w - right, h, (right + w) / 2, h / 2, l, Math.PI);
      addPlane(dw, h - 2.15, cx, 2.15 + (h - 2.15) / 2, l, Math.PI);
    } else addPlane(w, h, w / 2, h / 2, l, Math.PI);

    const northDoor = doors.find((d) => d.axis === 'x' && cmToM(d.z) < 0.25);
    if (northDoor) {
      const dw = cmToM(northDoor.width);
      const cx = cmToM(northDoor.x);
      addPlane(Math.max(0.1, cx - dw / 2), h, (cx - dw / 2) / 2, h / 2, 0.01, 0);
      addPlane(Math.max(0.1, w - cx - dw / 2), h, (cx + dw / 2 + w) / 2, h / 2, 0.01, 0);
    }

    void entry;
    void elevW;
    void stairW;
    void tile;
  }

  private addOpeningLintel(
    doors: DoorDef[],
    volumes: { x: number; z: number; w: number; l: number; kind: string }[],
    heightM: number,
  ): void {
    const conc = matFromTex(concreteTexture(), 4, 2);
    for (const d of doors) {
      const stair = volumes.some(
        (v) =>
          v.kind === 'stairs' &&
          d.x >= v.x - 20 &&
          d.x <= v.x + v.w + 20 &&
          d.z >= v.z - 20 &&
          d.z <= v.z + v.l + 20,
      );
      const top = stair ? Math.max(heightM, 6.15) : heightM;
      const lintelH = Math.max(0.2, top - 2.15);
      const w = d.axis === 'x' ? cmToM(d.width) : 0.16;
      const l = d.axis === 'z' ? cmToM(d.width) : 0.16;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, lintelH, l), conc);
      mesh.position.set(cmToM(d.x), 2.15 + lintelH / 2, cmToM(d.z));
      this.roomGroup.add(mesh);
    }
  }

  private addInteriorWalls(
    walls: InteriorWall[],
    heightM: number,
    zones: Zone[],
    volumes: { x: number; z: number; w: number; l: number; kind: string }[] = [],
  ): void {
    const paper = matFromTex(wallpaperTexture('#efe6d4', '#e0d4bc'), 3, 2);
    const tile = matFromTex(bathTileTexture(), 4, 3);
    const wet = (x: number, z: number) => {
      const zn = zones.find((v) => x >= v.x && x <= v.x + v.w && z >= v.z && z <= v.z + v.l);
      return zn?.kind === 'bath' || zn?.kind === 'kitchen';
    };
    const matFor = (x: number, z: number) => (wet(x, z) ? tile : paper);
    const t = (wall: InteriorWall) => cmToM(wall.thickness);
    for (const wall of walls) {
      const segs: Array<{ x: number; z: number; dx: number; dz: number }> = [];
      if (wall.dx !== 0) {
        if (wall.door) {
          segs.push({ x: wall.x, z: wall.z, dx: wall.door.offset, dz: 0 });
          const rest = wall.dx - wall.door.offset - wall.door.width;
          segs.push({
            x: wall.x + wall.door.offset + wall.door.width,
            z: wall.z,
            dx: rest,
            dz: 0,
          });
        } else segs.push({ x: wall.x, z: wall.z, dx: wall.dx, dz: 0 });
      } else if (wall.door) {
        segs.push({ x: wall.x, z: wall.z, dx: 0, dz: wall.door.offset });
        segs.push({
          x: wall.x,
          z: wall.z + wall.door.offset + wall.door.width,
          dx: 0,
          dz: wall.dz - wall.door.offset - wall.door.width,
        });
      } else segs.push({ x: wall.x, z: wall.z, dx: wall.dx, dz: wall.dz });

      for (const s of segs) {
        if (s.dx < 4 && s.dz < 4) continue;
        const mx = s.x + s.dx / 2;
        const mz = s.z + s.dz / 2;
        const inStair = volumes.some(
          (v) =>
            v.kind === 'stairs' && mx >= v.x && mx <= v.x + v.w && mz >= v.z && mz <= v.z + v.l,
        );
        const hh = inStair ? Math.max(heightM, 6.15) : heightM;
        const ww = s.dx ? cmToM(s.dx) : t(wall);
        const dd = s.dz ? cmToM(s.dz) : t(wall);
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, dd), matFor(s.x + 4, s.z + 4));
        mesh.position.set(
          cmToM(s.x) + (s.dx ? ww / 2 : 0),
          hh / 2,
          cmToM(s.z) + (s.dz ? dd / 2 : 0),
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.roomGroup.add(mesh);
      }
    }
  }

  private addWindows(w: number, l: number, h: number): void {
    const glass = new THREE.MeshStandardMaterial({
      color: 0x9eb8c9,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const sill = 0.9;
    const wh = Math.min(1.45, h * 0.5);
    const faces = this.store.state.facades;
    const add = (pw: number, ph: number, x: number, y: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), glass);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      this.roomGroup.add(m);
    };
    if (faces.includes('N')) {
      add(w * 0.28, wh, w * 0.28, sill + wh / 2, 0.02, 0);
      add(w * 0.28, wh, w * 0.72, sill + wh / 2, 0.02, 0);
    }
    if (faces.includes('S')) {
      add(w * 0.28, wh, w * 0.28, sill + wh / 2, l - 0.02, Math.PI);
      add(w * 0.28, wh, w * 0.72, sill + wh / 2, l - 0.02, Math.PI);
    }
    if (faces.includes('W')) {
      add(l * 0.28, wh, 0.02, sill + wh / 2, l * 0.3, Math.PI / 2);
      add(l * 0.22, wh, 0.02, sill + wh / 2, l * 0.68, Math.PI / 2);
    }
    if (faces.includes('E')) {
      add(l * 0.28, wh, w - 0.02, sill + wh / 2, l * 0.3, -Math.PI / 2);
      add(l * 0.22, wh, w - 0.02, sill + wh / 2, l * 0.68, -Math.PI / 2);
    }
  }

  private buildDoors(doors: DoorDef[], heightM: number): void {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4e3a, roughness: 0.55 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.28, metalness: 0.78 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xc5c8cc, roughness: 0.22, metalness: 0.85 });
    const handle = new THREE.MeshStandardMaterial({ color: 0xc9c4b0, metalness: 0.7, roughness: 0.3 });
    this.doorMeshes.clear();
    for (const d of doors) {
      if (d.kind === 'stair') continue;
      const g = new THREE.Group();
      const leafW = cmToM(d.width) * 0.96;
      const leafH = Math.min(2.12, heightM * 0.88);
      if (d.kind === 'elevator') {
        const hw = leafW / 2;
        const left = new THREE.Mesh(new THREE.BoxGeometry(hw, leafH, 0.06), steel);
        left.position.set(hw / 2, leafH / 2, 0);
        const right = new THREE.Mesh(new THREE.BoxGeometry(hw, leafH, 0.06), steel);
        right.position.set(hw + hw / 2, leafH / 2, 0);
        g.add(left, right);
        g.userData.slide = true;
        g.userData.half = hw;
      } else {
        const mat = d.kind === 'unit' || d.kind === 'entry' ? metal : wood;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, d.kind === 'unit' ? 0.06 : 0.05), mat);
        leaf.position.set(leafW / 2, leafH / 2, 0);
        leaf.castShadow = true;
        g.add(leaf);
        const kn = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), handle);
        kn.position.set(leafW - 0.12, leafH * 0.5, 0.04);
        g.add(kn);
      }
      g.position.set(cmToM(d.x) - (d.axis === 'x' ? leafW / 2 : 0), 0, cmToM(d.z));
      if (d.axis === 'z') {
        g.position.set(cmToM(d.x), 0, cmToM(d.z) - leafW / 2);
        g.rotation.y = Math.PI / 2;
      }
      g.userData.hinge = d.hinge;
      g.userData.axis = d.axis;
      this.roomGroup.add(g);
      this.doorMeshes.set(d.id, g);
    }
    this.syncDoorSwing();
  }

  private syncDoorSwing(): void {
    for (const d of this.store.state.doors) {
      const g = this.doorMeshes.get(d.id);
      if (!g) continue;
      if (g.userData.slide) {
        const hw = g.userData.half as number;
        const slide = d.open ? hw * 1.08 : 0;
        const left = g.children[0];
        const right = g.children[1];
        if (left) left.position.x = hw / 2 - slide;
        if (right) right.position.x = hw + hw / 2 + slide;
        continue;
      }
      const open = d.open ? (d.hinge * Math.PI) / 1.7 : 0;
      if (g.userData.axis === 'z') g.rotation.y = Math.PI / 2 + open;
      else g.rotation.y = open;
    }
  }

  private checkStairClimb(
    xM: number,
    zM: number,
    st: { x: number; z: number; w: number; l: number },
  ): void {
    if (this.portalCool > 0) return;
    const lx = xM - cmToM(st.x);
    const lz = zM - cmToM(st.z);
    const w = cmToM(st.w);
    const l = cmToM(st.l);
    const y = stairSurfaceY(xM, zM, st);
    const south = lz > l - 0.85;
    const lang = this.store.state.lang;
    const floor = this.store.state.walkFloor;
    if (south && lx > w * 0.55 && y > 2.35) {
      if (floor >= this.store.state.building.floors) return;
      this.prompt = t(lang, 'walk.stairUp', { n: floor === 0 ? 1 : floor + 1 });
      this.portalCool = 1.6;
      this.store.climbStairs(1);
      return;
    }
    if (floor === 0) return;
    if (south && lx < w * 0.45 && y < 0.35) {
      this.prompt = floor === 1 ? t(lang, 'walk.toParking') : t(lang, 'walk.stairDown', { n: floor - 1 });
      this.portalCool = 1.6;
      this.store.climbStairs(-1);
    }
  }

  private interactDoor(): void {
    const { x, z } = { x: this.camera.position.x, z: this.camera.position.z };
    let best: DoorDef | undefined;
    let bestD = 1.2;
    for (const d of this.store.state.doors) {
      if (d.kind === 'elevator' || d.kind === 'stair') continue;
      if (!nearDoor(x, z, d, 1.25)) continue;
      const dist = Math.hypot(x - cmToM(d.x), z - cmToM(d.z));
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    if (best) this.store.toggleDoor(best.id);
  }

  private checkPortal(dt: number): void {
    this.portalCool = Math.max(0, this.portalCool - dt);
    if (this.portalCool > 0 || !this.store.state.walkMode) return;
    const x = this.camera.position.x;
    const z = this.camera.position.z;
    this.prompt = '';
    const lang = this.store.state.lang;
    for (const d of this.store.state.doors) {
      if (!nearDoor(x, z, d, 1.35)) continue;
      const name = d.label ? d.label[lang] : lang === 'uz' ? 'Eshik' : 'Дверь';
      if (d.portal) {
        const dest = d.portal.floor ?? this.store.state.walkFloor;
        if (d.portal.space === 'parking' || dest === 0) this.prompt = t(lang, 'walk.toParking');
        else if (d.portal.space === 'elevator') this.prompt = t(lang, 'walk.toElevator');
        else if (dest > this.store.state.walkFloor) this.prompt = t(lang, 'walk.stairUp', { n: dest });
        else this.prompt = t(lang, 'walk.stairDown', { n: dest });
        if (d.open && nearDoor(x, z, d, 0.95)) {
          this.portalCool = 1.4;
          this.store.enterPortal(d);
          this.placeAtSpawn();
          return;
        }
      } else {
        this.prompt = `${name} · E`;
      }
    }
  }

  private ensureFurniture(p: Placement): FurnMesh {
    let entry = this.furnMap.get(p.id);
    if (entry) return entry;

    const item = this.store.getCatalogItem(p.catalogId);
    const color = item?.color ?? '#8B6914';
    const built = createFurnitureMesh(p.catalogId, color);
    this.scene.add(built.group);
    entry = {
      group: built.group,
      bodyMats: built.bodyMats,
      baseColors: built.bodyMats.map((m) => m.color.clone()),
    };
    this.furnMap.set(p.id, entry);
    return entry;
  }

  private syncFurniture(): void {
    const { placements, violations, selectedId } = this.store.state;
    const live = new Set(placements.map((p) => p.id));

    for (const id of [...this.furnMap.keys()]) {
      if (!live.has(id)) {
        const entry = this.furnMap.get(id)!;
        this.scene.remove(entry.group);
        disposeFurnitureGroup(entry.group);
        this.furnMap.delete(id);
      }
    }

    for (const p of placements) {
      const entry = this.ensureFurniture(p);
      const w = cmToM(p.size.width);
      const h = cmToM(p.size.height);
      const l = cmToM(p.size.length);
      const yaw = (p.rotation * Math.PI) / 180;

      // Position: plan origin corner → center of footprint on floor
      const footW = p.rotation === 90 || p.rotation === 270 ? l : w;
      const footL = p.rotation === 90 || p.rotation === 270 ? w : l;
      entry.group.position.set(
        cmToM(p.x) + footW / 2,
        0,
        cmToM(p.z) + footL / 2,
      );
      entry.group.rotation.y = -yaw;
      entry.group.scale.set(w, h, l);

      const bad = Boolean(violations[p.id]);
      for (let i = 0; i < entry.bodyMats.length; i++) {
        const mat = entry.bodyMats[i]!;
        if (bad) {
          mat.color.set('#B4281E');
          mat.emissive.set('#401010');
          mat.emissiveIntensity = 0.35;
        } else {
          mat.color.copy(entry.baseColors[i]!);
          mat.emissive.set('#000000');
          mat.emissiveIntensity = 0;
        }
        mat.opacity = selectedId === p.id ? 1 : 0.95;
      }
    }
  }

  private roomKey = '';

  sync(): void {
    const { room } = this.store.state;
    const key = `${this.store.state.walkSpace}:${this.store.state.walkFloor}:${room.width}x${room.length}`;
    if (key !== this.roomKey) {
      const walking = this.store.state.walkMode;
      this.roomKey = key;
      this.rebuildRoom();
      const resume = this.store.state.walkResume;
      if (walking && resume) {
        this.camera.position.set(cmToM(resume.x), cmToM(this.store.state.userHeightCm), cmToM(resume.z));
        this.store.state.walkResume = null;
      } else if (walking) this.placeAtSpawn();
      else this.frameRoom();
    }
    this.syncFurniture();
    this.syncDoorSwing();
    this.applyUserHeight();
  }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (this.store.state.walkMode && (this.fps.isLocked || this.cabinHold)) {
      const speed = 2.2 * dt;
      if (this.keys.has('KeyW')) this.fps.moveForward(speed);
      if (this.keys.has('KeyS')) this.fps.moveForward(-speed);
      if (this.keys.has('KeyA')) this.fps.moveRight(-speed);
      if (this.keys.has('KeyD')) this.fps.moveRight(speed);

      const { room, userHeightCm, interiorWalls, doors, placements, volumes } = this.store.state;
      const openS = doors.some((d) => d.open && d.axis === 'x' && d.z > room.length - 20);
      const openN = doors.some((d) => d.open && d.axis === 'x' && d.z < 20);
      const openW = doors.some((d) => d.open && d.axis === 'z' && d.x < 20);
      const openE = doors.some((d) => d.open && d.axis === 'z' && d.x > room.width - 20);
      const resolved = resolveWalk(
        this.camera.position.x,
        this.camera.position.z,
        interiorWalls,
        room.width,
        room.length,
        doors,
        placements,
        openS,
        openN,
        openW,
        openE,
        volumes,
      );
      this.camera.position.x = resolved.x;
      this.camera.position.z = resolved.z;
      const stairs = volumes.find((v) => v.kind === 'stairs');
      const onStairs =
        stairs &&
        resolved.x >= cmToM(stairs.x) &&
        resolved.x <= cmToM(stairs.x + stairs.w) &&
        resolved.z >= cmToM(stairs.z) &&
        resolved.z <= cmToM(stairs.z + stairs.l);
      const eye = cmToM(userHeightCm);
      this.camera.position.y = onStairs && stairs ? eye + stairSurfaceY(resolved.x, resolved.z, stairs) : eye;
      if (onStairs && stairs) this.checkStairClimb(resolved.x, resolved.z, stairs);
      const here = volumes.find(
        (v) =>
          v.kind === 'apt' &&
          v.unitId &&
          resolved.x >= cmToM(v.x) &&
          resolved.x <= cmToM(v.x + v.w) &&
          resolved.z >= cmToM(v.z) &&
          resolved.z <= cmToM(v.z + v.l),
      );
      this.store.noteWalkUnit(here?.unitId);
      this.checkPortal(dt);
      const lang = this.store.state.lang;
      const inEl = this.store.inElevator(resolved.x, resolved.z);
      if (inEl && !this.cabinHold) {
        this.cabinHold = true;
        if (this.fps.isLocked) this.fps.unlock();
      } else if (!inEl && this.cabinHold) {
        this.cabinHold = false;
        if (this.store.state.walkMode && !this.fps.isLocked) this.fps.lock();
      }
      const loc = this.store.walkLocation(resolved.x, resolved.z);
      const door = this.walkPrompt();
      let hint = t(lang, inEl ? 'walk.elevator' : 'walk.hint');
      if (door) hint = door;
      this.onHud?.({
        hint,
        locTitle: loc.title,
        locDetail: loc.detail,
        xM: resolved.x,
        zM: resolved.z,
        yaw: this.camera.rotation.y,
        inElevator: inEl,
      });
    } else {
      this.orbit.update();
    }

    this.renderer.render(this.scene, this.camera);
  };
}
