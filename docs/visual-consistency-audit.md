# Visual Consistency Audit (Desktop-First)

Date: 2026-03-12  
Scope: `rora-frontend/src` (`main.css`, `verse.css`, `App.css`, `index.css`, plus JS/TSX inline style scan)

## Top repeated color literals (top 20)

1. `rgba(255,255,255,0.10)` — 120
2. `#fff` — 69
3. `rgba(255,255,255,0.08)` — 68
4. `rgba(255,255,255,0.12)` — 64
5. `#9cb5d8` — 54
6. `rgba(255,255,255,.2)` — 49
7. `rgba(255,255,255,.1)` — 47
8. `rgba(255,255,255,0.06)` — 46
9. `rgba(255,255,255,0.18)` — 46
10. `rgba(255,255,255,.14)` — 41
11. `rgba(255,255,255,.08)` — 40
12. `rgba(255,255,255,0.92)` — 39
13. `rgba(255,255,255,.12)` — 38
14. `rgba(0,0,0,0.35)` — 33
15. `rgba(255,255,255,.16)` — 31
16. `rgba(255,255,255,0.03)` — 30
17. `rgba(255,255,255,0.14)` — 30
18. `rgba(255,255,255,0.04)` — 28
19. `rgba(255,255,255,.03)` — 27
20. `rgba(255,255,255,0.22)` — 25

## Top repeated black overlays (`rgba(0,0,0,alpha)`)

1. `rgba(0,0,0,0.35)` — 33
2. `rgba(0,0,0,0.22)` — 21
3. `rgba(0,0,0,0.25)` — 19
4. `rgba(0,0,0,0.18)` — 17
5. `rgba(0,0,0,0.55)` — 14
6. `rgba(0,0,0,0.30)` — 14
7. `rgba(0,0,0,0.28)` — 14
8. `rgba(0,0,0,0.20)` — 11
9. `rgba(0,0,0,.35)` — 9
10. `rgba(0,0,0,.52)` — 8

## Surface-layer inventory (core repeated surfaces)

- Shell/background: `.main-shell-root`, `.main-shell-root::before`, `.main-shell-bg-layer`, `.verse-surface`
- Primary panels/cards: `.main-section`, `.main-search-card`, `.main-modal-card`, `.main-verse-settings-drawer`, `.v-roomCard`, `.v-userOverlay-stat`
- Message surfaces: `.main-chat-bubble`, `.main-chat-compose`, `.v-chat-msg`, `.v-chat-files`, `.v-chat-compose input`
- Overlay/modal shells: `.main-composer-overlay`, `.main-vc-room-overlay`, `.main-inbox-overlay`, `.v-overlay-backdrop`, `.v-overlay-panel`

## Frequency hotspots / offenders

- `main.css` has very high stacked translucency usage:
  - `rgba(0,0,0,*)` occurrences: 105
  - `backdrop-filter` occurrences: 60
- `verse.css` has the highest absolute translucent layering:
  - `rgba(0,0,0,*)` occurrences: 260
  - `backdrop-filter` occurrences: 22
- Randomized border alpha values (`0.08`, `0.10`, `0.12`, `0.14`, `0.18`, `0.22`) are used interchangeably, causing display-dependent contrast drift.

## Sizing audit snapshot

- Pixel tokens are heavily used (`10px`, `8px`, `12px`, `14px`, `16px`) across shared containers.
- `font-size` in px is concentrated in `verse.css`:
  - `12px` — 26
  - `13px` — 10
  - `11px` — 7
  - `14px` — 4
- Core layout primitives in Main + Verse still use pixel spacing in many places (`padding`, `gap`, `border-radius`), which weakens consistent scale across large desktop displays.

## Inline style / JS style injection notes

- Inline style usage exists in `MainShell.jsx`, `verseNav.jsx`, renderer components, overlays, and several blocks.
- Most inline color literals are less frequent than CSS-level color literals, but should remain aligned to shared CSS variable tokens where feasible.

## Priority stack zones for refactor

1. Main shell + chrome (`main.css`): top bar, section shell, overlays
2. Main message + VC surfaces (`main.css`): chat rows, bubbles, VC overlay/panels
3. Verse chat + overlay stack (`verse.css`): chat composer/list/files and `v-overlay-*`
4. Global app shell defaults (`index.css`, `App.css`): root color scheme, body/control defaults, baseline sizing scale
