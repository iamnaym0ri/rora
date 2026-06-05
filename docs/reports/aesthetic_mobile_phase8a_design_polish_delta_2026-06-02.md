# Aesthetic Mobile Phase 8A — Design Gallery Delta

Date: 2026-06-02
Compared against: `docs/reports/aesthetic-mobile-ui-design.html` (Claude Design's Aesthetic mobile gallery — the visual source of truth).
Method: side-by-side compare of implemented screens against the gallery's editorial language. Focus on premium feel, hierarchy, mood, and gallery-aligned controls — not pixel-perfect match (the gallery is an illustration, not a Figma export).

## Surface deltas

| Surface | Gallery target | Pre-8A implementation issue | Screenshot evidence (post-fix) | Fix applied (Phase 8A) | Remaining delta |
|---------|----------------|------------------------------|-------------------------------|-------------------------|------------------|
| Topbar | Editorial italic title with peach eyebrow + visible icon trio on near-black glass | Right-side icon trio invisible against brown glass; pure black runtime root made glass + body indistinguishable | `baseline-feed-390.png` / `baseline-explore-390.png` | Neutral near-black tokens; chip-bg + heavy stroke icons; exit chip gets a resting red tint | None at 390/430. At 360 the title "Aesthetic Feed" wraps — gallery shows single-line, but the editorial italic at 1.32rem reads as intentional rather than broken. Documented as P3. |
| Feed | Single-column masonry, embedding-ranked, with subtle chip rail (vibe / search seeds) | Header actions blank; chip rail OK | `baseline-feed-390.png` | Toggle buttons visible; chip rail unchanged; empty state now has editorial copy + Open Explore CTA | None. |
| Explore | Two-up discovery grid with editorial labels and gradient covers | Cards collapsed into vertical slivers; labels truncated | `baseline-explore-{360,390,430}.png` | Force `width: 100%`; aspect-ratio 4/3; min-height 132px; neutral surface fill | None — labels read cleanly; cards proportion correctly across viewports. |
| Messages inbox | Single header pair, segment switcher, pinned-room highlight, content rows with peripheral chevron | Inner header repeated topbar's brand+title; pinned-room had a brown gradient | `baseline-messages-390.png` | Inner header is now "Inbox / Rooms and direct messages"; pinned-room gradient neutral with gold ring; empty rooms editorial | None. |
| Room chat detail | #channel header, list of message bubbles, attach + send composer | Composer buttons hard to read (no svg-in-flex collapse identified until 8A) | `baseline-room-chat-390.png` | Composer attach/send icons render; chat empty state rewritten | None. |
| Profile / You | Banner overlapped by avatar, stats row, quick rail, segment, grid | Stats / rail OK; brown tone; topbar empty | `baseline-you-390.png` / `baseline-boards-390.png` | Same color fixes; profile empty now an h4 + p with neutral surface card | None — gallery and implementation now share the same hierarchy. |
| Composer | Posting-to bar + media tile + caption + vibe tags + visibility/CW + bottom tab strip | Bottom tab strip icons appeared faint pre-8A | `baseline-composer-390.png` | Global lucide stroke + flex-shrink fix carries forward; everything legible | None. |
| Post Focus | Floating back/more circles over hero media, action bar, related strip | Floating circles read as pale on light media; back/more strokes too thin | n/a (no mocked post in fixture) | Stronger ring, deeper shadow, +0.4 strokeWidth on back/more; backdrop saturate raised | Not verified at runtime with real mock; CSS changes scoped to the affected classes and the same stroke fix covers floating SVGs. P3 — recommend manual real-device check. |

## Gallery alignment summary

- **Editorial mood**: maintained. Cormorant Garamond italic titles, peach `✦` accent, gold reserved for tracker/featured, bone for primary CTA.
- **Surface premium feel**: improved. Neutral surfaces + 14–18px radius cards land closer to the gallery's editorial quality than the previous brown-bath panels.
- **Icon clarity**: matched. Every icon-bearing button in the gallery has a visible, legible glyph at thumb-distance; Phase 8A's global lucide rule + chip-bg work brought the implementation up to that bar.
- **Empty states**: now match the gallery's "say something interesting, then point to the action" tone instead of dev-grade placeholder text.

## Items not visually verified vs gallery (out of mockable fixture)

- Post Focus action bar with real media (no feed item in `mockAuthenticatedApi`).
- Composer step transitions during a real upload.
- Activity inbox at empty + populated states.
- Tracker surface.

For these, CSS / token fixes carry forward because they are global to the runtime, and the regression spec confirms no SVG collapses and no horizontal overflow leaks. Recommend a real-device pass on a populated database to walk the full action bar / Post Focus / Tracker surfaces.
