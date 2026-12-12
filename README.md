# Timberdell — Lands of Shiloh

An Albion-styled Old Testament multiplayer 3D RPG built with **TanStack Start**, **Three.js** (CC0 studio-rigged `.glb` models + skeletal `AnimationMixer`), **Cloudflare Workers + Durable Objects (SQLite & WebSocket Hibernation)**, and the **YouVersion Platform SDK**.

## Architecture (Cloudflare Workers Native)

- **Frontend & SSR:** [TanStack Start](https://tanstack.com/start) + Vite 8 + `@cloudflare/vite-plugin` + Tailwind CSS v4
- **YouVersion Platform API Routes:** TanStack Start server routes under `src/routes/api/youversion/` (Live YouVersion SDK with automatic Curated OT Demo fallback)
- **Authoritative Multiplayer Realms:** `WorldRealm` Cloudflare Durable Object (`src/durable-objects/WorldRealm.ts`) using WebSocket Hibernation (`/ws?world=shiloh-1`), active-only 10 Hz ticks (sleeps at $0 when empty), and synchronous Durable Object SQLite player saves
- **3D Assets:** 20 CC0 rigged `.glb` models (`public/models/`) and 15 hand-painted textures/portraits (`public/art/`) served via Workers Static Assets

## Local Development

```bash
npm install
npm run cf-typegen
npm run dev
```

Open `http://localhost:3000` (runs inside local Cloudflare `workerd` with live Durable Objects + SQLite persistence).

## Live YouVersion API Setup (Optional)

Copy `.dev.vars.example` to `.dev.vars` and add your YouVersion App Key from `https://platform.youversion.com` — or paste it in-game via **Sanctuary Scroll Reader → Connect YouVersion Key**.

## Deploy to Cloudflare Workers

```bash
npm run deploy
# Set production YouVersion secrets (optional):
npx wrangler secret put YVP_APP_KEY --name timberdell
npx wrangler secret put VITE_YVP_APP_KEY --name timberdell
```
