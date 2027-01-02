# StreamVault v0.2.0

## Added
- **Bespoke StreamVault Brand Emblem:** Replaced the coded icon with a custom brushed-gold vault aperture emblem across the app, browser tab, Windows desktop executable, and Android home-screen adaptive launcher icon.
- **Unified In-Player Controls:** Added an in-player Season/Episode drawer, 1-tap Next Episode button, and universal Continue Watching row merging online recently watched titles with offline resume positions.
- **Brightness & Volume Swipe Gestures:** Vertical swipe on the left adjusts brightness and on the right adjusts media volume with an amber on-screen HUD (native Android window brightness and `AudioManager` media volume, plus edge strips for online streams).
- **In-App GitHub Auto-Updater:** Automatically checks GitHub Releases on launch, displays structured Added / Fixed / Improved release notes, and supports direct in-app APK updates on Android and `.exe` installer updates on Windows.
- **Fresh Shuffled Preview Feed:** Added category chips (`Mix`, `Trending`, `Upcoming`, `Movies`, `TV`), non-repeating trailer rotation, a bottom scrubber with `-10s / +10s` seek controls, and a 1-tap mobile landscape Fullscreen button.
- **Discoverable Streaming Servers:** Added a 1-tap horizontal streaming server strip directly below Title Detail actions and promoted VidLink (Recommended) to Server 1.

## Fixed
- **TV vs Movie Genre Filtering:** Fixed Browse and Filter Panel to dynamically load real TMDB TV genres (such as Action & Adventure, Sci-Fi & Fantasy, Crime, and Mystery) and use TV date/sort parameters so TV filters return real results.
- **Browse Grid & Infinite Scroll:** Fixed the off-center 2-column mobile grid gutter, separated the `Movies | TV Shows` toggle from genre chips, removed duplicate filter chips, fixed infinite scroll pagination with a Load More fallback, and added automatic `OR` matching when multi-genre `AND` queries run dry.
- **P2P Torrent Row Clipping:** Rebuilt P2P source cards as readable 2-line mobile rows so Play and Download buttons are always visible in portrait with zero horizontal scrolling, while filtering out dead `0`-seed streams.
- **Mobile Trailer Fullscreen:** Added `fullscreen` iframe permissions and a 1-tap landscape Fullscreen toggle to both the Title Detail trailer modal and the Preview feed.
- **Navigation & Back-Stack Hygiene:** Root tabs now replace cleanly instead of piling up history, Android hardware Back closes open modals first and routes non-Home tabs to Home, and the Unfinished Downloads dialog uses instant SPA navigation.
- **Mobile Chrome Cleanup:** Removed the redundant mobile hamburger menu from the top bar, hid the website footer on Android and mobile viewports, and reverted the temporary browser Downloads tab back to native apps only.
- **Watchlist & Filter Cleanup:** Fixed cramped mobile Watchlist cards and Play links, synced Filter Panel state with Browse, and removed fake "Leaving Soon" filters and badges.

## Improved
- **Home Discovery Variety:** Deduplicated Home rows across distinct endpoints/pages, expanded movie and TV categories, and fixed Top 10 numeral spacing.
- **Title Detail Loading & Tabs:** Swapped the blocking spinner for an instant layout skeleton keeping Navbar and Back usable, and enabled horizontal touch-swiping between tabs.
- **Flowing Dots Loader:** Replaced the glowing orbital spinner in `CinematicLoader` with a clean minimalist flowing amber dots animation.
- **Multi-Episode TV Downloads:** Upgraded series cards and season rows to clearly show batch progress, individual episode status, speed, and controls.
