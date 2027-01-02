# StreamVault — Architecture, Changelog & Test Specification

> **Generated from commit:** `178147caeaf30b81ae040a1a98fb97acb6e17155` (`main`)
> **Latest Android release:** `v0.1.2-android` (`StreamVault-v0.1.2-android.apk`)
> **Code graph:** `graphify-out/` (`1,129` nodes, `2,744` edges, `73` communities — built via `graphify update .`)

This document describes the complete structure, runtime behavior, platform differences, external integrations, recent fixes, and high-risk test areas of **StreamVault** so that another engineer or AI agent can design comprehensive unit, integration, end-to-end, and manual QA test cases.

---

## 1. Changelog — What Changed & Was Fixed

### 1.1 UI / Design System Overhaul (`178147c`)
- **Original aesthetic ("Cinema Obsidian & Warm Amber Gold"):** Replaced generic Netflix `#E50914` / `#0D0D0D` / `#1C1C1E` / `Inter` styling across components and pages with obsidian surfaces (`#08090C` / `#111318` / `#191C24`), warm amber accent (`#F59E0B`), and display/body/mono typography pairing (`Bricolage Grotesque`, `Plus Jakarta Sans`, `JetBrains Mono`).
- **Design system documentation:** Added `DESIGN.md` and rewrote `README.md` (replacing placeholder Lovable copy).
- **Unified branding & assets:** Created `src/components/BrandLogo.tsx` (single source of truth replacing three inconsistent logos). Updated `index.html`, `public/favicon.svg`, `public/app-icon.svg`, `public/favicon.ico`, `public/apple-touch-icon.png`, `public/icon-512.png`, `public/og-image.png`, and `public/site.webmanifest`.
- **Discover tab removed:** Removed `/discover` route from `src/App.tsx` and all navigation/card links pointing to it (note: `src/pages/Discover.tsx` remains on disk unrouted; constants extracted to `src/components/discover/constants.ts`).
- **Blocking splash screen removed:** `src/components/layout/SplashScreen.tsx` now returns `null` so initial renders are non-blocking.
- **Footer added:** Created `src/components/Footer.tsx`.
- **Onboarding rewritten (`src/pages/Onboarding.tsx`):** Removed fabricated/inaccurate copy ("Fast & Muted", "local DRM playback", "mood wheels", raw emoji note, TMDB leakage), added a Skip action, defaulted quality to `1080p`, eliminated blank transition flashes, and aligned Step 3 labels with `/settings`.
- **Home (`src/pages/Index.tsx`, `HeroSection.tsx`, `MovieCard.tsx`):** Wired up `+ My List` hero button (previously dead), improved card fallback/truncation and touch/hover affordances, and added section navigation links.
- **Browse (`src/pages/Browse.tsx`, `FilterPanel.tsx`):** Replaced fake-hacker loader ("Decrypting Catalog..."), tightened filter ergonomics, and fixed header/skeleton/thumbnail visual issues.
- **Watchlist (`src/pages/Watchlist.tsx`):** Fixed stale-state bug in bulk move (`setBulkTarget` followed immediately by `bulkMoveSelected` reading old state) and fixed empty-state CTA routing.
- **Title Detail (`src/pages/TitleDetail.tsx`):** Fixed poster/tab-bar scroll overlap, stripped raw Markdown from TMDB reviews, fixed theatrical movie status badge rendering, removed nested `<button>` inside `<a>`, replaced `"Decrypting Title Details..."` with `"Loading title details..."`, improved contrast scrims over bright backdrops, and toned down secondary `Download` button styling in `UnifiedDownload.tsx`.
- **Search (`SearchOverlay.tsx`, `src/pages/Search.tsx`):** Removed fire emoji heading and guarded against async race conditions.
- **Downloads & Settings (`Downloads.tsx`, `Settings.tsx`):** Improved labels/tooltips on icon-only buttons, stopped `:8083` polling spam in web mode, and updated Settings copy/controls to avoid Windows-only assumptions.

### 1.2 Android & Mobile Real-Device Fixes (`v0.1.0-android` → `v0.1.2-android`)
- **Black screen fix (`v0.1.1-android`):** Tauri navigation plugin (`nav_plugin`) in `src-tauri/src/lib.rs` was blocking `http://tauri.localhost/`. Allowed `tauri.localhost`, `*.localhost`, `tauri`, `asset`, `ipc`, `about`, `data`, `blob`, plus embed domains. Fixed Android `get_streamvault_dir()` to use `app_data_dir()` with safe `create_dir_all`.
- **Windows sidecars stripped on Android:** Added `src-tauri/tauri.android.conf.json` (`externalBin: []`, `resources: []`).
- **Android compile fallbacks:** Added `#[cfg]` fallback returning `Ok(None)` in `browse_custom_player()` on non-desktop targets and `rustls-tls` in `src-tauri/Cargo.toml`.
- **System bar overlap (`MainActivity.kt`, local gitignored):** Replaced `enableEdgeToEdge()` with `setDecorFitsSystemWindows(window, true)` and `#08090C` status/navigation bars with light icons disabled.
- **Navbar mobile cleanup (`Navbar.tsx`):** Hid desktop-only fullscreen toggle below `md:` (`hidden md:flex`).
- **Hero spacing (`Index.tsx`, `HeroSection.tsx`):** Fixed hero slide indicator bars overlapping `Trending This Week` on mobile (`pt-6 md:pt-0 md:-mt-16`).
- **Title Detail & StreamRow contrast:** Strengthened backdrop scrim in `TitleDetail.tsx` and switched `StreamRow.tsx` to translucent obsidian cards without red glow shadow.
- **Player Android logcat spam (`VideoPlayer.tsx`):** Gated Tauri window fullscreen checks behind `isDesktopTauri` (`PLAYER_FULLSCREEN_SPAM_COUNT=0`). Added `accelerometer; gyroscope;` to embed iframe `allow` (`ACCELEROMETER_PERM_ERRORS=0`).
- **Preview YouTube overlap (`Preview.tsx`):** Hid floating header/description/action overlay while `playingId === item.id` and rendered a clean `Close Trailer` bar above the rounded `aspect-video` iframe.
- **Mobile toast position (`src/components/ui/toast.tsx`):** Moved `ToastViewport` to `bottom-20` so toasts do not cover the mobile bottom navigation bar.

### 1.3 Player, Streaming, Security & Platform Layer
- **Platform adapter (`src/lib/platform.ts`):** Added `isTauri`, `isAndroid`, `isDesktopTauri`, `platform`, and `safeInvoke<T>()` to isolate Tauri IPC calls from web/Android runtimes.
- **Embed playback fixes (`src/pages/Player.tsx`):** Fixed VidLink TMDB ID usage, set `FALLBACK_TIMEOUT_MS = 15000`, gated fallback timer on resolved metadata URL, and added `allow` + `referrerPolicy` attributes on iframes.
- **Security hardening (`src-tauri/src/lib.rs`, `tauri.conf.json`):** Replaced `cmd /C` shell invocation with `rundll32` to eliminate command injection, and locked down CSP with explicit `tauri.localhost` / `ipc.localhost` / TMDB / Torrentio / embed origins.
- **Deterministic store hydration (`src/App.tsx`):** Switched startup hydration to `Promise.all([useWatchlist.getState().syncWithDisk(), useDownloadStore.getState().syncWithDisk()])` before checking unfinished downloads.
- **Performance fixes:** Removed redundant double-caching `Map` in `src/lib/tmdb.ts` (relying on TanStack Query cache) and reduced N+1 trailer fetches on `/preview`.
- **Vite & Tauri alignment:** Ignored `**/src-tauri/**` in `vite.config.ts` (`EBUSY` fix) and pinned `@tauri-apps/api@2.11.0` and `@tauri-apps/plugin-fs@2.5.1` to match Rust crate versions.

---

## 2. Tech Stack & Repository Structure

### Stack
- **Frontend:** React 18, TypeScript 5.8, Vite 5.4 (`@vitejs/plugin-react-swc`), React Router 6.30, Tailwind CSS 3.4, Radix UI / shadcn primitives, Lucide icons, Framer Motion 12, Embla Carousel, Recharts.
- **State & Data Fetching:** Zustand 5 (`persist` middleware), TanStack Query 5 (`staleTime: 5m`, `gcTime: 15m`).
- **Desktop / Mobile Shell:** Tauri 2 (`tauri-plugin-fs` 2.5.1, `reqwest` with `rustls-tls`, SQLite via `src-tauri/src/db.rs`).
- **Test Tooling Installed:** Vitest 3.2 (`npm test`), `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`, Playwright 1.57 (`@playwright/test`).
- **Sidecars (Desktop Windows only):** `bin/rqbit`, `bin/ffmpeg`.

### Key Directories & Largest Files (Line Counts)
| Lines | File | Role |
|---:|---|---|
| 2,103 | `src-tauri/src/lib.rs` | Tauri commands, P2P engine lifecycle, local HTTP proxy, navigation policy, file/external player handlers |
| 1,503 | `src/pages/Discover.tsx` | Unrouted legacy page still present on disk |
| 1,020 | `src/pages/Downloads.tsx` | Download queue, library, engine status UI |
| 1,004 | `src/components/player/VideoPlayer.tsx` | Local/P2P HTML5 video player, controls, subtitles, fullscreen, external player handoff |
| 849 | `src/lib/downloads/manager.ts` | Download orchestration, proxy URL resolution, task state transitions |
| 602 | `src/pages/TitleDetail.tsx` | Title metadata, cast/crew, similar, reviews, seasons/episodes, stream selection |
| 526 | `src/pages/Player.tsx` | Embed provider router, 15s fallback, Torrentio/P2P handoff, offline playback URL resolution |
| 506 | `src/pages/Preview.tsx` | Vertical trailer feed with inline YouTube playback |
| 376 | `src/pages/Browse.tsx` | Filtered catalog browsing |
| 362 | `src/store/downloads.ts` | Persisted download tasks, offline library, episode library |
| 358 | `src/pages/Search.tsx` | Full search results page |
| 235 | `src/pages/Onboarding.tsx` | 3-step first-run setup |
| 206 | `src/pages/Settings.tsx` | Quality, source preference, external player configuration |
| 178 | `src/lib/downloads/scraper.ts` | Stream/torrent scraping helpers |
| 177 | `src/pages/Watchlist.tsx` | Watchlist management & bulk actions |
| 165 | `src/lib/tmdb.ts` | TMDB API client (`VITE_TMDB_READ_TOKEN`) |
| 128 | `src-tauri/src/db.rs` | Local SQLite persistence for completed downloads |
| 75 | `src/store/watchlist.ts` | Persisted watchlist store |
| 35 | `src/lib/platform.ts` | Runtime platform detection & `safeInvoke` |
| 33 | `src/store/settings.ts` | Persisted user settings store |
| 33 | `src/lib/persistence.ts` | Tauri `AppData/data/*.json` save/load wrapper |

### Graphify God Nodes (Highest Connectivity)
From `graphify-out/GRAPH_REPORT.md`: `cn()` (230 edges), `react` (77), `lucide-react` (54), `Button` (46), `TitleDetailPage()` (40), `react-router-dom` (32), `VideoPlayer()` (29), `useDownloadStore` (28), `TorrentState` (25), `Navbar()` (25).

---

## 3. Routing & Page-by-Page Functional Specification

First-run gate in `src/App.tsx`: when `localStorage.getItem("sv_onboarded") !== "true"`, the app renders `<Onboarding onComplete={() => setOnboarded(true)} />` regardless of URL path.

| Route | Component | Core Behavior |
|---|---|---|
| `/` | `Index.tsx` | Hero carousel (`HeroSection`) with `Play Now`, `More Info`, and `My List` toggle; `ResumeWatchingRow`; curated TMDB horizontal rows (`Trending This Week`, `Now Playing`, `Top Rated`, `Popular TV`, `Upcoming`). |
| `/browse` | `Browse.tsx` | Catalog browser with `FilterPanel` (media type, genres, rating, year range, runtime, sort), grid/list toggle, pagination/infinite results. |
| `/search` | `Search.tsx` | Multi-search across movies, TV shows, and people; also accessible via `SearchOverlay` triggered from `Navbar`. |
| `/title/:id` | `TitleDetail.tsx` | Uses `?type=movie\|tv`. Displays backdrop, poster, metadata, Watchlist toggle, `Play Now`, `UnifiedDownload` / `DownloadButton`, tabs (`Overview`, `Cast & Crew`, `Similar`, `Reviews`), TV `EpisodeList`, and `TorrentioStreams` / `StreamRow`. |
| `/watch/:id` | `Player.tsx` | Uses `?type=movie\|tv`, `?source=<providerId>`, `?s=<season>&e=<episode>`. Default provider is `vidlink` (`Server 3 (VidLink)`). Checks offline stream URL first; falls back to embedded iframe providers with 15s timeout or `TorrentSelector` / P2P playback via `VideoPlayer.tsx`. |
| `/watchlist` | `Watchlist.tsx` | Lists saved titles filtered by `WatchStatus` (`want`, `watching`, `done`, `paused`). Supports individual status changes, removal, and bulk move/delete actions. |
| `/preview` | `Preview.tsx` | Trailer feed powered by TMDB trending + `getVideos`. Clicking play opens inline YouTube iframe with `Close Trailer` header above the video frame (no overlapping metadata). |
| `/downloads` | `Downloads.tsx` | Shows active/queued/paused/completed downloads, local library scan, global P2P engine status/stats (desktop Tauri), and grid/list views. |
| `/settings` | `Settings.tsx` | Persists `defaultQuality` (`720p` \| `1080p` \| `4K`), `preferredSource` (`torrent` \| `direct` \| `ask`), `preferredExternalPlayer` (`system` \| `vlc` \| `mpv` \| `custom`), and `customPlayerPath`. |
| `/onboarding` | `Onboarding.tsx` | Re-runnable 3-step setup flow with `Skip`, writes `sv_onboarded = "true"` on completion. |
| `*` | `NotFound.tsx` | Fallback 404 screen. |

> **Removed route:** `/discover` is not registered in `App.tsx` and should hit `NotFound.tsx`.

Global `App.tsx` behaviors:
- **Unfinished Downloads AlertDialog:** On mount, after `Promise.all` disk hydration, prompts user if any tasks are `downloading`, `queued`, or `paused` (`Dismiss All` removes them; `View Downloads` navigates to `/downloads`).
- **Global `F11` handler:** Toggles fullscreen + decorations on `isDesktopTauri`; uses standard Fullscreen API on web.
- **ErrorBoundary:** Wraps `<Routes>`.

---

## 4. State Management, Caching & Persistence

### Zustand Stores & `localStorage` Keys
| Store | File | `localStorage` Key | Disk Sync (`persistence.ts`) |
|---|---|---|---|
| `useDownloadStore` | `src/store/downloads.ts` | `streamvault-downloads` | Yes (`AppData/data/*.json` via `syncWithDisk()`) |
| `useSettingsStore` | `src/store/settings.ts` | `streamvault-settings` | No (`localStorage` only) |
| `useWatchlist` | `src/store/watchlist.ts` | `sv_watchlist` | Yes (`AppData/data/watchlist.json` via `syncWithDisk()`) |
| Onboarding flag | `src/App.tsx` | `sv_onboarded` (`"true"`) | No |

### TanStack Query (`src/App.tsx`)
- `staleTime`: `300,000 ms` (5 minutes)
- `gcTime`: `900,000 ms` (15 minutes)

### Tauri Persistence Layers
- **JSON files (`src/lib/persistence.ts`):** Uses `@tauri-apps/plugin-fs` under `BaseDirectory.AppData/data/<filename>.json`. No-ops cleanly when `!isTauri`.
- **SQLite (`src-tauri/src/db.rs`):** Stores completed `DownloadRecord` entries accessed via `db_save_download`, `db_get_download`, `db_list_downloads`, and `db_remove_download`.

---

## 5. External APIs, Streaming Providers & Tauri IPC

### TMDB API (`src/lib/tmdb.ts`)
- Base URL: `https://api.themoviedb.org/3` (Bearer auth via `VITE_TMDB_READ_TOKEN`).
- Image CDN: `https://image.tmdb.org/t/p/{w342|w1280|w185}`.
- Exports: `getTrendingMovies`, `getTrendingAll`, `getNowPlaying`, `getTopRatedMovies`, `getPopularTVShows`, `getUpcoming`, `discoverContent`, `getGenres`, `searchMulti`, `searchMovies`, `searchTVShows`, `searchPeople`, `getMovieDetails`, `getTVDetails`, `getTVSeasonDetails`, `getRecommendations`, `getExternalIds`, `getDiverseSwipeDeck`, `getWatchProviders`, `getLanguages`, `getTrending`, `getTrendingAllPaginated`, `getVideos`, `searchKeywords`.

### Streaming Providers (`src/lib/tmdb-types.ts` `PROVIDERS`)
| ID | Label | Domain | Reliability | Format |
|---|---|---|---|---|
| `torrentio` | Torrentio (Verified) | `torrentio.strem.fun` | High | `torrentio` |
| `vidsrc-to` | Server 1 (VidSrc TO) | `vidsrc.to` | High | `vidsrc-path` |
| `embed-su` | Server 2 (Embed SU) | `embed.su` | High | `embed-su` |
| `vidlink` | Server 3 (VidLink) | `vidlink.pro` | High | `vidlink` (default) |
| `vidsrc-cc` | Server 4 (VidSrc CC) | `vidsrc.cc` | Medium | `vidsrc-path` |
| `vidsrc-xyz` | Server 5 (VidSrc XYZ) | `vidsrc.xyz` | Medium | `vidsrc-path` |
| `vidsrc-net` | Server 6 (VidSrc NET) | `vidsrc.net` | Medium | `vidsrc-path` |

Embed fallback timer: `FALLBACK_TIMEOUT_MS = 15000` in `src/pages/Player.tsx`.

### Local Endpoints (Desktop Tauri)
- `rqbit` HTTP API: `http://127.0.0.1:3030` (`/torrents`, `/stats`).
- StreamVault local proxy: dynamic port returned by `get_proxy_port` (paths include `/p2p-proxy/torrents/:hash/stream/:idx`).

### Tauri IPC Commands (`src-tauri/src/lib.rs`)
All 26 `#[tauri::command]` handlers:
1. `start_p2p_download`
2. `stop_p2p_download`
3. `get_p2p_status`
4. `get_p2p_global_stats`
5. `download_media`
6. `download_torrent`
7. `delete_file_by_path`
8. `delete_media_file`
9. `finalize_p2p_download`
10. `resolve_p2p_file`
11. `resolve_p2p_file_by_hash`
12. `spawn_p2p_engine`
13. `kill_p2p_engine`
14. `browse_custom_player`
15. `open_in_external_player`
16. `sync_download_path`
17. `stop_torrent_engine`
18. `get_proxy_port`
19. `get_playable_url`
20. `db_save_download`
21. `db_get_download`
22. `db_list_downloads`
23. `db_remove_download`
24. `scan_local_library`
25. `remux_to_mp4`
26. `find_subtitle_files`

---

## 6. Platform Matrix

| Capability | Web Browser | Desktop Tauri (Windows) | Android APK (`v0.1.2-android`) |
|---|---|---|---|
| Runtime flags (`src/lib/platform.ts`) | `isTauri=false`, `isAndroid=false`, `isDesktopTauri=false` | `isTauri=true`, `isAndroid=false`, `isDesktopTauri=true` | `isTauri=true`, `isAndroid=true`, `isDesktopTauri=false` |
| TMDB catalog, search, details, watchlist | Full | Full | Full |
| Embed iframe streaming (`Player.tsx`) | Full (browser-dependent) | Full | Full (depends on WebView / ISP / provider availability) |
| YouTube trailers (`Preview.tsx`) | Full | Full | Full (verified on TECNO BG7) |
| Persistent store sync | `localStorage` only | `localStorage` + `AppData/data/*.json` + SQLite | `localStorage` + `app_data_dir()` |
| P2P torrent engine (`rqbit` sidecar) | Unavailable (graceful degradation) | Available (`:3030` + proxy) | **Not bundled** (sidecars stripped in `tauri.android.conf.json`) |
| `ffmpeg` remuxing (`remux_to_mp4`) | Unavailable | Available | **Not bundled** |
| External player dialog (`browse_custom_player`) | Unavailable | Windows file dialog | Returns `Ok(None)` (`#[cfg]` fallback) |
| Window fullscreen (`F11` / Navbar icon) | Fullscreen API | `setFullscreen` + `setDecorations` | Hidden in Navbar, gated in `VideoPlayer.tsx` |
| Safe areas / system bars | Standard viewport | Standard window chrome | `setDecorFitsSystemWindows(window, true)` + `#08090C` bars |

---

## 7. High-Risk Test Targets & Known Limitations

Test authors should prioritize the following areas:

1. **Embed provider reliability & fallback UX (`Player.tsx`):**
   - `vidsrc.cc` (often HTTP 403) and `vidsrc.xyz` (NXDOMAIN) fail in many environments; verify 15s fallback triggers cleanly without stuck spinners or blank screens.
   - Verify switching between all 6 embed providers updates `?source=` and reloads the iframe properly (including URL construction for movies vs TV `?s=&e=`).
   - Verify behavior when an embed blocks iframes or returns network errors inside Android WebView.
2. **Mobile layout, touch targets & safe areas (Android & responsive web):**
   - Verify small viewports (`720x1612` / `360px` width) have no status-bar/bottom-nav overlap, no clipped hero indicators, readable scrims on bright backdrops, and `ToastViewport` clears the bottom nav bar.
   - Verify horizontal carousels, tabs, and filter panels scroll smoothly with touch.
3. **Search relevance & race conditions (`SearchOverlay.tsx`, `Search.tsx`):**
   - Known quirk: searching `"Dune"` can return `"Anatomy of a Fall"` from TMDB keyword/collection responses; validate debouncing, query cancellation, and out-of-order response protection.
4. **Watchlist state integrity (`Watchlist.tsx`, `src/store/watchlist.ts`):**
   - Test adding/removing from Hero, MovieCard, and TitleDetail simultaneously; test rapid bulk status moves and bulk deletes; test disk hydration merge/overwrite behavior across reloads.
5. **Unfinished Downloads dialog & orphan sync (`App.tsx`, `Downloads.tsx`, `db.rs`):**
   - Test `Dismiss All` vs `View Downloads` when `tasks` contains `downloading`/`queued`/`paused` entries.
   - Test `scan_local_library` and `db_remove_download` when files are manually deleted on disk.
6. **Onboarding gate & persistence (`App.tsx`, `Onboarding.tsx`):**
   - Test fresh install (`sv_onboarded` unset), `Skip` path, completing all 3 steps, and re-entering `/onboarding` after completion.
   - Verify selected quality/source preferences in Onboarding match `/settings` values.
7. **Security, CSP & URL validation (`tauri.conf.json`, `lib.rs`):**
   - Test malformed/non-http(s)/non-magnet URLs passed to `download_torrent` and `open_in_external_player`.
   - Test CSP compliance (no unexpected blocked fonts/images/frames/IPC calls).
   - Verify `VITE_TMDB_READ_TOKEN` is never rendered in UI or error messages.
8. **Platform degradation (Web vs Desktop vs Android):**
   - Verify zero uncaught `undefined.invoke` errors in web mode across all routes (especially `/downloads`, `/settings`, `/watch/:id`, `/title/:id`).
   - Verify zero `:8083` or `:3030` polling spam in web mode.
9. **Known unresolved debt (do not expect to pass as completed features):**
   - **Android P2P / offline playback:** `rqbit` and `ffmpeg` are desktop Windows `.exe` sidecars stripped by `tauri.android.conf.json`. Migrating to in-process `librqbit` + Android `ACTION_VIEW` intents + foreground download service is future work.
   - **APK size & build mode:** `v0.1.2-android` is a universal debug APK (~371 MB); release signing and ABI splits are not yet configured.
   - **Legacy unrouted file:** `src/pages/Discover.tsx` (1,503 lines) still exists on disk though `/discover` is unrouted.
   - **Android Rust compiler warnings:** `src-tauri/src/lib.rs` emits 5 warnings on Android target (unreachable `Ok(())` in `download_torrent`, unused desktop helpers `path_to_open`/`player_str`/`find_vlc`/`find_mpv`).
