# Aesthetic Mobile Phase 8A — Screenshot-Driven Findings

Date: 2026-06-02
Method: Playwright screenshots at 360×740 / 390×844 / 430×932 with mocked auth + verse fixtures (`tests/visual/helpers.ts`). Each screenshot was inspected from the user's viewpoint (not pixel-diff) and grouped by surface.

Baseline (pre-fix) screenshots and post-fix screenshots are both stored under `rora-frontend/tests/visual/__phase8a__/`. Filenames follow `baseline-{surface}-{viewport}.png`. Because the screenshot harness overwrites the same path on each iteration, the live files reflect the final state.

## Feed (`/verse/aesthetics/feed`)

| Severity | Observation | CSS / component cause | Fix applied | Verification |
|----------|-------------|------------------------|-------------|---------------|
| P1 | Top-right Search / Bell / X chips rendered as blank rounded squares. | (a) Glass brown tint washed the lucide stroke. (b) Chromium SVG-in-flex bug collapsed used-width to 0 because the SVG was the only flex item in the button. | Token migration + `AestheticPhoneTopbar.jsx` strokeWidth 1.6 → 2 + topbar svg rule with `width / min-width / flex: 0 0 20px` + global `svg.lucide { flex-shrink: 0 }`. | Phase 8A spec asserts `getBoundingClientRect().width ≥ 16` at all viewports. Post-fix screenshot shows all three icons. |
| P1 | EyeOff + Columns2 toggles in the feed header looked like empty chips. | Same root cause as topbar (low stroke + thin background + svg-in-flex). | strokeWidth 1.8 → 2 in JSX + lift `--av-surface-2` bg + `--av-border-soft` ring. Global svg fix covers width. | Post-fix screenshot shows both toggles. Phase 8A spec asserts visible svg width. |
| P1 | Background read brown/sepia. | `--av-glass: rgba(20,16,14,.74)`. | Neutral token redesign + inline gradient rewrites. | Phase 8A spec asserts glass R/G/B channels within 4–6 of each other. |
| P2 | Empty state copy "No posts yet. Clear filters or search from Explore..." too dry. | `AestheticPhoneFeed.jsx` static copy. | Replaced with conditional ("filter set" vs "default") copy + inline "Open Explore" CTA pill. | Post-fix screenshot shows editorial empty state. |
| P3 | At 360px, "Aesthetic Feed" title wraps to two lines. | Cormorant 2rem on a narrow viewport. | Documented; the wrap reads as editorial rather than broken. No fix. | n/a |

## Explore (`/verse/aesthetics/explore`)

| Severity | Observation | Cause | Fix | Verification |
|----------|-------------|-------|-----|---------------|
| P0 | Discovery cards collapsed into 30–40px vertical slivers; labels shown as "E.", "P.", "S." etc. | Grid `repeat(2, minmax(0, 1fr))` left the `<button>` children to their intrinsic auto width, which equaled the absolutely-positioned label width (~30px). | Grid `1fr 1fr` + card `width: 100%; min-width: 0; aspect-ratio: 4/3; min-height: 132px`. Re-pointed background gradients at `--av-surface`. | Phase 8A spec asserts each card width ≥ 110px at 360/390/430 and at least one label > 2 chars. Post-fix screenshot shows clean 2×3 grid with full labels. |
| P2 | Topbar icons same blank-chip bug as feed. | Same. | Same. | Same. |

## Messages (`/verse/aesthetics/messages`)

| Severity | Observation | Cause | Fix | Verification |
|----------|-------------|-------|-----|---------------|
| P2 | Inner header repeated "✦ AESTHETIC / Messages" already shown in topbar. | `AestheticPhoneMessages.jsx` legacy from Phase 5. | Replaced kicker with editorial italic "Inbox" + small "Rooms and direct messages" subtitle. CSS extended. | Phase 8A spec asserts no inbox-kicker text contains "aesthetic". Post-fix screenshot confirms single-pair hierarchy. |
| P2 | Pinned `main` row used a brown gradient (`rgba(36,28,18,…)` → `rgba(20,16,14,…)`). | Inline literal. | Gradient rewritten to neutral `rgba(18,18,20,…)` → `rgba(12,12,14,…)`. Gold border preserved. | Post-fix screenshot. |
| P2 | "No public rooms yet." too bare. | Static placeholder. | Replaced with editorial h4 + p. Equivalent copy added to DM empty state. | Post-fix screenshot shows neutral surface card with two-line empty state. |
| P2 | Room rows, Private Messages row OK but margin/padding tightened with token migration. | n/a | n/a | n/a |

## Room Chat Detail (#main)

| Severity | Observation | Cause | Fix | Verification |
|----------|-------------|-------|-----|---------------|
| P1 | Composer Paperclip + Send icons reported blank in user's original parking note. | The same Chromium SVG-in-flex bug — the composer is a 3-column grid but each button is an inline-flex with the svg as its only child. | Global `svg.lucide { flex-shrink: 0 }` fix carries through. | Post-fix screenshot shows attach paperclip + bone send button with arrow. Phase 8A spec asserts visible svg widths. |
| P2 | Empty room "No messages yet. Be the first to post in this room." dry. | Static copy. | Conditional "Room is quiet." / "Thread is brand new." + supporting editorial line. | Post-fix screenshot. |

## Profile / You (`/verse/aesthetics/profile`)

| Severity | Observation | Cause | Fix | Verification |
|----------|-------------|-------|-----|---------------|
| P1 | Topbar same blank-chip bug. | Same root cause. | Same global fix. | Same spec. |
| P2 | Quick rail Tracker / Activity / Boards / Settings buttons cleanly drew their icons even pre-fix — confirmation pass only. | n/a | n/a | n/a |
| P2 | Boards / Posts empty states dry. | Static copy. | Editorial h4 + p; owner-aware Posts empty copy ("Your first post lives here once you ship it from Compose."). | Post-fix screenshots (`baseline-boards-390.png`) show editorial empty surface card. |
| P3 | Banner shows the mock SVG gradient; not a UI issue. | Fixture content. | None. | n/a |

## Composer

| Severity | Observation | Cause | Fix | Verification |
|----------|-------------|-------|-----|---------------|
| P2 | Bottom tab strip (Media / Camera / Everyone / CW) icons looked faint pre-fix. | Same global stroke + svg-in-flex issue. | Same global fix. | Post-fix screenshot shows crisp 4-icon strip. |

## Post Focus

| Severity | Observation | Cause | Fix | Verification |
|----------|-------------|-------|-----|---------------|
| P1 | Floating Back / More circles reported as blank in user's parking note. | Same svg-in-flex bug + low stroke + thin chip on glassy media. | StrokeWidth 1.8 → 2.2, button size 38 → 40px, bg `rgba(0,0,0,.62)`, ring `rgba(255,255,255,.24)`, box-shadow + backdrop saturate. Global svg fix covers width. | CSS scoped + global svg rule. Not visually verifiable in mock (no feed item). P3 — real-device sweep recommended. |

## Settings / Activity / Tracker

| Severity | Observation | Cause | Fix | Verification |
|----------|-------------|-------|-----|---------------|
| P3 | Not exercised in mocked harness (route returns the feed surface under current mock). | Mock fixture limitation. | None — Phase 8A global fixes (tokens + svg-in-flex) carry through. | Recommend real-device sweep. |
