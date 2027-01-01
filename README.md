# StreamVault

Discover movies and TV shows, manage a personal watchlist, stream with fallback servers, and handle offline playback across web, desktop (Tauri v2), and future Android builds.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Zustand, TanStack Query, Framer Motion
- **Desktop / Mobile Shell:** Tauri v2 (`src-tauri/`) with Rust, SQLite (`rusqlite`), and `tiny_http` proxy
- **Catalog API:** TMDB (requires your own read access token)

## Getting Started (Web)

1. Install dependencies:
   ```bash
   bun install
   ```
2. Copy `.env.example` to `.env.local` and set your TMDB v4 Read Access Token:
   ```env
   VITE_TMDB_READ_TOKEN=your_token_here
   VITE_TMDB_IMAGE_BASE=https://image.tmdb.org/t/p
   ```
3. Start the dev server:
   ```bash
   bun run dev
   ```
   On Windows, if `localhost` binds to IPv6 only, run `bun run dev -- --host 127.0.0.1`.
4. Open `http://localhost:8082`.

## Scripts

- `bun run dev` — Start Vite dev server on port `8082`
- `bun run build` — Production frontend build (`dist/`)
- `bun run test` — Run Vitest tests
- `bun run tauri:dev` — Run Tauri v2 desktop app
- `bun run tauri:build` — Build Tauri desktop bundle

## Android APK Roadmap

Tauri v2 supports Android APKs from this same repository. Before running `bunx tauri android init`:

1. Install Android SDK (`ANDROID_HOME`) and NDK (`NDK_HOME`).
2. Add the Rust Android target:
   ```bash
   rustup target add aarch64-linux-android
   ```
3. Migrate the desktop `rqbit` sidecar executable to the in-process `librqbit` crate so Android can run torrents without spawning external binaries.
4. Wire native `ACTION_VIEW` intents for external video playback (VLC / MX Player).
