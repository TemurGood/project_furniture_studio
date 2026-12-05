import * as THREE from 'three';

function canvasTex(draw: (ctx: CanvasRenderingContext2D, n: number) => void, n = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = n;
  c.height = n;
  const ctx = c.getContext('2d')!;
  draw(ctx, n);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function tileTexture(grout = '#d8d4cc', a = '#e8e4dc', b = '#d2cec4'): THREE.CanvasTexture {
  return canvasTex((ctx, n) => {
    ctx.fillStyle = grout;
    ctx.fillRect(0, 0, n, n);
    const cells = 4;
    const g = 3;
    const s = (n - g * (cells + 1)) / cells;
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? a : b;
        ctx.fillRect(g + x * (s + g), g + y * (s + g), s, s);
      }
    }
  });
}

export function kitchenTileTexture(): THREE.CanvasTexture {
  return tileTexture('#cfc8bc', '#f2ebe0', '#e4d9c8');
}

export function bathTileTexture(): THREE.CanvasTexture {
  return tileTexture('#b9c4c8', '#e8eef0', '#d5e0e4');
}

export function wallpaperTexture(base = '#e6dcc8', stripe = '#d9cdb4'): THREE.CanvasTexture {
  return canvasTex((ctx, n) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = stripe;
    for (let x = 0; x < n; x += 18) {
      ctx.fillRect(x, 0, 7, n);
    }
    ctx.fillStyle = 'rgba(80,50,30,0.04)';
    for (let i = 0; i < 40; i++) {
      ctx.fillRect((i * 37) % n, (i * 53) % n, 12, 8);
    }
  });
}

export function parquetTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, n) => {
    const rows = 8;
    const h = n / rows;
    for (let r = 0; r < rows; r++) {
      const cols = r % 2 === 0 ? 4 : 5;
      const w = n / cols;
      for (let c = 0; c < cols; c++) {
        const shade = 150 + ((r * 3 + c * 7) % 40);
        ctx.fillStyle = `rgb(${shade + 30},${shade},${shade - 40})`;
        ctx.fillRect(c * w, r * h, w - 1, h - 1);
      }
    }
  });
}

export function concreteTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, n) => {
    ctx.fillStyle = '#6d6a64';
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.02 + (i % 5) * 0.01})`;
      ctx.fillRect((i * 47) % n, (i * 29) % n, 20, 14);
    }
  });
}

export function asphaltTexture(): THREE.CanvasTexture {
  return canvasTex((ctx, n) => {
    ctx.fillStyle = '#3a3a38';
    ctx.fillRect(0, 0, n, n);
    ctx.strokeStyle = '#c4b56a';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.moveTo(n * 0.5, 0);
    ctx.lineTo(n * 0.5, n);
    ctx.stroke();
  });
}

export function matFromTex(
  tex: THREE.Texture,
  repeatX: number,
  repeatY: number,
  extra: Partial<THREE.MeshStandardMaterialParameters> = {},
): THREE.MeshStandardMaterial {
  const map = tex.clone();
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0.02, ...extra });
}
