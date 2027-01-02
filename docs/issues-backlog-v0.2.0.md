# StreamVault v0.2.0 — Master Issues Backlog

Tracking all 22 issues and upgrades queued before the `v0.2.0` release.

## Branding & App Icons
- [x] **#6** Generate a bespoke non-code-generated StreamVault emblem and apply it to in-app branding (`BrandLogo.tsx`), web favicons (`public/`), Windows icons (`src-tauri/icons/`), and Android home-screen adaptive launcher icons (`mipmap-*`, `ic_launcher_background.xml`).

## Navigation, Chrome & Loading States
- [x] **#8** Hide website `Footer.tsx` completely on Android and mobile viewports (desktop web only); tighten bottom padding to remove dead gaps above the bottom tab bar.
- [x] **#11** Enforce mobile/Android back-stack hygiene: root tabs use `replace`, Onboarding exits with `replace: true`, Player server/episode switches use `replace: true`, Android hardware Back closes open modals/sheets first and navigates non-Home root tabs back to Home, replace `window.location.assign` in `App.tsx`, and keep `NotFound` redirecting cleanly with `replace`.
- [x] **#13** Remove redundant mobile hamburger button and dropdown drawer from `Navbar.tsx` (all links already live in the bottom tab bar and top bar).
- [x] **#17** Replace the glowing orbital spinner in `CinematicLoader.tsx` with clean flowing amber dots, and swap the blocking black loader in `TitleDetail.tsx` for an instant shimmer skeleton keeping Navbar + Back visible.
- [x] **Temp Cleanup** Revert the temporary browser dev-mode `Downloads` tab in `Navbar.tsx` back to native-only (`isTauri`) before final ship.

## Home, Browse, Filters & Watchlist
- [x] **#4** Deduplicate every Home tab row (distinct endpoints/pages + cross-row ID dedupe), expand categories & TV rows, and fix `TopTenRow.tsx` numeral spacing so ranks never collide with titles.
- [x] **#5** Fix TV vs Movie genre filtering in `Browse.tsx` and `FilterPanel.tsx`: fetch `getGenres(mediaType)` dynamically, use real TMDB TV genre IDs (`10759`, `10765`, `80`, `9648`, etc.), fix TV date/sort keys in `tmdb.ts`, and auto-clear incompatible IDs on type switch.
- [x] **#14** Overhaul mobile `WatchlistCard.tsx` (full-width title + year + inline genres beside poster, full-width action row underneath), fix `Play` link media type, and remove fake `Leaving Soon` badges/sort options.
- [x] **#15** Upgrade `Browse.tsx` mobile layout: fluid `w-full` 2-column grid cards (`MovieCard` `fluid` prop — zero right gutter), separated `Movies | TV Shows` segmented toggle + dynamic genre pill bar, stop counting default `type` in `Filters (N)` badge, remove duplicate `Type:`/`Genre:` chip row, remove harsh focus rings, compact single-row toolbar, and polish List view.
- [x] **#16** Overhaul `FilterPanel.tsx`: sync Content Type strictly with `Movies` / `TV Shows` (drop desynced `All`), remove fake `STATUS → Leaving Soon` section, compact Duration into horizontal chips (movies only), thin dark scrollbar, clean focus states, and bottom Reset/Apply bar.
- [x] **#19** Fix `Browse.tsx` infinite scroll (`IntersectionObserver` dependencies + ID dedupe + `Load More` fallback) and add `AND → OR` multi-genre fallback when strict combos return fewer than 20 results.

## Title Detail, P2P Sources & Multi-Episode Downloads
- [x] **#2** Make Sources discoverable on `TitleDetail.tsx` with a 1-tap horizontal Streaming Servers strip right below hero actions, reorder `PROVIDERS` so `vidlink` (Recommended) is first, and enable horizontal touch-swipe navigation across tabs with clean focus states.
- [x] **#18** Rebuild P2P `StreamRow.tsx` as a clean 2-line mobile card so **Play** + **Download** sit visibly on-screen with zero horizontal scroll/rotation; filter dead `0`-seed streams and demote low-seed links in `TorrentioStreams.tsx`.
- [x] **#22** Upgrade multi-episode TV download view in `EpisodeList.tsx` and `Downloads.tsx` with inline episode status badges, batch queue feedback, overall series progress summary, and expandable season rows showing each episode's progress and controls.

## Preview & Trailers
- [x] **#7** Add TikTok-style bottom progress scrubber + `-10s / +10s` seeking via YouTube IFrame API in `Preview.tsx`.
- [x] **#12** Fix mobile trailer fullscreen in both `TitleDetail.tsx` trailer modal and `Preview.tsx` (`allow="... fullscreen"`, `&fs=1&playsinline=1`, 1-tap Fullscreen/Landscape button wired to `setAndroidFullscreen`, auto-restore portrait on close/Back).
- [x] **#21** Make `Preview.tsx` rotate fresh non-repeating trailers across visits (`sv_preview_seen` tracking, mixed TMDB feeds, per-session shuffle, category chips: Mix · Trending · Upcoming · Movies · TV).

## Unified Player, Gestures & Continue Watching
- [x] **#1** Add vertical swipe gesture controls for brightness (left) and volume (right) with amber HUD pill in `VideoPlayer.tsx` and unobtrusive edge strips in `Player.tsx` wired to native Android `window.attributes.screenBrightness` and `AudioManager.STREAM_MUSIC`.
- [x] **#3** Merge universal online (`sv_recent_watch`) + offline (`resume:*`) entries in `ResumeWatchingRow.tsx`, fix low-contrast `X` remove button, and wire clean removal for both online and offline entries.

## GitHub Auto-Updater, Changelogs & Release Builds
- [x] **#9** Implement GitHub Releases auto-updater (`src/lib/updater.ts`, `src/components/UpdateModal.tsx`, `Settings.tsx` check/changelog buttons, Android `REQUEST_INSTALL_PACKAGES` + `downloadAndInstallApk`, Windows `download_and_launch_installer` Rust command + ACL entry).
- [x] **#20** Bump version to `0.2.0` (`package.json`, `tauri.conf.json`, `Cargo.toml`) and create structured user-facing release notes (`docs/release-notes-v0.2.0.md`) rendered in both GitHub Releases and the in-app Update / What's New modals.
- [x] **#10** Verify typecheck, web build, live Chrome preview, build signed Android `arm64-v8a` release `.apk`, build Windows `.exe` installer, and update `graphify`.
