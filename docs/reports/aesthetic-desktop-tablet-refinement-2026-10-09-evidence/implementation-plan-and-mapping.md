# Aesthetic Verse desktop + tablet refinement — implementation plan and phone→target mapping

Date: 2026-10-09 · Executor: Fable · Branch `fable/aesthetic-desktop-tablet-parity` · Base R2 `1605270d40847ee95a9d9c869b7c0fa3496cd683` (frontend tree `21f1ab9f43597c8418f3456e8425e307145f4cd1`)

Reference: `phone-reference-atlas.md` (same folder). Current-state inventory: `large-screen-inventory.md`.

## 1. How the three form factors are selected today (unchanged by this work)

| Band | Selector | Source |
|---|---|---|
| Phone | `(max-width: 599.98px)` → `AestheticPhoneShell` replaces the `<Routes>` tree | `src/main/mobile/useMobileViewport.js`, `src/verseNav.jsx:615-637` |
| Tablet | `(min-width: 600px) and (max-width: 1099px)` OR 600–1399px with coarse pointer / no hover → `isAestheticTablet`, `body.is-aesthetic-tablet-ui`, `.verse-surface.is-aesthetic-tablet`, bottom dock, tracker rail, center-section overrides | `src/verseNav.jsx:94-97, 603-666`, `src/main/utils/tabletMedia.js` |
| Desktop | everything else (≥1100px fine pointer, or ≥1400px) | — |

No breakpoint, media query or classification changes. A narrow tablet window that already takes the phone UI keeps it. A landscape phone (844×390) already takes the tablet branch and keeps doing so.

## 2. Scope hook (the only shared-file edit)

`src/verseNav.jsx` now computes `aestheticLargeScreen = "desktop" | "tablet" | undefined` right after `isAestheticTablet` and stamps `data-aesthetic-large` on the three runtime roots. It is `undefined` whenever `isVersePhone` is true, so the phone branch's DOM is byte-identical. Every new rule lives in `src/verses/aestheticLarge/verse-aesthetic-large.css` under `.rora-verse-runtime[data-aesthetic-large]`. The sheet is imported next to the phone sheet; it cannot match phone DOM.

Tokens are copied value-for-value from the phone root (`--av-*` → `--al-*`): palette, fonts, radii family, motion curves, blur, shadows. Layout tokens (`--al-gutter`, `--al-topbar-h`, rail widths) are the deliberate large-screen consequences.

## 3. Surface mapping

Columns: phone reference (atlas §) → current large-screen problem → desktop treatment → tablet treatment. "Same hierarchy" means the same reading order and the same control vocabulary; only arrangement and density change.

| Surface | Phone reference | Current large-screen problem | Desktop | Tablet |
|---|---|---|---|---|
| Shell background | `#020203`, ember/gold `.012–.016` radial whisper (§1.1, §9) | Flat near-black with no texture; block cards float on `#0b0b0c`-style panels with heavy borders | Same base + whisper on the runtime root; blocks become surfaces (`--al-surface`, hairline `--al-border-soft`), not cards | Same |
| Topbar | eyebrow "✦ Aesthetic" (.66rem tracked accent) + Playwrite title 1.18rem/380; 40px icon chips radius 11; exit red chip (§3.1) | Cursive 2.4rem "✨Aesthetics Verse✨" title, generic card chrome, avatar + three squares | Keep the navbar block; aesthetic-gated eyebrow + section title ("Feed", "Explore", "Post", "Profile", "Messages", "Settings") above the verse name; search becomes the "Find a vibe" pill; right cluster = 40px chips (profile avatar 36px ring, activity bell with ember badge, settings, exit red) | Same at 58px height, 36px chips |
| Feed header | kicker "A visual edit shaped by your taste" + "For you" 1.78rem, hide/compact chips, "Find a vibe" pill, context chips (§4.2) | "Explore ✦" button, centered cursive "Aesthetic Feed", + and eye squares | Same kicker/title/chips; Explore becomes the "Find a vibe" pill; Post = bone pill with label; hide/compact = 38px chips with `aria-pressed` | Same; title row at 1.5rem |
| Feed cards | 8px radius panel, on-media author/stat pills (`rgba(0,0,0,.46)`, blur 10), caption gradient from 34%, index-cycled 4/5·1/1·3/4·5/7 (§3.4, §5) | Brown-tinted card with inset image and caption block below; 25px icons | Same materials; masonry 3 columns at ≥1440, 2 at 1280; hover lifts border to `--al-border` + 120ms; focus ring ember 2px | 2 columns portrait, 3 landscape; no hover-only reveal (pills always visible as on phone) |
| Discovery rail (left) | explore discovery cards: 12px radius, gradient family, img .78, `::after` shade, active ember ring (§3.4) | Dark list rows with initials, cursive labels | Rail keeps list form (desktop has the width) but adopts the phone card material: 12px radius, thumbnail 44px, Playwrite label 1.02rem/360, active = ember border + inset ring + "Active" pill; section head = uppercase micro-label | Drawer keeps the same rows |
| Rooms + tracker (right) | inbox rows 12px radius, pinned gold edge, unread ember edge; tracker hero gold card (§3.14) | Flat card list; tracker card uses a blue-grey palette foreign to the phone | Rows take the inbox-row recipe (glyph 44px, title .96rem/600, sub .78rem); tracker widget restyled to gold hero + neutral cards | Tracker rail widget same |
| Explore (center override) | sticky search + segments, discovery grid, trending/style rails, result grid (§4.3) | Grid of hero tiles with cursive headings | Keep structure; adopt section heads (.74rem tracked), card radii, rails, shade gradients; search field 44px radius 8 glass | Same, 2-col discovery |
| Post Focus (center override) | hero + drawer: author row, caption, action bar (like/comment/share/save), vibe tags, related masonry; sheets for comments/save/actions/breakdown (§4.4) | Author header card, inset hero, two stacked panels (Activity / Breakdown) | Two-column stage: hero left (contain, `--al-panel-strong`), drawer right (author, caption, action bar, vibe tags, breakdown as a panel, comments inline); related masonry below; back/close chips | Single column as phone-like stack with the same panels; related 2-col |
| Profile (right override / expanded) | hero 148px collage + 88px avatar overlap, name 1.65rem, stats, quick rail, bone-active tabs, 3-up grid (§3.14, §4.7) | Card with banner, round pfp, tabs, media cards | Right-rail profile adopts hero/avatar-overlap/stats/tabs recipe; expanded profile = same with a wider 4-up grid | Same, 3-up grid |
| Tracker overlay | hero gold card, sticky tabs (bone-active), signal tiles, 7px gold meters, person rows (§4.9) | 850px modal with blue-grey tints | Panel materials → `--al-panel` + glass header; tabs → bone-active segments; meters gold; keep layout | Same with `calc(100vw - 48px)` width |
| Composer overlay | header eyebrow "posting to ✦ Aesthetics Verse", media stage tiles 138×184 radius 12, caption textarea 12px radius, tag chips, row buttons, glass toolbar, bone publish (§4.5) | 860px modal, three-step wizard with its own chrome | Keep the wizard; restyle header (eyebrow + Playwrite title), tiles, inputs, chips, buttons (bone primary, glass secondary) | Same |
| Activity popover | edge-to-edge rows, 6px unread dot, 44px thumb, bone request buttons (§3.14) | 670×430 popover, rows as cards | Popover panel → `--al-panel` glass, rows → phone recipe | Same (popover becomes centered sheet at tablet) |
| Messages route | inbox rows + chat detail; DM bubbles bone-for-self 18/18/18/6; rooms flat rows (§3.14, §4.6) | Chat layout with its own skin | Thread list + chat pane keep the layout; rows/bubbles/composer adopt the phone recipe | Same (tablet already uses the messages center override) |
| Settings route | horizontal tab strip, rows 8px radius, inputs `rgba(0,0,0,.28)`, dirty bar, bone Save (§4.10) | Vertical nav + settings panel in card chrome | Vertical nav keeps its place; rows/inputs/buttons adopt the phone recipe; section H2 Playwrite 1.36rem | Same |
| Overlays (generic) | sheet: 18px top radius, `.82` scrim blur 2px, grip; z 60+ (§3.8) | 560×90vh default panel, `backdrop-blur` | Modal panel → 18px radius all round, `--al-panel-strong`, sheet shadow, 220ms rise; Escape/focus already handled by Verse.jsx | Tablet modals bottom-anchor with 18px top corners (sheet feel) when narrower than 900px |
| States | `.av-phone-state` 14px radius, display h3, bone Retry; shimmer skeletons; refreshing pills (§3.11–3.13) | Mixed `feed-empty`, `aest-disc__notice`, `aprof__empty` styles | Map each to the same recipe via scoped selectors | Same |
| Tablet dock | phone tab bar: 5 tabs, icon chip 32px radius 12, active ember soft, elevated bone Compose 48px, uppercase .62rem labels (§3.2) | Icon-only `main-bottom-dock` pills borrowed from Main | — | Dock takes the tab-bar recipe: labels, ember active chip, bone Compose (OPEN_POST_MODAL), glass bar |
| Tablet FAB / tracker rail | — (phone has no rail; tracker lives under You) | Search FAB + tracker rail tab on the right edge | — | FAB/rail chips take icon-button recipe; rail widget takes the gold hero recipe |

## 4. Execution order (slices)

1. Workspace/source protection, baseline worktree + "before" matrix, atlas, inventory. ✔
2. Mapping (this file). ✔
3. Shell + topbar + background + block shells.
4. Feed header, chips, masonry cards; discovery rail; rooms + tracker widget.
5. Overlay panel materials; Post Focus; composer; activity; profile; tracker overlay; explore; messages; settings.
6. Tablet: dock, FAB, drawers, rail, section overrides, overlay sizing, touch targets.
7. Keyboard/focus/reduced-motion/zoom checks; cross-browser (Chromium, WebKit, Firefox) "after" matrix; phone guard diff.
8. Tests, lint, build, legal bindings, report, status JSON, handoff.

## 5. Rules I am holding myself to

- No edit to `src/verses/aestheticPhone/**`, `useMobileViewport.js`, `tabletMedia.js`, breakpoints, `theme.css`, `index.css`, `main.css`, shared overlay roots, fonts, icon definitions.
- JSX changes only in Aesthetic-only blocks (`grunge/*`, `aestheticDiscovery`, `aestheticTrackerCard`, overlays used only by Aesthetic) or gated on the Aesthetic large-screen context inside shared blocks (`navBarBlock` already has an Aesthetic-only branch).
- No `!important`, no bare element selectors, no `body.*` selectors in the new sheet.
- Every intent, endpoint, permission and route meaning stays as it is.

## 6. Target-only defects repaired along the way (documented in the report)

- `grunge/AestheticProfile.jsx` `ProfileEntryCard`: `safeUrl` received the raw `media` array when `mediaUrl` was absent and threw `startsWith is not a function`, unmounting the whole Verse (black screen). Media is now normalised the way the phone feed does (string / array / object / JSON string).
