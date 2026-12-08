import type { Store } from '../store';
import { snapCm } from '../units';

interface DragState {
  id: string;
  offsetX: number;
  offsetZ: number;
}

export class CanvasPlan {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private store: Store;
  private drag: DragState | null = null;
  private ro: ResizeObserver;
  private unsub: () => void;

  constructor(canvas: HTMLCanvasElement, store: Store) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.store = store;

    this.ro = new ResizeObserver(() => this.draw());
    this.ro.observe(canvas.parentElement ?? canvas);

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('lostpointercapture', this.onUp);

    this.unsub = store.subscribe(() => this.draw());
    this.draw();
  }

  destroy(): void {
    this.ro.disconnect();
    this.unsub();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
  }

  private metrics() {
    const parent = this.canvas.parentElement ?? this.canvas;
    const cssW = parent.clientWidth || 400;
    const cssH = parent.clientHeight || 300;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.canvas.width !== Math.floor(cssW * dpr) || this.canvas.height !== Math.floor(cssH * dpr)) {
      this.canvas.width = Math.floor(cssW * dpr);
      this.canvas.height = Math.floor(cssH * dpr);
      this.canvas.style.width = `${cssW}px`;
      this.canvas.style.height = `${cssH}px`;
    }
    const pad = 24;
    const { room } = this.store.state;
    const scale = Math.min((cssW - pad * 2) / room.width, (cssH - pad * 2) / room.length);
    const offsetX = (cssW - room.width * scale) / 2;
    const offsetY = (cssH - room.length * scale) / 2;
    return { cssW, cssH, dpr, scale, offsetX, offsetY, pad };
  }

  private toPlan(clientX: number, clientY: number): { x: number; z: number } {
    const rect = this.canvas.getBoundingClientRect();
    const { scale, offsetX, offsetY } = this.metrics();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    return {
      x: (lx - offsetX) / scale,
      z: (ly - offsetY) / scale,
    };
  }

  private hitTest(px: number, pz: number): string | null {
    const { placements } = this.store.state;
    for (let i = placements.length - 1; i >= 0; i--) {
      const p = placements[i];
      const { w, l } = this.store.footprintOf(p);
      if (px >= p.x && px <= p.x + w && pz >= p.z && pz <= p.z + l) return p.id;
    }
    return null;
  }

  private onDown = (e: PointerEvent): void => {
    if (this.store.state.walkMode) return;
    const plan = this.toPlan(e.clientX, e.clientY);
    const id = this.hitTest(plan.x, plan.z);
    if (!id) {
      this.store.select(null);
      return;
    }
    const p = this.store.state.placements.find((x) => x.id === id)!;
    this.store.select(id);
    this.drag = { id, offsetX: plan.x - p.x, offsetZ: plan.z - p.z };
    this.canvas.setPointerCapture(e.pointerId);
  };

  private onMove = (e: PointerEvent): void => {
    if (!this.drag) return;
    const plan = this.toPlan(e.clientX, e.clientY);
    const x = snapCm(plan.x - this.drag.offsetX);
    const z = snapCm(plan.z - this.drag.offsetZ);
    this.store.updatePlacement(this.drag.id, { x, z });
  };

  private onUp = (): void => {
    this.drag = null;
  };

  draw(): void {
    const { cssW, cssH, dpr, scale, offsetX, offsetY } = this.metrics();
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const { room, placements, selectedId, violations, lang, zones, interiorWalls, doors } = this.store.state;

    const zoneFill: Record<string, string> = {
      living: 'rgba(196, 165, 116, 0.28)',
      bedroom: 'rgba(139, 105, 20, 0.16)',
      kitchen: 'rgba(166, 93, 63, 0.14)',
      bath: 'rgba(80, 110, 130, 0.14)',
      hall: 'rgba(232, 213, 181, 0.4)',
      closet: 'rgba(92, 64, 51, 0.12)',
    };

    ctx.fillStyle = 'rgba(232, 213, 181, 0.22)';
    ctx.fillRect(offsetX, offsetY, room.width * scale, room.length * scale);

    for (const z of zones) {
      ctx.fillStyle = zoneFill[z.kind] ?? 'rgba(232, 213, 181, 0.2)';
      ctx.fillRect(offsetX + z.x * scale, offsetY + z.z * scale, z.w * scale, z.l * scale);
    }

    // Grid 50 cm
    ctx.strokeStyle = 'rgba(28, 20, 16, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= room.width; x += 50) {
      ctx.beginPath();
      ctx.moveTo(offsetX + x * scale, offsetY);
      ctx.lineTo(offsetX + x * scale, offsetY + room.length * scale);
      ctx.stroke();
    }
    for (let z = 0; z <= room.length; z += 50) {
      ctx.beginPath();
      ctx.moveTo(offsetX, offsetY + z * scale);
      ctx.lineTo(offsetX + room.width * scale, offsetY + z * scale);
      ctx.stroke();
    }

    // Interior walls
    ctx.strokeStyle = '#3d3228';
    ctx.lineWidth = Math.max(3, 12 * scale);
    ctx.lineCap = 'butt';
    for (const wall of interiorWalls) {
      const ax = offsetX + wall.x * scale;
      const az = offsetY + wall.z * scale;
      if (wall.dx !== 0) {
        if (wall.door) {
          const d0 = offsetX + (wall.x + wall.door.offset) * scale;
          const d1 = offsetX + (wall.x + wall.door.offset + wall.door.width) * scale;
          ctx.beginPath();
          ctx.moveTo(ax, az);
          ctx.lineTo(d0, az);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(d1, az);
          ctx.lineTo(ax + wall.dx * scale, az);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(ax, az);
          ctx.lineTo(ax + wall.dx * scale, az);
          ctx.stroke();
        }
      } else if (wall.door) {
        const d0 = offsetY + (wall.z + wall.door.offset) * scale;
        const d1 = offsetY + (wall.z + wall.door.offset + wall.door.width) * scale;
        ctx.beginPath();
        ctx.moveTo(ax, az);
        ctx.lineTo(ax, d0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax, d1);
        ctx.lineTo(ax, az + wall.dz * scale);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(ax, az);
        ctx.lineTo(ax, az + wall.dz * scale);
        ctx.stroke();
      }
    }

    for (const z of zones) {
      if (z.w * scale < 48 || z.l * scale < 28) continue;
      ctx.fillStyle = 'rgba(28, 20, 16, 0.45)';
      ctx.font = '11px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.textBaseline = 'top';
      ctx.fillText(
        z.name[lang],
        offsetX + (z.x + z.w / 2) * scale,
        offsetY + z.z * scale + 6,
      );
    }

    // Doors
    for (const d of doors) {
      const hx = offsetX + d.x * scale;
      const hz = offsetY + d.z * scale;
      ctx.strokeStyle = d.open ? '#3d6b4f' : '#5c4033';
      ctx.lineWidth = 3;
      const swing = (d.width * scale) * (d.open ? 0.85 : 1);
      ctx.beginPath();
      if (d.axis === 'x') {
        ctx.moveTo(hx - (d.width * scale) / 2, hz);
        if (d.open) {
          ctx.lineTo(hx - (d.width * scale) / 2, hz + d.hinge * swing);
        } else {
          ctx.lineTo(hx + (d.width * scale) / 2, hz);
        }
      } else {
        ctx.moveTo(hx, hz - (d.width * scale) / 2);
        if (d.open) ctx.lineTo(hx + d.hinge * swing, hz - (d.width * scale) / 2);
        else ctx.lineTo(hx, hz + (d.width * scale) / 2);
      }
      ctx.stroke();
      if (d.kind === 'unit' && d.label) {
        const name = d.label[lang];
        if (name) {
          ctx.fillStyle = 'rgba(28, 20, 16, 0.7)';
          ctx.font = '10px "Segoe UI", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const ox = d.axis === 'x' ? 0 : 10;
          const oz = d.axis === 'x' ? (d.z < 40 ? 10 : -10) : 0;
          ctx.fillText(name, hx + ox, hz + oz);
        }
      }
    }

    // Room outline
    ctx.strokeStyle = '#1C1410';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(offsetX, offsetY, room.width * scale, room.length * scale);

    // Dimension labels
    ctx.fillStyle = 'rgba(28, 20, 16, 0.55)';
    ctx.font = '12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${room.width} ${lang === 'uz' ? 'sm' : 'см'}`, offsetX + (room.width * scale) / 2, offsetY - 8);
    ctx.save();
    ctx.translate(offsetX - 10, offsetY + (room.length * scale) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${room.length} ${lang === 'uz' ? 'sm' : 'см'}`, 0, 0);
    ctx.restore();

    for (const p of placements) {
      const { w, l } = this.store.footprintOf(p);
      const item = this.store.getCatalogItem(p.catalogId);
      const x = offsetX + p.x * scale;
      const y = offsetY + p.z * scale;
      const ww = w * scale;
      const ll = l * scale;
      const bad = Boolean(violations[p.id]);
      const selected = p.id === selectedId;

      ctx.fillStyle = bad
        ? 'rgba(180, 40, 30, 0.55)'
        : (item?.color ?? '#8B6914') + 'cc';
      ctx.strokeStyle = bad ? '#B4281E' : selected ? '#1C1410' : 'rgba(28,20,16,0.45)';
      ctx.lineWidth = selected ? 2.5 : 1.5;

      // Ghost snap outline while dragging
      if (this.drag?.id === p.id) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(28,20,16,0.35)';
        ctx.strokeRect(x - 2, y - 2, ww + 4, ll + 4);
        ctx.restore();
      }

      ctx.beginPath();
      ctx.roundRect(x, y, ww, ll, 3);
      ctx.fill();
      ctx.stroke();

      // Rotation tick (front edge)
      const midX = x + ww / 2;
      const midY = y + ll / 2;
      ctx.fillStyle = bad ? '#fff' : 'rgba(255,248,240,0.9)';
      ctx.beginPath();
      if (p.rotation === 0) {
        ctx.moveTo(midX, y + 4);
        ctx.lineTo(midX - 5, y + 12);
        ctx.lineTo(midX + 5, y + 12);
      } else if (p.rotation === 90) {
        ctx.moveTo(x + ww - 4, midY);
        ctx.lineTo(x + ww - 12, midY - 5);
        ctx.lineTo(x + ww - 12, midY + 5);
      } else if (p.rotation === 180) {
        ctx.moveTo(midX, y + ll - 4);
        ctx.lineTo(midX - 5, y + ll - 12);
        ctx.lineTo(midX + 5, y + ll - 12);
      } else {
        ctx.moveTo(x + 4, midY);
        ctx.lineTo(x + 12, midY - 5);
        ctx.lineTo(x + 12, midY + 5);
      }
      ctx.fill();

      const label = this.store.nameOf(p.catalogId);
      ctx.fillStyle = bad ? '#fff' : 'rgba(255,248,240,0.95)';
      ctx.font = `${Math.max(10, Math.min(13, ww / 8))}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const maxChars = Math.max(3, Math.floor(ww / 7));
      const text = label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
      if (ww > 28 && ll > 18) ctx.fillText(text, midX, midY);
    }
  }
}
