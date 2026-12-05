# Good_Furniture_Studio

Bilingual (RU/UZ) custom-furniture **room planner**: simultaneous 2D Canvas plan + Three.js 3D view, local catalog, collision-aware placement with «Найти место», FPS walkthrough, and file-based orders — **no database, no CDN**.

## Run locally

```bash
npm i
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`).

## Build

```bash
npm run build
npm run preview
```

## Stack

- Vite + TypeScript SPA
- HTML Canvas 2D plan (1 cm snap, drag, 90° rotate)
- Three.js (npm / bundled — never CDN)
- Catalog: `public/data/catalog.json`
- Orders: `POST /api/orders` (Vite middleware locally; Vercel serverless in `api/orders.ts`) + **Download JSON** fallback
- Units: centimeters throughout; Three scene converts with `cm / 100`

## 3D models

Prefer bundled `.glb` under `public/models/` referenced from catalog `model` paths.  
When a model is missing, furniture renders as a **parametric box** and the UI shows a placeholder note (RU/UZ).

## Deploy notes (do not deploy in stage 1)

Structure is Vercel-ready:

1. Connect this Git repository in the Vercel dashboard.
2. Framework preset: Vite (or Other).
3. Build command: `npm run build`
4. Output directory: `dist`
5. `vercel.json` already sets SPA rewrites; `api/orders.ts` is the serverless route.

**Orders on Vercel:** serverless FS is ephemeral. Stage 1 relies on the client **«Скачать заявку JSON»** download for durable capture; durable cloud storage is a later stage.

**Do not deploy from this stage-1 work** — only keep the structure and these notes.

## Keyboard

- `R` — rotate selected 90°
- `Delete` / `Backspace` — remove selected
- `Esc` — exit walk / pointer lock
- Walk: `WASD` + mouse look
