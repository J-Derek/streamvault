# StreamVault Android Real-Device QA Audit Report (`v0.1.2-android`)

> **Date:** 2027-01-01
> **Source Commit:** `178147caeaf30b81ae040a1a98fb97acb6e17155` (`main`)
> **Tested Artifact:** `StreamVault-v0.1.2-android.apk` (371 MB universal debug APK)
> **Status:** Audit complete — **do not ship as-is**. Multiple `P0` / `P1` defects reproduced on real hardware.

---

## 1. Test Environment & Methodology

| Property | Value |
|---|---|
| Device | **TECNO BG7** (Android 13, physical screen `720×1612`) |
| Wireless ADB Serial | `192.168.88.250:45737` |
| WebView CSS Viewport | `501×1066` (device scale factor `1.437`) |
| CDP Forward Port | `tcp:9333` → `localabstract:webview_devtools_remote_<pid>` |
| Input Method | Real Android touch events (`adb shell input tap`, `swipe`, `text`, `keyevent`) |
| Telemetry | Live WebView CDP (`Runtime`, `Log`, `Network`) + `adb logcat -d` + visual PNG screenshot inspection (`01`–`25`) |
| Screen Awake | Temporarily set `screen_off_timeout=600000` during run; restored to `60000` on cleanup |

All interactive checks ran against the live installed Android app. Screenshots were visually inspected to catch issues DOM assertions alone miss (e.g., broken image icons, missing mobile close buttons, duplicate controls, transient blank frames, and toast/footer placement).

---

## 2. Executive Summary & Measured Metrics

- **Coverage:** **10 screens + global overlays** exercised across **103 recorded checks** (Batches A: 40, B: 25, C: 38).
- **CDP Events Logged:** **626 total events** (`qa-batch-a.json`: 223, `qa-batch-b.json`: 257, `qa-batch-c.json`: 146).
- **Measured Scroll Performance (real touch swipes via `requestAnimationFrame`):**
  - **Home (`/`):** `38.3 FPS` average (`26.1 ms/frame`, `p95: 67.1 ms`, `max: 83.8 ms`, **`30.5%` janky frames**)
  - **Browse (`/browse`):** `42.8 FPS` average (`23.4 ms/frame`, `p95: 50.4 ms`, `max: 84.7 ms`, **`22.2%` janky frames**)
- **Background Error Storm:** **~400+ `HTTP 500` / `log.error` failures** hitting `http://127.0.0.1:8083/p2p-proxy/torrents` every `3s` in the background on Android (observed continuously on Home, Browse, Search, Watchlist, Preview, Title Detail, and Downloads).
- **Rendering / GPU Overhead on Home:** **`219` `backdrop-blur` DOM nodes**, **`101` images** including uncompressed **`/original/`** 4K Hero backdrop, shipped inside an unminified debug APK (`isDebuggable=true`, `isJniDebuggable=true`, `isMinifyEnabled=false`).

---

## 3. Screen-by-Screen Click Audit

### 3.1 Onboarding (`/onboarding`)
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| Load Step 1 | `STEP 1 OF 3` visible, clear of status bar | Rendered cleanly (`01_onboarding_step1.png`) | **PASS** |
| `Next` (Step 1 → 2) | Advances to `STEP 2 OF 3` | `text="STEP 2 OF 3"`, not occluded | **PASS** |
| `Previous` (Step 2 → 1) | Returns to `STEP 1 OF 3` | `text="STEP 1 OF 3"` | **PASS** |
| Quality buttons (`720p`, `4K`, `1080p`) | Persists `defaultQuality` | All 3 updated `streamvault-settings` accurately (`02_onboarding_step3.png`) | **PASS** |
| Playback buttons (`VLC`, `MPV`, `System Default`) | Persists `preferredExternalPlayer` | Updated store, **but desktop-only options are exposed on Android** | **PASS (UX Debt)** |
| `Start Watching` | Sets `sv_onboarded="true"`, routes to `/` | `afterPath="/"`, `sv_onboarded="true"` | **PASS** |
| `Skip` | Immediately routes to `/` | `afterPath="/"`, not occluded | **PASS** |

### 3.2 Home (`/`)
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| Hero slide indicators `1`–`5` | Switches featured movie | All 5 tapped cleanly (`4/5` unique due to auto-advance during test) | **PASS** |
| Hero `My List` toggle (1st & 2nd tap) | Toggles state & shows toast above bottom nav | Toggled `In My List` ↔ `My List`; toast floated cleanly above bottom nav (`03_home_hero_mylist.png`) | **PASS** |
| Hero `Details` | Navigates to `/title/:id` | Routed to `/title/1170608?type=movie` | **PASS** |
| Hero `Play Now` | Navigates to `/watch/:id` | Routed to `/watch/1003596?type=movie` | **PASS** |
| Scroll FPS (5 swipes) | Smooth `≥ 50 FPS`, `< 10%` jank | **`38.3 FPS`**, `p95: 67.1 ms`, **`30.5%` janky frames** | **FAIL (Lag)** |
| Images & GPU audit | 0 broken, right-sized, low blur count | `101` imgs (`0` broken), **`1` `/original/` 4K Hero**, **`219` `backdrop-blur` nodes** | **UX ISSUE** |
| Footer clearance | Footer bottom ≤ bottom nav top | DOM reported `footerBottom=1066`, `bottomNavTop=1002` (visually clear in `04_home_footer.png` at max scroll; fixed nav overlays bottom 64px padding) | **UX ISSUE** |
| Horizontal carousel swipe | `scrollLeft` advances | Advanced `0 → 306.8` | **PASS** |
| `MovieCard` quick `+` Watchlist button | Visible & tappable on touch without hover | **`opacity: 0`** without hover (`MovieCard.tsx:101`); tap did not toggle state | **FAIL** |
| `ContentRow` `See All` | Routes to `/browse?...` | Routed to `/browse?sort=popularity.desc` | **PASS** |

### 3.3 Global Navigation & Search Overlay
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| Bottom Tab Bar (`Browse`, `Watchlist`, `Preview`, `Home`) | Active state & route switch | `Browse`, `Watchlist`, `Preview` PASS; `Home` selector returned undefined after Preview transition (manual route worked) | **PASS / Harness Note** |
| Desktop Fullscreen button in Navbar | Hidden on mobile | `display: none` (`visible=false`) | **PASS** |
| Settings Gear Icon | Routes to `/settings` | `afterPath="/settings"` | **PASS** |
| Search Overlay open & `"Dune"` query | Returns Dune titles, no leak | Opened cleanly (`06b_search_overlay_dune.png`); returned Dune (2021), Dune: Part Three, Dune: Part Two, Dune: Prophecy, Dune (1984); `hasAnatomyOfAFall=false` | **PASS** |
| Search Overlay `Enter` submit | Routes to `/search?q=Dune` | Stayed on `/` | **UX ISSUE** |
| Search Overlay close button on mobile | Visible Close/Cancel button | Shows desktop-only `"Press Esc to close"` below results; no accessible `Close` button (`X` clears text only) | **FAIL** |
| Mobile Hamburger Drawer | Opens drawer with links | Note: `w-64` selector missed after state transition; manual check recommended during re-test | **WARN** |

### 3.4 Browse (`/browse`)
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| `Filters` toggle button | Opens mobile Filters sheet | Opened cleanly (`07b_browse_filters.png`); controls are readable and styled well | **PASS** |
| Filter controls tap check | Interactive inside visible sheet | **Harness quirk:** Browse renders duplicate hidden desktop sidebar + visible mobile sheet, so `querySelector` matched the occluded desktop nodes (`occluded=true`) | **Harness Note** |
| `List view` toggle & thumbnails | Switches to list view, 0 broken images | Tapped cleanly; `100` imgs, `0` broken (`101` titles) | **PASS** |
| Scroll FPS (4 swipes) | Smooth `≥ 50 FPS` | **`42.8 FPS`**, `p95: 50.4 ms`, **`22.2%` janky frames** | **FAIL (Lag)** |
| Pagination (`titlesVisible`) | Loads catalog entries | `101` titles loaded | **PASS** |
| Tap catalog card | Routes to `/title/:id` | Routed to `/title/1300968?type=movie` | **PASS** |

### 3.5 Search Page (`/search`)
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| Load `/search?q=Inception` | Shows matching titles | `14` cards, `Inception` first (`10_search_page.png`) | **PASS** |
| Missing poster fallback (`10_search_page.png`) | Renders valid placeholder SVG | **Broken image icon** visible on 3rd result (`Inception` duplicate entry) because `/placeholder-poster.svg` does not exist in `public/` | **FAIL** |
| No-results query (`zzzzqqqq9999`) | Clean empty state | Displayed stale previous results (`Inception`) during pushState transition (needs clean abort/reset test on full reload) | **WARN** |

### 3.6 Watchlist (`/watchlist`)
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| Populate & display (`11_watchlist_populated.png`) | Renders saved cards cleanly | Clean card layout (`Avengers: Doomsday`, `Play`, `Move to`, remove `×`, footer clear). Note: `syncWithDisk()` overwrote the test harness's 2 extra `localStorage`-seeded items | **PASS** |
| Status filter tabs (`Want to Watch`, `Watching`, `Done`, `Paused`) | Filters displayed items | All 4 tabs tapped cleanly, `occluded=false` | **PASS** |
| Bulk select checkboxes | Available when multiple items present | Not visible with 1 item (`found=0`) — verify manually with 3+ items added via UI | **WARN** |

### 3.7 Preview (`/preview`)
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| Trailer feed load (`13_preview_feed.png`) | Loads backdrop, metadata, actions | `8` imgs, `0` broken. **Visual bug:** renders **duplicate Mute/Unmute buttons** (top-right AND right action rail) | **UX ISSUE** |
| `Play Trailer` inline (`14_preview_playing.png`) | Mounts YouTube iframe cleanly with `Close Trailer` | `ytIframe=true`, `closeBtn=true`, zero text overlap above rounded frame (video was still buffering black rectangle at `2.5s`) | **PASS** |
| `Close Trailer` | Unmounts YouTube iframe | `iframeRemaining=false` | **PASS** |
| Card `Watchlist` toggle | Toggles watchlist state + toast | Removed `"Avengers: Doomsday"` with toast confirmation | **PASS** |

### 3.8 Title Detail — Movie (`/title/1003596?type=movie`) & TV (`/title/1396?type=tv`)
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| Android Download UI gating (`15_titledetail_movie.png`, `16_titledetail_download_menu.png`) | Desktop-only download UI hidden on Android | **`Download` button, `Torrent / Direct Download` menu, and `Direct Download Sources` accordion ALL visible on Android** | **FAIL (`P0`)** |
| Tap `Download → Torrent` on Android | Downloads or cleanly blocked | Navigates straight to broken `/downloads` with `ENGINE OFFLINE` | **FAIL (`P0`)** |
| `Direct Download Sources` accordion | Clean mobile fallback or hidden | Tapping triggered **10 new console/network errors** | **FAIL (`P0`)** |
| `Watchlist` Add & status dropdown | Adds item, opens status menu | Both PASS with toast | **PASS** |
| `Trailer` modal button | Opens YouTube dialog | `tapped=true`, `iframe=true` | **PASS** |
| Tabs (`Overview`, `Cast & Crew`, `Similar`, `Reviews`) | Switches without overlap | All 4 PASS (`Cast & Crew` 0 broken imgs; `Reviews` 4,980 chars, `hasRawMd=false`, `hasShowMore=true`) | **PASS** |
| Genre pill link | Routes to `/browse?genres=...` | Routed to `/browse?genres=878` | **PASS** |
| TV `Season 2` switch (`18_titledetail_tv.png`) | Loads Season 2 episodes | PASS (`Breaking Bad`, green `COMPLETED` TV badge) | **PASS** |
| TV Episode download controls on Android | Hidden on Android | **`Select All` + `7` `DL` buttons visible on Android** | **FAIL (`P0`)** |

### 3.9 Player (`/watch/1003596?type=movie`)
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| Default server (`VidLink`) | Mounts `vidlink.pro` iframe | `src="https://vidlink.pro/movie/1003596"` (captured mid-load spinner in `19_player_default.png`) | **PASS** |
| Tap-to-reveal top bar on mobile touch | Tap brings back hidden Back/Server bar | **`beforeOpacity=0` → tap → `afterOpacity=0`** (`Player.tsx:276` only listens to `mousemove`, not touch) | **FAIL (`P0`)** |
| Fullscreen request on Android WebView | Enters fullscreen & rotates landscape | **`TypeError: Permissions check failed`**, `fsStillActive=false`. Native `RustWebChromeClient.kt:82-85` immediately calls `callback.onCustomViewHidden()` | **FAIL (`P0`)** |
| Third-party embed ad/tracker noise | Clean playback | `vidlink.pro` iframe logged blocked/failed requests to `mc.yandex.ru`, `cloudflareinsights.com`, `clarity.ms`, `intellipopup.com`, `rrjriecnmtsf.com`, `usrpubtrck.com`, `yamaexchange.com`, `doubleclick.net` | **WARN** |
| `VidSrc XYZ` 15s fallback / `TorrentSelector` | Shows fallback / selector | Both timed out or captured blank transition during reload; note live `HEAD` check confirmed `vidsrc.xyz` is **NXDOMAIN** and `vidsrc.cc` times out | **WARN / Known Dead** |

### 3.10 Settings (`/settings`)
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| Initial screenshot (`24_settings.png`) | Renders settings immediately | **White blank transition frame** captured immediately after `/watch/` reload — needs cold-navigation visual re-check | **WARN** |
| `Reset Defaults` | Resets to `1080p` / `ask` / `system` | PASS (`{"defaultQuality":"1080p","preferredSource":"ask","preferredExternalPlayer":"system","customPlayerPath":""}`) | **PASS** |
| `Replay Onboarding` | Navigates to `/onboarding` | `afterPath="/onboarding"` | **PASS** |
| Quality / Source / Playback option toggles | Persist across reload | `PASS` not confirmed in Batch C due to transition timing; re-verify cleanly in follow-up batch | **WARN** |

### 3.11 Downloads (`/downloads`)
| Control / Check | Expected | Actual (Phone) | Status |
|---|---|---|---|
| Load `/downloads` on Android (`25_downloads.png`) | Functional or cleanly disabled | **`ENGINE OFFLINE`**. Queued items (`Michael`, `Avengers: Doomsday`) show **duplicate error text twice**: `"P2P ENGINE (RQBIT) NOT RESPONDING AFTER 7.5S. IS THE BINARY RUNNING?"` | **FAIL (`P0`)** |
| Tap `START ENGINE` | Starts engine or disabled on Android | Logs **`Failed to start engine: Failed to spawn rqbit: No such file or directory (os error 2)`** + `HTTP 500` on `127.0.0.1:8083/p2p-proxy/torrents` | **FAIL (`P0`)** |
| `List` / `Grid` view toggles | Switches layout without error | `List` toggled cleanly (`0` new errors during tap); `Grid` worked (background poll fired 2 `HTTP 500`s during tap) | **PASS** |

---

## 4. Prioritized Bug & Broken-Feature Ledger

| Severity | ID | Issue & Evidence | Root Cause (`file:line`) | Recommended Fix / Action |
|---|---|---|---|---|
| **P0** | `BUG-01` | **Video fullscreen broken on Android.** `requestFullscreen()` fails (`Permissions check failed`) and native video fullscreen closes immediately. | `src-tauri/gen/android/.../generated/RustWebChromeClient.kt:82-85` calls `callback.onCustomViewHidden()` unconditionally; `src/components/player/VideoPlayer.tsx:411` calls desktop `setFullscreen` on Android. | Override `onWebViewCreate` in `MainActivity.kt` with a custom `WebChromeClient` handling `onShowCustomView` / `onHideCustomView` (immersive fullscreen + `SENSOR_LANDSCAPE` + Back exit). Gate `VideoPlayer.tsx` to `isDesktopTauri`. |
| **P0** | `BUG-02` | **Player top bar cannot be revealed by touch on mobile.** Once hidden after 3s, user is trapped with no Back/Server button. | `src/pages/Player.tsx:276` only registers `window.addEventListener("mousemove", handleMouseMove)`. | Add `touchstart` / `pointerdown` / tap zone handler and persistent compact Back pill on touch devices. |
| **P0** | `BUG-03` | **Downloads page & all download buttons broken on Android.** Shows `Download`, `Direct Download Sources`, episode checkboxes, `DL` buttons, and `START ENGINE`, failing with `os error 2` (`rqbit` missing) and duplicate error strings. | `TitleDetail.tsx:25,419,480`, `EpisodeList.tsx:191,234,274`, and `Downloads.tsx:31` check `isTauri` instead of `isDesktopTauri`. | Either remove Downloads UI completely (if streaming-only) or strictly gate every download component, route, and setting behind `isDesktopTauri`. |
| **P0** | `BUG-04` | **Non-stop background `HTTP 500` polling storm on Android.** ~400+ failed requests to `http://127.0.0.1:8083/p2p-proxy/torrents` every 3s across every screen. | `src/lib/downloads/manager.ts:503` runs `setInterval(reconcileTorrentStates, 3000)` whenever `isTauri` is true instead of `isDesktopTauri`. | Gate `initDownloadManager` P2P polling behind `isDesktopTauri` (or stop entirely if removing P2P). |
| **P1** | `BUG-05` | **Choppy mobile scrolling (`38.3 FPS` Home / `42.8 FPS` Browse, `22–30%` jank).** | 371 MB debug APK (`isDebuggable=true`, `isMinifyEnabled=false`) + **`219` `backdrop-blur` nodes** on Home + `/original/` 4K Hero backdrop (`HeroSection.tsx:64`) + `300ms` `setInterval` in `VideoPlayer.tsx:504`. | Strip/reduce `backdrop-blur` on mobile, change Hero image to `w780`/`w1280`, remove `300ms` fullscreen poll, and build a **signed `--release` `arm64-v8a` APK**. |
| **P1** | `BUG-06` | **Dead embed servers & broken P2P mirrors.** `vidsrc.xyz` (NXDOMAIN), `vidsrc.cc` (timeout/403), `webtor.io` (403). | `src/lib/tmdb-types.ts:156-165` (`PROVIDERS`) and `src/pages/Player.tsx`. | Remove `vidsrc-cc`, `vidsrc-xyz`, and broken torrent mirrors (`webtor.io`, `native` on Android); keep `VidLink`, `VidSrc TO`, `Embed SU`, `VidSrc NET`. |
| **P1** | `BUG-07` | **Missing placeholder SVGs cause broken image icons** (verified in `10_search_page.png`). | `src/lib/tmdb.ts:16,19,22` reference `/placeholder-poster.svg`, `/placeholder-backdrop.svg`, `/placeholder-person.svg`, none of which exist in `public/` (only `placeholder.svg` exists). | Add the 3 SVG assets or update `tmdb.ts` helpers to fall back cleanly to `/placeholder.svg` / icon card. |
| **P2** | `BUG-08` | **`MovieCard` quick `+` Watchlist button invisible on mobile touch.** | `src/components/MovieCard.tsx:101` sets `opacity-0 group-hover:opacity-100`. | Show visibly at subtle opacity (`opacity-90 md:opacity-0 md:group-hover:opacity-100`). |
| **P2** | `BUG-09` | **`SearchOverlay` has no mobile Close/Cancel button & Enter doesn't submit.** Shows desktop `"Press Esc to close"`. | `src/components/layout/SearchOverlay.tsx`. | Add a mobile `Cancel` / `Close` button, hide `"Press Esc to close"` on touch, and submit `Enter` to `/search?q=...`. |
| **P2** | `BUG-10` | **Duplicate Mute/Unmute buttons in `Preview.tsx`.** Visible both top-right and in the right action rail (`13_preview_feed.png`). | `src/pages/Preview.tsx`. | Keep one mute toggle. |
| **P2** | `BUG-11` | **Desktop-only settings exposed on Android** (`Offline Playback Fallback` VLC/MPV, `Preferred Source`). | `src/pages/Settings.tsx`, `src/pages/Onboarding.tsx`. | Gate behind `isDesktopTauri` or replace with working settings (Default Stream Server, Replay Onboarding, Clear Watchlist). |
| **P2** | `BUG-12` | **Radix `DialogContent` accessibility warning** (`Missing Description or aria-describedby`). | Dialog usages in app (e.g., Trailer / AlertDialog). | Add `<DialogDescription>` or `aria-describedby={undefined}`. |
| **P3** | `BUG-13` | **Dead orphan files on disk** (`Discover.tsx` 1,503 lines, `discover/constants.ts`, `MoodGrid.tsx`, `RoomCard.tsx`, `YTSDownloadPanel.tsx`). | Unrouted/unimported leftovers. | Delete completely. |

---

## 5. Independent Re-Test Checklist (For Next QA Run / Another AI)

Use this checklist verbatim after applying fixes and installing the new release APK:

1. **Zero Polling Storm:** Open DevTools/CDP on Android across `/`, `/browse`, `/watchlist`, `/preview`, `/title/:id` for 30 seconds → **0 requests** to `127.0.0.1:8083` or `3030`.
2. **Release APK Scroll FPS:** Measure 5 vertical swipes on `/` and 4 on `/browse` → target **≥ 55 FPS**, **`< 10%` jank**, APK size **< 40 MB** (`arm64-v8a` release).
3. **Android Video Fullscreen + Landscape:** Play a movie on `/watch/:id` → tap video fullscreen control → verify `SurfaceOrientation` flips to landscape, system bars hide, and hardware/gesture Back cleanly exits fullscreen back to portrait.
4. **Player Touch Controls:** Wait 4s for top bar to hide → tap screen once → verify Back + Server Switcher bar reappears immediately.
5. **Embed Providers:** Test all remaining servers (`VidLink`, `VidSrc TO`, `Embed SU`, `VidSrc NET`); verify zero `NXDOMAIN` / dead `403` servers appear in dropdown.
6. **Android Download UI Removed/Gated:** Verify no `Download` button on Movie TitleDetail, no `DL` / `Select All` on TV EpisodeList, and no `ENGINE OFFLINE` / `rqbit` error anywhere on Android.
7. **Missing Image Fallbacks:** Search `"Inception"` → verify zero broken image icons on results lacking `poster_path`.
8. **Mobile Search Overlay:** Open Search → verify visible Close/Cancel button → type `"Dune"` → press Enter → verify navigates to `/search?q=Dune`.
9. **MovieCard Touch Watchlist:** On Home/Browse, verify `+` quick-add icon is visible without hover and toggles watchlist without navigating to `/title/:id`.
10. **Watchlist Bulk Actions:** Add 3 titles via UI → verify multi-select checkboxes appear → Bulk Move 2 titles to `Paused` → verify both move accurately.
11. **Preview Controls:** Open `/preview` → verify only **one** Mute/Unmute button → play trailer → verify YouTube iframe renders cleanly → tap `Close Trailer`.
12. **Settings Cold Load & Persistence:** Navigate directly to `/settings` → verify zero blank white flash → toggle Default Quality/Server → force-close & reopen app → verify setting persisted.
