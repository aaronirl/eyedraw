# Eyedraw

Collaborative paint app: **draw with your gaze**, not your cursor. One shared board; quick blink cycles line width, long blink picks a random colour.

## Features

- **Gaze drawing** — WebGazer.js uses your webcam to track where you look; the brush follows your eyes.
- **Shared canvas** — Strokes are stored in Vercel KV; everyone sees the same board (polling).
- **Quick blink** — Cycle thin → medium → thick line.
- **Long blink** — End stroke and pick a new random colour (blink detection via MediaPipe Face Mesh).
- **Admin reset** — Visit `/admin/YOUR_SECRET` to clear the board (set `ADMIN_SECRET` in env).

## Setup

1. **Clone and install**
   ```bash
   npm install
   ```
   This copies `webgazer.js` and the MediaPipe Face Mesh assets (WASM, loaders, `.binarypb`) from the `webgazer` package into `public/` so they’re served at `/webgazer.js` and `/mediapipe/face_mesh/...`. WebGazer is loaded as a plain script (not bundled) to avoid bundler errors.

2. **Vercel KV (Redis)**  
   Create a KV database in the [Vercel dashboard](https://vercel.com/dashboard) (Storage → KV) and link it to this project. Env vars `KV_REST_API_URL` and `KV_REST_API_TOKEN` will be set automatically.

3. **Environment**
   - Copy `.env.example` to `.env.local`.
   - Set `ADMIN_SECRET` to a secret string (e.g. a long random value). Your admin URL will be `/admin/<ADMIN_SECRET>`.

4. **Run**
   ```bash
   npm run dev
   ```
   Open https://localhost:3000 (HTTPS and camera access required for gaze/blink).

5. **Deploy**
   Deploy to Vercel; ensure the KV store is linked and `ADMIN_SECRET` is set in project env.

## Tech

- **Next.js 14** (App Router) on Vercel
- **WebGazer.js** — gaze prediction from webcam
- **@mediapipe/tasks-vision** — Face Landmarker for blink (EAR-based)
- **@vercel/kv** — shared stroke storage

Runs on Vercel Hobby: serverless API routes + KV; no long-lived WebSockets.
