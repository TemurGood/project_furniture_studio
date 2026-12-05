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

Each catalog item has a **procedural low-poly** mesh (sofa with arms/back, bed with headboard, table with legs, etc.) built in Three.js — no CDN. Optional bundled `.glb` under `public/models/` via catalog `model` can replace these later.

## Deploy (Vercel)

Verified: `npm run build` + `vercel.json` + `api/orders` work as a Vite SPA on Vercel.

**Dashboard (shortest path after a GitHub mirror exists):**

1. Push `main` to GitHub (Vercel prefers GitHub; Origin alone is fine for source control).
2. [vercel.com/new](https://vercel.com/new) → Import the GitHub repo.
3. Framework: **Vite** · Build: `npm run build` · Output: `dist`.
4. Deploy. SPA rewrites and `/api/orders` come from `vercel.json` / `api/orders.ts` — no env secrets for stage 1.

**Origin → GitHub mirror (one-time):**

```bash
# Target: https://github.com/TemurGood/project_furniture_studio
git remote add github https://github.com/TemurGood/project_furniture_studio.git
git push -u github main
# optional: also push deploy-prep branch
# git push -u github cursor/vercel-deploy-prep-86f8
```

**CLI (optional):** `npx vercel login` then `npx vercel --prod`. Without login: `npx vercel deploy --temporary --yes` produces a claimable preview URL.

**Redeploy:** push to the connected Git branch, or Project → Deployments → Redeploy, or `npx vercel --prod`.

**Orders on Vercel:** serverless FS is ephemeral. Stage 1 relies on the client **«Скачать заявку JSON»** download for durable capture; durable cloud storage is a later stage.

## Keyboard

- `R` — rotate selected 90°
- `Delete` / `Backspace` — remove selected
- `Esc` — exit walk / pointer lock
- Walk: `WASD` + mouse look
