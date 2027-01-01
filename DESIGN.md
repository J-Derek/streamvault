# StreamVault Design System (`DESIGN.md`)

## Brand Identity
- **Aesthetic:** Cinema Obsidian & Warm Amber Gold — editorial, restrained, zero Netflix-clone red.
- **Mark:** Shared geometric Vault + Play SVG badge (`src/components/BrandLogo.tsx`) with amber gradient (`#F59E0B` -> `#B45309`) and dark obsidian (`#08090C`) glyph.
- **Favicons & Icons:** `public/favicon.svg`, `public/favicon.ico`, `public/apple-touch-icon.png`, `public/icon-512.png`, `public/og-image.png`.

## Color Tokens
| Token | Value | Usage |
| --- | --- | --- |
| Background | `#08090C` | App shell, page canvas |
| Surface | `#111318` | Cards, panels, inputs |
| Elevated | `#191C24` | Hover states, popovers, controls |
| Border | `#262A36` / `white/[0.08]` | Structural hairlines |
| Primary Accent | `#F59E0B` | Primary CTAs, active indicators |
| Accent Hover | `#D97706` / `#FBBF24` | Button hover states |
| Accent Foreground | `#08090C` | High-contrast dark ink on solid amber buttons |
| Text Primary | `#F8FAFC` | Headings, active labels |
| Text Secondary | `#94A3B8` | Descriptions, metadata |
| Text Tertiary | `#64748B` | Footer, inactive mobile nav |

## Typography Pairing
- **Display / Headings:** `Bricolage Grotesque` (`font-display`, weight 700–800, tight tracking `-0.02em` to `-0.03em`)
- **UI / Body:** `Plus Jakarta Sans` (`font-sans`, weight 400–700)
- **Technical / Metadata:** `JetBrains Mono` (`font-mono` for ratings, years, `FEATURED · 01 / 05` eyebrows, shortcuts, paths)

## Layout & Mobile / APK Rules
- **Desktop:** Fixed obsidian glass top `Navbar` (`h-16`) + page content + minimal `Footer`.
- **Mobile / Android APK:** Fixed bottom tab bar (`md:hidden`, `h-16`) with `>= 44px` touch targets (`Home`, `Browse`, `Watchlist`, `Preview`).
- **Spacing:** Content pages reserve `pt-24` under the fixed navbar and `pb-24 md:pb-10` above the mobile tab bar.

## Components & Anti-Slop Rules
- **Hero:** Atmospheric layered scrims, `font-mono` eyebrow, `font-display` headline, frosted glass metadata pills, amber pill `Play Now`, frosted `My List`, thin horizontal progress indicators.
- **Cards:** Borderless `rounded-xl` poster with `ring-1 ring-white/[0.08]`, hover lift, glass top-left rating pill, amber quick-watchlist button, styled `Film` fallback when artwork is missing.
- **Copy:** Honest, concise, no fake-hacker loaders, no emoji headings, no movie `COMPLETED` badges.
