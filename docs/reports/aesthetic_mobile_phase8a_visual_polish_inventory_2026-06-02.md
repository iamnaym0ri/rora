# Aesthetic Mobile Phase 8A — Visual Polish Inventory

Date: 2026-06-02
Executor: Claude Code
Scope: `rora-frontend/src/verses/aestheticPhone/*`
Baseline evidence: `rora-frontend/tests/visual/__phase8a__/baseline-{feed,explore,messages,you}.png` (390×844).

## Method

1. Read source CSS (`verse-aesthetic-phone.css`, 4881 lines) and the 13 JSX surfaces.
2. Booted dev server on 127.0.0.1:4173 and captured Playwright screenshots at 390×844 (iPhone 12/13/14 phone profile) for the four primary tabs (Feed, Explore, Messages, You) with the standard mocked auth + verse fixtures from `tests/visual/helpers.ts`.
3. Inspected screenshots from the user's viewpoint (not pixel-diff): catalogued every visible defect grouped by severity.

## Findings grouped by category

### A. COLOR / TOKENS

| ID | Surface | Problem | Severity | Root cause | Fix direction |
|----|---------|---------|----------|-----------|---------------|
| C1 | All | Glass surfaces (topbar, tabbar, sheets, chat header) read brown/sepia, not near-black | P1 | `--av-glass: rgba(20, 16, 14, 0.74)` warm RGB | Move to neutral `rgba(14, 14, 16, 0.78)` token, add explicit `--av-surface*` / `--av-card` / `--av-border` / `--av-border-soft` tokens |
| C2 | All | Borders use `rgba(255, 224, 200, 0.10)` — peach-tinted, contributes to the warm cast | P2 | `--av-glass-border` peach | Add neutral `--av-border` token; reserve peach for accent-bound borders |
| C3 | Boards / activity selection / composer review | Inline gradients `rgba(20, 16, 14, ...)` and `rgba(36, 28, 18, ...)` | P2 | Six literal brown rgba pairs at lines 883, 1515, 2964, 3038, 3448 | Replace with new neutral tokens |
| C4 | Background | Pure `#000` everywhere leaves no visible separation between background and glass | P3 | `--av-bg: #000` | Move to `#050506`; introduce `--av-bg-soft: #08080a` |

### B. ICONS

| ID | Surface | Problem | Severity | Root cause | Fix direction |
|----|---------|---------|----------|-----------|---------------|
| I1 | Topbar (Feed/Explore/Messages/You — every tab) | Right-side icon trio reads as blank pill-shaped boxes; Search/Bell/X strokes are barely perceptible | P1 | `--av-glass` brown background washes lucide stroke; only 38px button with transparent bg gives near-invisible icon on glass under blur | Add visible `background: rgba(255, 255, 255, 0.035)` resting state; raise strokeWidth to 1.8; keep exit red but stronger fill |
| I2 | Feed top-right toggles (EyeOff, Columns2) | Same blank-square symptom | P1 | `rgba(255, 255, 255, 0.035)` background and 18px icon both too faint to register | Raise icon size to 18→19px stroke 1.8, lift base bg to `rgba(255, 255, 255, 0.06)`, tighten border to neutral |
| I3 | Chat composer attach/send | OK in code (Paperclip + Send) but contrast low against glass | P2 | Disabled-state opacity 0.42 acceptable; resting attach button bg `rgba(255, 255, 255, 0.05)` slightly faint | Raise attach bg slightly; verify send button maintains dark icon on bone |
| I4 | Post Focus floating controls (back, more) | User flagged blank circles | P1 | Verify in code | Add visible bg + stroke 1.8 + drop shadow guard |

### C. LAYOUT / ALIGNMENT

| ID | Surface | Problem | Severity | Root cause | Fix direction |
|----|---------|---------|----------|-----------|---------------|
| L1 | Explore discovery grid | Cards collapse into ~30px-wide vertical slivers; labels truncate to "S." "G." "Y." etc. | P0 | `<button>` element width not stretching to grid `1fr` cell — discovery card missing `width: 100%` declaration; lucide `align-items: stretch` default not applied because button has intrinsic auto width when content is `position: absolute` | Add `width: 100%; aspect-ratio: 4/3` to card; ensure grid container `width: 100%` |
| L2 | Feed header | Eyebrow + title + actions baseline mismatch — actions look isolated from title | P2 | `align-items: end` keeps actions bottom-aligned but visually loose | Tighten gap to 10px and `align-items: center` |
| L3 | Profile boards/grid | Looks OK from screenshot; spacing acceptable | P3 | n/a | Document |
| L4 | Messages "Aesthetic / Messages" double-header | Topbar already shows AESTHETIC/Messages; inner section repeats "AESTHETIC ... Messages" | P2 | Inner section duplicates eyebrow/title | Drop inner repeated eyebrow on messages section so topbar carries the AESTHETIC eyebrow once |
| L5 | Boards/Activity/Composer review gradient panels | Use warm gradient backgrounds | P2 | Inline rgba | Token-ize |

### D. EMPTY / ERROR / LOADING

| ID | Surface | Problem | Severity | Root cause | Fix direction |
|----|---------|---------|----------|-----------|---------------|
| E1 | Feed empty state | "No posts yet. Clear filters or search from Explore to rebuild the feed." — acceptable but a touch dry | P3 | Style | Keep |
| E2 | Messages empty rooms | "No public rooms yet." — too bare; placeholder-grade | P2 | Copy | Replace with editorial copy |
| E3 | Profile posts empty | "No posts yet." — fine | P3 | Copy | Keep |

## Recommended patch order (matches §MANDATORY PROCESS)

1. Color token cleanup (touches the whole surface).
2. Top-right topbar + feed icon visibility (immediately answers user feedback).
3. Explore card width regression fix (highest user-visible defect).
4. Messages header dedup + composer/chat polish.
5. Profile / Boards alignment (mostly confirmation passes).
6. Post Focus floating control polish (after color-token pass to verify).
7. Empty / loading state copy polish.

## Out-of-scope

Backend, schema, recipes, tablet/desktop chrome, Main shell.
