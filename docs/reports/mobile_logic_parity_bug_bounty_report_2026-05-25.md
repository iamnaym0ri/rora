# Rora Mobile — Logic Parity + Bug-Bounty Report

Date: 2026-05-25
Author pass: Claude Code (mobile logic-parity + internal bug-bounty audit, after Codex stability pass)
Scope: frontend-only. No backend, API, Supabase, recipe, payload, block/region/runtime contract, or MainContext changes.

---

## 1. Summary

The 7-phase mobile rollout plus the Codex stability pass left mobile **broadly at parity** with desktop/tablet. A surface-by-surface operation audit found **one real cluster of parity gaps**, all in the **Verse Runtime / Channel Hub**, all caused by the same root: on phone (`<=640px`) the Channel Hub collapses to a single conversation column and CSS-hides the member rail (`region-right`) and the identity-strip command / design / owner controls. Nothing else fired those operations on phone, so four operations that desktop/tablet expose had **no phone access path**:

- **Member roster** (view members) — P1
- **Owner: Verse settings** (rails skin) — P1
- **Command Center** (command palette) — P2
- **Owner: Design / customize** (rails skin) — P2

All four were small, frontend-only, and reachable through **existing intents**, so they were **fixed in this pass** by adding a phone-only "MORE" section to the existing rooms+channels drawer (the established phone hub surface). No new intents, no backend, no payload/recipe change.

Every other surface (Auth, Shell, Feed, Messages, Verse Hub, Profile, Settings, Share, Overview) passed the operation audit as-is. Notably, two things that *looked* like gaps were verified to already work on phone: the **profile friend-request stack** renders in the phone header (only the duplicate inline Message button is suppressed), and **call Start/Join/End** controls render and are styled full-width on phone.

**Verdict: GREEN** (after fixes). No P0/P1 remain open. The single residual is a P3 (live call path not E2E-verified on mobile).

## 2. Methodology

- Read the real phone code branches (`if (isPhone)` / `is-phone-*` trees, `.rora-verse-runtime.is-phone`) and the phone CSS (`main.css`, `verse.css`, `verse-channel-hub.css`) for every surface, rather than judging by screenshots.
- For each desktop/tablet operation, traced whether a phone path exists, whether it calls the **real** handler/intent, whether it is role-gated, and whether it is reachable (not hidden under dock/topbar/keyboard).
- Wrote **operation/state** Playwright tests (not screenshot tests): tap a visible control, then assert route change, real API request fired, overlay open/close, role-gated show/hide, and no horizontal overflow.
- Ran the full Phase 1–7 mobile suite + Codex stability spec as the regression baseline, and the desktop Channel Hub spec to confirm desktop/tablet were untouched.

## 3. Codex stability pass baseline

Confirmed intact (re-ran `mobile-stability-refinement.spec.ts`, 6/6 passed):
top-anchored Main search, 16px no-zoom inputs, compact topbar token (≤50px), Pacifico wordmark, topbar Settings button, feed fills Y-axis with own scroll, profile background cover, inline focused-post expansion, Overview compact slot rail near top, tall overlays scroll internally, Verse Runtime never renders the Main dock.

## 4. Viewports tested

- Primary phone: **390×844**
- Phone edges: **360×740**, **430×932** (channel hub + verse runtime)
- Tablet band check: **700×900** (to prove the new drawer utilities stay hidden where the rail/strip controls still exist)
- Desktop: existing desktop viewports via `channel-hub.spec.ts` (regression)

## 5. Fixtures / mocks used

- Existing `mockAuthenticatedApi` / `mockUnauthenticatedApi`, `DEFAULT_OVERVIEW_COCKPIT`, default tablet feed/messages fixtures, pinned-workbench fixture (`helpers.ts`).
- Existing `channel-hub.fixture.json` via `channelHubPhase7Mock.ts` (`mockChannelHubApi`, `gotoChannelHub`, `VERSE_FIXTURE`).
- **Spec-local override only:** a `verses/enter` override that merges a live member roster into `verse.members` (the shape `MemberListSheet` reads). Production populates this at hydrate; the shared mock omitted it. No shared helper was mutated.
- Spec-local outsider / self profile route mocks for the friend-request and self-More-sheet assertions.

## 6. Operation inventory by surface

See the companion matrix `mobile_logic_parity_matrix_2026-05-25.md` for the full per-operation table. Surfaces covered: Auth/Login/Register/Legal · Main Shell · Feed · Messages · Verse Hub · Profile · Settings · Share/Deep-link · Overview · Verse Runtime/Channel Hub.

## 7. Desktop/tablet/mobile parity matrix summary

- Surfaces 1–9: **PASS** as-is (no code change needed; verified by reading phone branches + new operation tests).
- Surface 10 (Channel Hub): 4 operations were **MISSING** on phone → **FIXED** → now **PASS**.
- 1 **PARTIAL** (P3): live call path not E2E-mocked on mobile (controls present).

## 8. P0 findings

**None.** No auth/privacy/security/data-corruption blockers. Privacy redaction (`viewerRelation`), CSRF/axios/session, and role gates are preserved on phone. No private/owner state leaks were found (the phone member roster is read-only; owner Design/Settings are `isOwner`-gated and hidden for members).

## 9. P1 findings

1. **Channel Hub member roster had no phone access path.** Desktop/tablet show the member rail (`region-right`) or a members right-tab; on phone `region-right` is `display:none` and the drawer carried only rooms+channels, so "view members" was unreachable. **FIXED** — drawer → **Members** fires the existing read-only `OPEN_MEMBER_LIST` intent.
2. **Owner Verse settings had no phone access path (rails skin).** The strip "Owner" button (`OPEN_VERSE_SETTINGS`) is CSS-hidden on phone, and the recipe's drawer-foot owner action in the test fixture was only "+ new channel" — so an owner could not open Verse settings from the runtime on phone. **FIXED** — drawer → **Verse settings** (owner-gated) fires `OPEN_VERSE_SETTINGS`.

## 10. P2 findings

1. **Command Center unreachable on phone.** The strip command trigger is hidden on phone and there is no Cmd/Ctrl+K on touch, so the command palette (and every command routed through it) had no phone entry. **FIXED** — drawer → **Command Center** fires `OPEN_COMMAND_PANEL`.
2. **Owner Design / customize unreachable on phone (rails skin).** Strip "Design" button hidden on phone. **FIXED** — drawer → **Design** (owner-gated) fires `OPEN_DESIGN_CUSTOMIZE_SHEET`.

## 11. P3 findings

1. **Call initiation not E2E-verified on mobile.** Start/Join/End controls render in the thread header for `activeMode === "main"` and are explicitly styled full-width on phone (`main.css` phone media query), so the operation is present — but the live WebRTC path is not exercised by a mobile spec. Recommend a mocked call-state follow-up test.
2. **600–640px micro-band breakpoint nuance (pre-existing).** Region collapse and the new drawer utilities use `<=640px`, while the runtime phone chrome marker (`.rora-verse-runtime.is-phone`) uses `<=599.98px`. The drawer utilities are gated to `<=640px` precisely to match the rail's hidden breakpoint, so members/command remain reachable across the whole band; the only residual is that overlay→bottom-sheet chrome transforms apply at `<=599.98px`. Not introduced by this pass; noted for consistency.
3. **Real-device keyboard testing still deferred** (carried from Codex): iOS Safari / Android Chrome verified via Playwright viewports + injected keyboard inset only.

## 12. Fixes implemented

**`src/blocks/features/verseDrawerBlock.jsx`** — added a phone-only "MORE" section to the channel-hub drawer with entries that fire existing intents:
- Members → `OPEN_MEMBER_LIST` (everyone, read-only)
- Command Center → `OPEN_COMMAND_PANEL` (everyone)
- Design → `OPEN_DESIGN_CUSTOMIZE_SHEET` (owner-only, `isOwner`-gated)
- Verse settings → `OPEN_VERSE_SETTINGS` (owner-only)

Handler emits the intent **without** a trailing `CLOSE_OVERLAY`: each intent replaces `overlayOverride` (member list / command panel / design sheet) or navigates (settings), so the new surface supersedes the drawer. Because `emitIntent` runs synchronously, a trailing close would have torn the freshly-opened surface back down.

**`src/verse-channel-hub.css`** — `.v-drawer[data-mode="channel-hub"] .v-drawer-mobile-utilities` is `display:none` by default and `display:flex` only inside `@media (max-width: 640px)`, exactly matching the breakpoint at which `region-right` and the strip controls are hidden. Scoped to the drawer (not `.verse-surface`) because the drawer renders inside an overlay root portaled outside the surface; token usages carry fallbacks for that overlay context. Desktop/tablet (≥641px) never show these entries → no desktop/tablet change.

## 13. Gaps intentionally not fixed and why

- **Live call path E2E test (P3):** out of scope for a frontend parity pass and would need WebRTC/token mocking; controls are present. Recommended as a follow-up test, not a code change.
- **600–640px chrome-marker nuance (P3):** changing `useMobileViewport`'s `599.98px` definition would touch shared phone behavior across all Main surfaces — out of scope and risky for a 40px band that affects no real phone. Documented instead.
- **Real-device keyboard verification (P3):** requires physical devices; unchanged from Codex.

## 14. Tests added

Two operation/state specs (13 tests, no screenshots):

- `tests/visual/mobile-logic-parity-verse-runtime.spec.ts` (6 tests): phone drawer surfaces the read-only member roster with real rows; owner sees all four utilities; member sees only the shared two + no owner-only Invite in the roster; Command Center opens the command panel; owner Verse-settings routes to the settings surface; **desktop/tablet unchanged** (utilities hidden at 700px).
- `tests/visual/mobile-logic-parity-main.spec.ts` (7 tests): shell topbar actions + dock routing + inbox open/close + Settings route; feed **like fires the real interaction API** + comments composer + actions reachable; Friends Corner opens; outsider profile **friend request fires the real `/notifications` POST**; self profile More sheet exposes Account settings + Delete posts; settings toggle surfaces the pending save/discard footer; overview slot drill-in exposes the pin/default/deactivate action sheet.

## 15. Tests run / results

- New parity specs: **13 passed** (`mobile-logic-parity-verse-runtime` + `mobile-logic-parity-main`).
- Phase 1–7 mobile suite + Codex stability spec (baseline, pre-change): **84 passed**.
- Regression after change (directly affected): `mobile-channel-hub-phase7` + `mobile-verse-runtime-phase7` + `mobile-final-qa-phase7` + `mobile-stability-refinement`: **25 passed**.
- Desktop/tablet Channel Hub regression: `channel-hub.spec.ts` — **53 passed, 4 skipped** (pre-existing skips).
- `npx eslint src/blocks/features/verseDrawerBlock.jsx`: clean (spec `.ts` files are outside the eslint config by repo convention — warning only).
- `git diff --check` on changed source: clean.

## 16. Tests not run and why

- Full re-run of every Phase 1–6 Main spec after the change: the change is confined to the Verse Runtime block + channel-hub CSS, which cannot affect Main shell/feed/messages/profile/settings/overview rendering; the affected-surface regression set was run instead. The Main specs were green in the pre-change baseline (84 passed).
- Live call / WebRTC E2E: requires token + media mocking (P3 follow-up).
- Real-device iOS/Android keyboard: no physical devices (deferred, unchanged from Codex).

## 17. API changes

**None.** The fix wires only pre-existing intents (`OPEN_MEMBER_LIST`, `OPEN_COMMAND_PANEL`, `OPEN_DESIGN_CUSTOMIZE_SHEET`, `OPEN_VERSE_SETTINGS`) already handled in `verseNav.jsx`. No new endpoints; no new request shapes.

## 18. Backend changes

**None.** No routes, schema, RLS, or Supabase changes. The member roster reads the same `rawPayload.verse.members` the desktop rail uses.

## 19. Confirmation

- **No recipes changed.** No manifest/recipe/region-policy files touched.
- **No payload contracts changed.** No new payload fields; the drawer entries are hardcoded in the React block, not emitted by the compiler.
- **No backend contracts changed.**
- **Main / Verse separation preserved.** Change lives in the verse runtime block; no MainContext involvement; runtime still renders no Main dock (final-qa + new spec assert this).
- **Desktop/tablet behavior preserved.** New utilities are CSS-hidden ≥641px; `channel-hub.spec.ts` 53/53 (4 pre-existing skips), and a dedicated 700px test asserts the utilities stay hidden.
- **Codex stability fixes preserved.** `mobile-stability-refinement.spec.ts` 6/6; top search, no-zoom, Pacifico, topbar Settings, feed Y-fill, profile cover/expansion, Overview slot rail, internal overlay scroll all intact.

## 20. Final mobile parity verdict

**GREEN.**

Mobile has functional parity with desktop/tablet for all core operations tested. The only parity gaps found were the Channel Hub member roster (P1), owner Verse settings (P1), Command Center (P2), and owner Design (P2) — all on the rails-skin phone runtime — and all were fixed in this pass using existing intents with zero contract impact. Remaining items are P3 only (live call path not E2E-verified; 600–640px chrome-marker nuance; deferred real-device keyboard testing).

This is a real pass, not a vibes pass: the verdict moved to GREEN *because* the P1/P2 gaps were closed, not by relabeling them. The two operations that could have been false positives (profile friend-request, message calls) were verified in code to already work on phone rather than assumed.

## 21. Recommended next follow-ups

1. Add a mocked **call-state** mobile test (Start → active → End) to close the one PARTIAL/P3 to PASS.
2. Consider unifying the phone breakpoint: either move the runtime `.is-phone` marker to `<=640px` or document the `599.98 / 640` split as intentional, so the 600–640px band is unambiguous.
3. When recipes other than the test fixture emit different drawer-foot owner actions, spot-check that the phone "MORE" Design/Settings entries don't duplicate a recipe-emitted owner action (they currently sit in a separate section and are deduped by intent in practice).
4. Real-device iOS Safari / Android Chrome keyboard verification (still deferred from Codex).
