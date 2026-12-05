import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Store } from '../store';
import { cmToM } from '../units';
import type { Placement } from '../types';

interface FurnMesh {
  group: THREE.Group;
  boxMat: THREE.MeshStandardMaterial;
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

  constructor(container: HTMLElement, store: Store) {
    this.container = container;
    this.store = store;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2a221c);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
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

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.fps.addEventListener('unlock', () => {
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

  enterWalk(): void {
    const { room, userHeightCm } = this.store.state;
    this.orbit.enabled = false;
    this.camera.position.set(
      cmToM(room.width) / 2,
      cmToM(userHeightCm),
      cmToM(room.length) - 0.4,
    );
    this.camera.lookAt(cmToM(room.width) / 2, cmToM(userHeightCm), 0);
    this.applyUserHeight();
    this.store.setWalkMode(true);
    this.fps.lock();
    const el = this.container;
    if (el.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
    this.onWalkChange?.(true);
  }

  exitWalk(): void {
    if (this.fps.isLocked) this.fps.unlock();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    this.orbit.enabled = true;
    this.store.setWalkMode(false);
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
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private rebuildRoom(): void {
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

    const { room } = this.store.state;
    const w = cmToM(room.width);
    const l = cmToM(room.length);
    const h = cmToM(room.height);

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xc4a574,
      roughness: 0.85,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, l), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(w / 2, 0, l / 2);
    floor.receiveShadow = true;
    this.roomGroup.add(floor);

    // Inward-facing only so orbit camera outside the box can see into the room.
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xe8dcc8,
      roughness: 0.9,
      side: THREE.FrontSide,
    });
    const walls: Array<[number, number, number, number, number, number]> = [
      // w, h, x, y, z, rotY — normals point into the room
      [w, h, w / 2, h / 2, 0, 0],
      [w, h, w / 2, h / 2, l, Math.PI],
      [l, h, 0, h / 2, l / 2, Math.PI / 2],
      [l, h, w, h / 2, l / 2, -Math.PI / 2],
    ];
    for (const [ww, hh, x, y, z, ry] of walls) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh), wallMat.clone());
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.receiveShadow = true;
      this.roomGroup.add(mesh);
    }

    // Soft ceiling
    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(w, l),
      new THREE.MeshStandardMaterial({
        color: 0xf5efe6,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(w / 2, h, l / 2);
    this.roomGroup.add(ceil);
  }

  private ensureFurniture(p: Placement): FurnMesh {
    let entry = this.furnMap.get(p.id);
    if (entry) return entry;

    const item = this.store.getCatalogItem(p.catalogId);
    const color = new THREE.Color(item?.color ?? '#8B6914');
    const boxMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.7,
      metalness: 0.05,
    });
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), boxMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.y = 0.5;
    group.add(mesh);

    // Label edge for placeholder
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)),
      new THREE.LineBasicMaterial({ color: 0x1c1410 }),
    );
    edges.position.y = 0.5;
    group.add(edges);

    this.scene.add(group);
    entry = { group, boxMat };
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
        entry.boxMat.dispose();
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
      const item = this.store.getCatalogItem(p.catalogId);
      const base = new THREE.Color(item?.color ?? '#8B6914');
      if (bad) {
        entry.boxMat.color.set('#B4281E');
        entry.boxMat.emissive.set('#401010');
        entry.boxMat.emissiveIntensity = 0.35;
      } else {
        entry.boxMat.color.copy(base);
        entry.boxMat.emissive.set('#000000');
        entry.boxMat.emissiveIntensity = 0;
      }
      entry.boxMat.opacity = selectedId === p.id ? 1 : 0.95;
    }
  }

  private roomKey = '';

  sync(): void {
    const { room } = this.store.state;
    const key = `${room.width}x${room.length}x${room.height}`;
    if (key !== this.roomKey) {
      this.roomKey = key;
      this.rebuildRoom();
      if (!this.store.state.walkMode) this.frameRoom();
    }
    this.syncFurniture();
    this.applyUserHeight();
  }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (this.store.state.walkMode && this.fps.isLocked) {
      const speed = 2.2 * dt;
      if (this.keys.has('KeyW')) this.fps.moveForward(speed);
      if (this.keys.has('KeyS')) this.fps.moveForward(-speed);
      if (this.keys.has('KeyA')) this.fps.moveRight(-speed);
      if (this.keys.has('KeyD')) this.fps.moveRight(speed);

      // Clamp inside room
      const { room, userHeightCm } = this.store.state;
      const margin = 0.2;
      this.camera.position.x = THREE.MathUtils.clamp(
        this.camera.position.x,
        margin,
        cmToM(room.width) - margin,
      );
      this.camera.position.z = THREE.MathUtils.clamp(
        this.camera.position.z,
        margin,
        cmToM(room.length) - margin,
      );
      this.camera.position.y = cmToM(userHeightCm);
    } else {
      this.orbit.update();
    }

    this.renderer.render(this.scene, this.camera);
  };
}
