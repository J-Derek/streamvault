# StreamVault

StreamVault is a lightweight, personal legal media player and library built with **Tauri v2 (Rust)**, **React**, **TypeScript**, **Vite**, **Tailwind CSS**, and **Zustand**.

It helps you organize and play video files you own, browse free public-domain classic films from Internet Archive, discover new movies and TV shows via TMDB, and track where titles stream legally in your region.

## Features

- **Local multi-folder library & offline playback**
  - Scans your default `Downloads/StreamVault` folder plus any extra folders you add in **Settings** or **Library**.
  - Built-in HTML5 player with auto-resume (`localStorage`), `.srt`/`.vtt` sidecar subtitle discovery, playback speed control, picture-in-picture, and keyboard shortcuts (`Space`/`K`, `M`, `F`, `P`, `←`/`→`).
  - Optional external player fallback (System Default, VLC, MPV, or a custom executable).
- **Free public-domain Classics (`/archive`)**
  - Browse and search public-domain films legally hosted on **Internet Archive**.
  - Streams browser-playable MP4/WebM files and VTT subtitles directly inside StreamVault.
  - Classic movies (1980 and earlier) on TMDB detail pages automatically check for a matching Internet Archive stream.
- **Discovery & regional legal watch providers**
  - Search, browse, and discover movies and TV shows via TMDB.
  - **Where to Watch Legally** lists official streaming, rental, and purchase providers for your selected region (defaults to **Kenya (`KE`)**, with automatic `US` fallback when local listings are unavailable).
- **Pickd watchlist JSON import / export**
  - Import watchlists from Pickd (or any JSON export containing an array or `watchlist` / `items` / `movies` / `titles` list).
  - Normalizes camelCase and snake_case fields (`tmdbId`/`tmdb_id`/`id`, `mediaType`/`media_type`, `status`/`watch_status`), deduplicates entries, and enriches missing titles/posters from TMDB when configured.
  - Export your watchlist as `streamvault-watchlist.json` anytime, with **"In Library"** badges and legal provider logos on each card.

## Prerequisites

- **Bun** (recommended) or Node.js 20+
- **Rust** toolchain and Tauri v2 system prerequisites (needed only for the desktop app)
- A **TMDB Read Access Token** (free API key from themoviedb.org) for metadata, discovery, and watch providers

## Setup

1. Install dependencies:
   ```bash
   bun install
   ```
2. Create `.env.local` in the project root:
   ```env
   VITE_TMDB_READ_TOKEN=your_tmdb_read_access_token_here
   ```
   Offline local playback and Internet Archive streaming still work if TMDB is unreachable or the token is unset.

## Commands

| Command | Description |
| --- | --- |
| `bun run dev` | Start the frontend dev server (`http://localhost:8082`) |
| `bun run tauri dev` | Run the Tauri desktop app in development mode |
| `bun run build` | Build the production frontend bundle into `dist/` |
| `bun x tsc -p tsconfig.app.json --noEmit` | Run TypeScript typechecking |
| `bun run test` | Run frontend unit tests (Vitest) |
| `cargo check && cargo test` | (inside `src-tauri/`) Check and test the Rust backend |

## Security Architecture

- **Authenticated local media server**: Serves local videos and subtitles over `127.0.0.1` (ports `8083–8090`, 4 concurrent worker threads) requiring a per-launch random 64-hex token verified in constant time.
- **Canonicalized library containment**: Every file read, subtitle lookup, external player launch, and delete request canonicalizes paths and verifies containment inside your configured library folders. Filesystem/drive roots cannot be added, and orphan DB cleanup never deletes files from disk.
- **Restricted CORS, CSP & navigation**: Only Tauri/localhost origins are accepted by the local media server; `tauri.conf.json` restricts CSP to `self`, TMDB, YouTube embeds, and `archive.org`; a navigation allowlist blocks unexpected redirects.
- **Scoped Tauri FS permissions**: Capability rules in `src-tauri/capabilities/default.json` restrict `fs:allow-*` access to `$APPDATA/**`.
- **No P2P / torrent / third-party embed code**: StreamVault plays only your local files, official trailers, and legal public-domain streams from Internet Archive.

## Testing

- **Frontend (Vitest)**: Covers episode filename matching, settings and download stores (`src/test/library.test.ts`), Internet Archive file selection and title matching (`src/test/internet-archive.test.ts`), and Pickd JSON parsing/export round-trips (`src/test/pickd.test.ts`).
- **Rust (`cargo test`)**: Covers SQLite record CRUD (`db::tests`), HTTP byte-range parsing, media filename parsing, constant-time token comparison, Windows verbatim path cleanup, single- and multi-folder canonicalization containment, and filesystem root rejection.
