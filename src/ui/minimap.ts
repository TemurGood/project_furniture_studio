import type { Store } from '../store';
import { cmToM } from '../units';
import type { Volume } from '../building/floorWorld';

export class MiniMap {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private store: Store;

  constructor(canvas: HTMLCanvasElement, store: Store) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('minimap 2d');
    this.ctx = ctx;
    this.store = store;
  }

  resize(): void {
    const css = 168;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(css * dpr);
    this.canvas.height = Math.floor(css * dpr);
    this.canvas.style.width = `${css}px`;
    this.canvas.style.height = `${css}px`;
  }

  draw(xM: number, zM: number, yaw: number): void {
    const { room, volumes } = this.store.state;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(28, 20, 16, 0.78)';
    ctx.fillRect(0, 0, w, h);

    const worldW = Math.max(room.width, 1);
    const worldL = Math.max(room.length, 1);
    const pad = 10 * (w / 168);
    const scale = Math.min((w - pad * 2) / worldW, (h - pad * 2) / worldL);
    const ox = (w - worldW * scale) / 2;
    const oy = (h - worldL * scale) / 2;

    const fillVol = (v: Volume, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(ox + v.x * scale, oy + v.z * scale, v.w * scale, v.l * scale);
    };

    if (!volumes.length) {
      ctx.fillStyle = '#5a5348';
      ctx.fillRect(ox, oy, worldW * scale, worldL * scale);
    } else {
      for (const v of volumes) {
        if (v.kind === 'apt') fillVol(v, v.unitId === this.store.state.selectedUnitId ? '#8d6a4a' : '#6b5746');
        else if (v.kind === 'corridor') fillVol(v, '#4d4a44');
        else if (v.kind === 'elevator') fillVol(v, '#3d6b4f');
        else if (v.kind === 'stairs') fillVol(v, '#7a5a38');
        else if (v.kind === 'parking') fillVol(v, '#3e3b36');
        else fillVol(v, '#4a4844');
      }
      ctx.font = `${Math.max(9, 10 * (w / 168))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const v of volumes) {
        if (v.kind !== 'elevator' && v.kind !== 'stairs') continue;
        ctx.fillStyle = '#f3eadc';
        const label = v.kind === 'elevator' ? 'L' : 'S';
        ctx.fillText(label, ox + (v.x + v.w / 2) * scale, oy + (v.z + v.l / 2) * scale);
      }
    }

    const px = ox + (xM / cmToM(1)) * scale;
    const pz = oy + (zM / cmToM(1)) * scale;
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-yaw);
    ctx.fillStyle = '#f3eadc';
    ctx.beginPath();
    ctx.moveTo(0, -7 * (w / 168));
    ctx.lineTo(5 * (w / 168), 6 * (w / 168));
    ctx.lineTo(-5 * (w / 168), 6 * (w / 168));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
