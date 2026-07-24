# Variant Layer Phase 4A-R3A — Channel Hub Switchboard Presentation and Visual Baseline Report

**doc_key:** `variant_layer_phase_04a_r3a_opus_switchboard_presentation_implementation`
**Date:** 2026-07-21
**Executor:** Claude Code Opus 4.8 (one fresh context window)
**Phase:** R3, presentation lane A only (`R3A`)
**Predecessor status:** R0 GREEN · R1 GREEN · R2 GREEN
**Executor recommendation:** **GREEN — stop for owner/director visual review; recommend R3B only after approval.**

---

## 1. Executive verdict

R3A is complete and recommended **GREEN**. The approved **Direction A — Switchboard** design is now a production-quality, fixture-driven React presentation system living in one isolated feature directory
(`rora-frontend/src/blocks/features/channel-hub/switchboard/`, `.sbw` namespace). It consumes only the locked R1A/R1B *frontend* presentation envelopes and typed intents, calls no live service, wires no `presentationKey`/history/router, and leaves the legacy Channel Hub, `verseNav.jsx`, `Verse.jsx`, `layout.jsx`, the 144 KB legacy stylesheet, and every shared runtime owner byte-for-byte untouched.

Everything is proven against real components in a real browser through a FIXTURE-ONLY visual harness that never enters the production bundle:

- **30/30** R3A Playwright tests (component/DOM/accessibility-partial/responsive + a **zero-backend-request** isolation assertion + 16 natural-scale evidence frames).
- **27/27** pure presentation-contract tests (control-truth, no-authority-inference, typed-intent validity against the R1A validator, tombstone/no-leak, divergent adapter shape mapping, whole-catalog prop safety).
- **75/75** R1A/R1B regression floor unchanged.
- **ESLint 0/0**, **production build succeeds**, and a **bundle-isolation grep proves** `FIXTURE_ONLY_MARKER`, all harness identifiers, and even `SwitchboardShell`/`sbw-shell` are **absent** from `dist/`.

During the mandated Audit→Test→Fix→Re-Test visual pass, natural-scale screenshots caught **three real defects** the DOM/contract tests alone missed (skeleton shown for populated first-entry scenes; a CSS-Grid stretch gap on phone/tablet; stage identity coupled to wall pagination). All three were fixed and re-verified.

R3A GREEN does **not** authorize R3B. The owner/director must inspect the fixture harness and accept the presentation first (§30–§31).

---

## 2. Baseline lineage and dirty-worktree classification

- Branch: `main`. Starting `HEAD`: **`29a940c695ee466640317282e194dcf522d47e15`**.
- Required implementation/proof commits — all proven ancestors of `HEAD`:
  - R1A `2fb4214056fa6d1cd14feb3f4463a7b075f96318` ✓
  - R1B `30e0347b` ✓
  - R2 impl `a6c518a05d383e33cf05baef4c018f8bf9f7fb31` ✓
  - R2 proof `4d28342cfc075ff0c9612ae4aa4a676da843b3ac` ✓
- Pre-existing **modified** user-owned files (dirty at start; **not R3A; preserved, never staged**): `docs/designSpecs.html`, `docs/instructions.md`, `docs/parking2.md`, `docs/parking3.md`, `docs/parkingLot.md`.
- Pre-existing **untracked** reports under `docs/reports/self-verse-variant-layer/` — preserved.
- Every existing modification was classified pre-existing; no R3A change overlaps user work.

## 3. Design-spec identity/hash and sources read

- `docs/designSpecs.html` present; **1,840,487 bytes**; `sha256 = efbb04abb1d58f11b4d394b8ab42f24313c7d55e4878ea74a80451ae0a02c7bd` (working-tree copy; it is packed/escaped and "unpacks" via a bundler loader — the master-packet §5 is its authoritative fused transcription, and the palette cross-confirmed against the raw bytes: `#0a0b0e`, `#f07a4b`, IBM Plex Mono, small crisp radii, tracked mono signage).

Read completely before editing, in the mandated order: `AGENTS.md`; this R3A brief (`docs/parking3.md`); `docs/instructions.md` master packet (`variant_layer_phase_04a_channel_hub_switchboard_redesign_master_packet`, §§1–7 governing + §5 fused visual spec + implementation sequence); `designSpecs.html` (structure/palette extraction); the R0 architecture/security gate report; the R2 aggregate read-model report; the total recon packet; the security-authority pre-production + production security closure reports; and all R1A/R1B source (`contracts/{index,adapterContracts,semanticState,fixtureVocabulary,sendRetryContract}.js` + `contracts/fixtures/{index,fixtureFactory,adapterFixtures,switchboardScenes,acceptanceMatrix}.js` + the six R1B contract tests). Current repository UI truth was inventoried (§5). Conflict order applied per brief §2.3.

## 4. Authorized scope and explicit non-actions

**Done (all within R3A scope):** isolated production-quality Switchboard components; isolated namespaced CSS; a documented presentation entrypoint + prop contract; wall/stage/context/phone/empty/loading/error state components; correct inactive/deferred treatment for unsupported systems; a test-only fixture viewer using existing Vite/Playwright; deterministic scene/viewport selection; 16 natural-scale evidence frames; component/DOM/responsive/accessibility-partial tests; a design-spec trace; a production-build isolation proof; exact R3B imports/obligations; owner preview/review instructions; this report.

**Explicitly NOT done (forbidden by the brief):** no import/call of `GET /verses/:id/channel-hub/wall-summary` or any live backend/Supabase/session/presence/Resource/chat/account/Command/Config Core/moderation API; no `presentationKey`/recipe-state/flag/semantic-URL/history wiring; no edit to `verseNav.jsx`/`Verse.jsx`/`layout.jsx`/`verse-channel-hub.css`/live Channel-Hub blocks/shared Command/overlay/focus owners/template compiler/backend/package manifests; no second Command Panel; no active dock/second composer; no send idempotency/real Retry/attachments/reactions/edit-delete/mark-unread/slow-mode/mute/roles/notices; no new dependency/framework/global-token system; no fixture import from a production entrypoint; no push/deploy/flag/migration/production mutation.

## 5. Existing UI-system / reuse inventory

| Concern | Repository truth | R3A disposition |
|---|---|---|
| React | 19.1, function components + hooks | `REUSE_UNCHANGED` conventions |
| Icons | `lucide-react` 0.511 | `REUSE_UNCHANGED` (no emoji controls) |
| Fonts | `index.html` already loads **Space Grotesk + IBM Plex Sans + IBM Plex Mono** (Collection-Atlas + Showcase links) — the exact §5.12 families | `REUSE_UNCHANGED`; no font change, safe system fallbacks in tokens |
| Recipe CSS pattern | scoped root per recipe (`.rd`, `.dl`, `.ca`), `verse-*.css`, `--rora-*` design tokens | `NEW_CHANNEL_HUB_PRESENTATION` under `.sbw`, reading `--rora-accent/-bg-base` with spec fallbacks |
| Avatars/media | R2 omits avatar + media URLs; recipes fetch images | `NEW_CHANNEL_HUB_PRESENTATION` initials-only tiles (never invent user media) |
| Command launcher | one universal Self-Verse Command Panel (owned elsewhere) | `DEFER_TO_R3B`: expose a slot/callback only; no panel interior |
| Contract tests | standalone `node *.contract.mjs` | reused for pure logic |
| Visual tests | Playwright, `tests/visual`, `npm run dev` webServer | reused for the harness; new isolated root HTML entry |
| Build | Vite 6, single `index.html` input, `dist` gitignored | harness HTML is **not** a build input → naturally excluded |

**§6.1 reuse dispositions:** shared avatar/member/overlay/Command components were classified `DEFER_TO_R3B_OR_LATER` / `DO_NOT_USE` for R3A because importing them risks dragging live data hooks into an isolated presentation lane. R3A therefore builds self-contained presentation primitives that consume fixtures only; R3B re-binds real services. No shared component was moved or rewritten.

## 6. Design-spec-to-component trace (§6.2)

| designSpecs.html / master-packet §5 region | R3A owner | Acceptance rules |
|---|---|---|
| §5.3 Domain header (crest, name, presence, one Command, Exit) | `SwitchboardDomainMast.jsx` | VR-01/07/08/15 |
| §5.4 Living node wall ("THE FLOOR", room groups, previews, unread, presence, media) | `SwitchboardWall` + `RoomGroup` + `ChannelNode` | VR-02/11/14/17 |
| §5.5 Navigation/continuity (floor vs channel, resume/deep-link display state, Exit no trap) | shell `selection`/`view` state + mast Exit | VR-03 |
| §5.6 Primary stage + composer (policy masthead, message list, honest send/retry) | `SwitchboardStage` + `MessageList` + `ComposerFrame` | VR-03/16 |
| §5.7 People (membership ≠ presence, role labels display-only) | `SwitchboardPeopleView` | VR-05 |
| §5.8 Material/Reference (distinct, no signed URLs, promotion deferred) | `MaterialView` + `ReferenceView` | VR-06 |
| §5.9 Universal Command (typed deep-link only, no recipe console) | mast Command slot + `switchboardPresentationAdapter` command map | VR-07/08 |
| §5.10 Responsive recomposition | `switchboard.responsive.css` + `ChannelRibbon` + phone view state | VR-02/13 |
| §5.11 State atlas | `SwitchboardStatus` + `SwitchboardSkeleton` + floor/empty | VR-10/11 |
| §5.12 Visual/material system | `switchboard.tokens.css` + all `.css` | VR-14/15 |
| Secondary dock (§5.2) | **deferred** — reference-only; never rendered (semantic dock stays inactive) | VR-13 |

Every canonical visual region has exactly one owner; no future/deferred mock element (dock, inbox, reactions, second Command panel, fake retry, new presence source) is present in the runtime component set.

## 7. Component architecture and file tree

`rora-frontend/src/blocks/features/channel-hub/switchboard/` — 33 files, ~2,895 source lines:

```
index.js                          public barrel + documented prop contract
SwitchboardShell.jsx              orchestrator, landmarks, responsive host, context focus-return
SwitchboardDomainMast.jsx         crest/name/descriptor/presence/one Command/Exit/invite
SwitchboardWall.jsx               "THE FLOOR" nav, roving tabindex, +Channel slot
SwitchboardRoomGroup.jsx          room label, collapse (local), safe aggregate totals
SwitchboardChannelNode.jsx        node card; readable + content-free locked variants
SwitchboardChannelRibbon.jsx      compact wall recomposition (768 ribbon / phone chips)
SwitchboardStage.jsx              floor-home vs channel masthead + list + composer
SwitchboardMessageList.jsx        grouped messages + tombstones (no nested interactive)
SwitchboardComposerFrame.jsx      control-truth send; honest unavailable; NOT SENT
SwitchboardContextPane.jsx        People/Material/Reference host (pane/overlay/sheet)
SwitchboardPeopleView.jsx         membership vs active presence, role labels display-only
SwitchboardMaterialView.jsx       resource placements, promotion unavailable
SwitchboardReferenceView.jsx      pins/references distinct from resources/messages
SwitchboardStatus.jsx             stale/offline/error/denial + live regions + panel/banner
SwitchboardSkeleton.jsx           single coherent startup skeleton (no content flash)
SwitchboardControl.jsx            the control-truth boundary
switchboardBits.jsx               crest/avatar/presence-minis/ember/policy-chip/kind-glyph
switchboardViewModel.js           pure control/intent/format/http-error view model
switchboardPresentationAdapter.js pure divergent people/presence/command shape mappers
switchboard.tokens.css            palette + type + radii + focus + motion tokens
switchboard.{shell,mast,wall,stage,context,states,responsive}.css
__harness__/  {switchboard-harness entry, HarnessApp, harnessScenes, harness.css}
__tests__/    switchboardViewModel.contract.mjs
```
Plus `rora-frontend/switchboard-harness.html` (dev-only root page) and `tests/visual/switchboard-r3a.spec.ts`.

Decomposition is by real visual/responsive responsibility (no one-line filler files).

## 8. Public presentation entrypoint and prop contract

`SwitchboardShell` (documented in `index.js`) accepts **presentation envelopes + typed intent callbacks only**: `domain`, `wall` (R2 wall-summary v1 shape), `stage`, `people`/`material`/`reference` (frontend envelopes), `presence` (frontend), `selection` (initial display state), `stageIdentity` (open-channel identity when it is not on the current wall page), `network` (`initial|loading|empty|ready|stale|offline|recoverable_error|typed_denial` + optional `httpError.status`/`fallbackReason`/`generatedAt`), `composerState`, control descriptors (`commandControl`/`exitControl`/`inviteControl`/`createControl`/`ownerSetupControl`), `nowMs`, and callbacks `onIntent`/`onOpenCommand`/`onExit`.

It **never accepts or infers** raw role/permission as authority, `runtime_flags`, builder/config docs, backend models/services, session objects, Supabase clients, route objects, unbounded arrays, signed/private media URLs, or live-refresh ownership. (Whole-catalog automated proof: §22, "never leaks authority keys".)

## 9. Typed intent / control-truth boundary

- Every control renders through `SwitchboardControl` from a server-supplied descriptor: `real`/`retry` → enabled button emitting a typed intent; `permission_hidden` → renders nothing; `honestly_unavailable`/`error` → visibly inert with an explicit reason, `role="note"`, never a clickable success; `deferred`/reference-only → not a live control.
- `normalizeControl` accepts **both** vocabularies (backend `unavailable` ↔ frontend `honestly_unavailable`). An inactive descriptor can never carry an executable action (tested).
- `makeIntent(...)` emits payloads that satisfy the locked R1A `validateHubActionIntent` (tested for open_channel/profile/resource/command). Harness callbacks record intents only and return no success mutation.
- Components emit intents; they never decide whether the actor is allowed. No `actor`/`role`/fixture label is ever read to grant capability (tested).

## 10. Domain mast implementation

Crest + bounded Verse name + descriptor (intentional truncation), a viewport-appropriate room/channel context label, a real live-presence summary (dot + "N here now", non-color), **exactly one** universal Command launcher (`[data-sbw-command]`, opens the shared panel via `onOpenCommand` — no interior), an explicit global Exit (`[data-sbw-exit]`, existing verse navigation, no history trap), and an invite entry only when a real control is supplied. No duplicate Owner/Design/Add-Banner/Command controls. Status never relies on color alone.

## 11. Living wall and channel-node implementation

Room-grouped "THE FLOOR" with bounded group labels + counts + safe aggregate unread/here totals; collapse/expand as local presentation state (not persisted/wired); a paged-tail hint that never implies completeness. Readable nodes show only supplied safe data (name/kind/topic/latest-safe-line-or-tombstone/bounded author/unread ember/presence minis/optional media metadata/activity time); optional fields are **absent-by-design** when omitted (R2 omits media + avatars) — never filled with fake artwork/people/media. Private-outsider input renders a **content-free** locked placeholder (`{access,id,roomId}` only) — no name/topic/preview/count/occupancy. Empty/normal/busy/burst/dense states differentiate from real information hierarchy, not fabricated motion. Node selection emits `open_channel` only; roving-tabindex keyboard nav (Arrow/Home/End, exactly one focusable node) with accessible names carrying channel identity + unread/occupancy.

## 12. Stage / composer-frame implementation

Floor-home (first entry / no channel): calm, capable, no fabricated activity, optional owner-setup control. Channel view: policy-aware masthead (glyph/name/topic/kind/policy + posting state), People/Material/Refer toggles, bounded grouped message list with authorless tombstones and no nested interactive elements inside message text, and a composer frame whose send/attach/retry come only from supplied control truth. Read-only/posting-disabled/offline → honest unavailable composer with a reason (never a fake send). Failed send → inline **NOT SENT** with Retry honestly unavailable until R4 (no optimistic/idempotent system invented). No reactions/edit/delete/mark-unread controls (omitted).

## 13. People / Material / Reference presentation surfaces

Presentation only (R5 owns live wiring). People keeps **membership and active presence explicitly distinct** (separate "Here now" section; per-member presence label text, never color-only; role labels display-only; profile open emits a typed intent; no role/ban/delegation control). Material renders bounded resource placements (no signed URL, promotion unavailable, typed intents). Reference keeps pins/references visibly distinct from resources and messages (typed bounded targets, no prompt-based creation). The context host is contextual (never a permanent member rail): desktop docked/overlay pane, compact overlay, phone bottom sheet — with focus entry to the pane and return to the trigger, plus Escape dismissal.

## 14. Empty / loading / stale / offline / error / denial states

`SwitchboardStatus` + `SwitchboardSkeleton` cover initial-loading (one coherent skeleton, no unauthorized content flash), natural empty owner + sparse visitor, normal/busy/burst/dense, stale (explicit freshness), offline (send unavailable), recoverable error, typed denial (content-free fallback explanation), removed/restricted tombstones, read-only/posting-disabled, failed-send, and reconnect presentation. §12.1 R2 typed-error truth is mapped to calm presentational variants (400 reset · 401 auth · 403/404/409 access/recipe · 429 bounded retry · 503 unavailable) — **a 503 renders a single full-panel unavailable state and never suggests a per-card fallback.** Empty/error states are calm and non-attention-begging.

## 15. Responsive recomposition matrix

Owned by the shell's **own inline size** via CSS container queries (not JS viewport checks); component state only sets `[data-phone-view]` + `[data-context]` attributes.

| Viewport | Composition (proven) |
|---|---|
| 1440 | Full mast · docked wall · stage · contextual pane (docks when open) · one Command · no member rail |
| 1280 | Wall + stage intact · context **overlays** the stage · compact header |
| 1024 | Compact header · coherent wall/stage · context overlay · all controls reachable |
| 768 | Wall → **live ribbon** (vertical rail hidden) · stage primary · context = sheet |
| 390 | Domain bar · channel chip strip · **floor↔stage sequential** · bottom sheets · explicit Exit · no desktop rail |
| 320 | 44px critical targets · **no horizontal overflow** (asserted) · Exit/Command reachable |
| 200% zoom | Adopts phone-equivalent composition (container inline-size halves) · coherent focus order |

## 16. Visual token / style system

`switchboard.tokens.css` translates the §5.12 language into isolated `.sbw` tokens: dark-neutral layered surfaces (`bg #0a0b0e`, `wall #0c0d12`, `stage #0e1014`, `panel #13161c`, `elevated #181c24`), restrained ember accent (`--rora-accent, #f07a4b`), semantic status hues (live `#84d6a4`, gold `#dcab5e`, rose `#d0708a`, iris `#9aa0ec`, danger `#e0616e`), Space Grotesk identity / IBM Plex Sans body / tracked IBM Plex Mono signage, crisp small radii, a protected focus ring, and capped motion with `prefers-reduced-motion`. Owner design-profile tokens (`--rora-accent`, `--rora-bg-base`) are read with spec fallbacks, so R3B inherits an owner palette with no edits. Strong `.sbw` namespacing; **no global/bare selector**; nothing appended to the 144 KB legacy stylesheet.

## 17. Accessibility implementation and remaining runtime certification

Implemented (not merely documented): landmark structure (`header`/`nav`/`main`/`complementary`/`dialog`), logical headings (Verse → room → channel/stage), accessible names for icon-only controls, wall roving tabindex, visible focus ring, context focus entry + **return to trigger**, Escape dismissal, no focus trap on Exit, non-color status pairing, live-region containers (polite reconnect / assertive failure), 44px phone targets, reduced-motion, long-content/zoom safety, and honest disabled-vs-unavailable semantics. Labeled `ACCESSIBILITY_PARTIAL`: full runtime axe/keyboard/screen-reader certification is **not** claimed in R3A — it occurs after R3B integration and again in R6.

## 18. Fixture-viewer architecture and production isolation

`switchboard-harness.html` (repo-root, `noindex`) mounts `__harness__/harnessEntry.jsx` → `SwitchboardHarnessApp`, which renders the real R3A components against R1B fixtures via `harnessScenes.js`. It makes no network/API/auth call (asserted zero backend requests), shows a permanent `FIXTURE_ONLY — NOT PRODUCTION UI` watermark **outside** the product frame, exposes scene/viewport metadata outside the product UI, records emitted intents without mutation/success, supports deterministic selection via `?scene&vp&chrome`, and renders `REFERENCE_ONLY` scenes (R7 dock) as an inert note, never the shell. Because Vite's default single build input is `index.html`, the harness page is **not** a `vite build` input — proven in §24.

## 19. Natural-scale screenshot / evidence catalog

16 deterministic frames in `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r3a-evidence/` (`VISUAL_VERIFIED` presentation; `OWNER_REVIEW_REQUIRED` for fidelity sign-off):

`01-owner-normal-1440` · `02-member-busy-unread-1440` · `03-burst-dense-1440` · `04-first-entry-owner-empty-1440` · `05-private-outsider-1440` · `06-posting-disabled-1440` · `07-stale-1440` · `08-typed-503-1440` · `09-owner-normal-1280` · `10-owner-normal-1024` · `11-live-ribbon-768` · `12-phone-floor-390` · `13-phone-stage-390` · `14-small-phone-320` · `15-zoom200-equivalent` · `16-phone-people-sheet-390`.

Visual fidelity is **not** declared GREEN on DOM tests alone; owner natural-scale review is required (§31).

## 20. Comparison against `docs/designSpecs.html`

- **Matches closely:** domain-first mast; living room-grouped node wall labeled "THE FLOOR"; centered/legible primary stage with policy masthead + composer; contextual (not permanent) People/Material/Reference; dark-neutral base + ember accent + live/gold/rose/iris semantic hues; tracked mono signage; presence minis; unread embers with non-color pairing; deliberate density; desktop→tablet→phone recomposition; calm empty + honest degraded states. It reads as a whole Verse, **not** the rejected v1 lean chat feed, a Discord tri-column, or a generic dashboard.
- **Bounded adaptations (Rora architecture):** node media preview + avatars are metadata/initials only (R2 omits URLs); the wall is one aggregate read (no per-card life); presence uses the canonical `chat_active` lane; the Command launcher is a slot to the shared panel (no interior).
- **Deliberate later-phase omissions:** secondary dock (R7, reference-only), reactions/edit-delete/mark-unread/slow-mode/mute (later), inbox/notices (Phase 9), attachment promotion (deferred), real send/Retry (R4).
- **Owner-approval items:** exact ember intensity/warmth, wall node density vs whitespace, and mono signage tracking are craft calls for owner sign-off.

## 21. R1B acceptance-rule ledger

- **VR-01…VR-18** satisfied (domain-first; content-forward wall not a channel rail; one legible stage; contextual not-permanent surfaces; membership≠presence; distinct Material/Reference; single Command; no stray owner chrome; transient setup; calm empty; richness from real data; server-owned authority; no active dock; non-color status; Rora recedes; no decorative unsupported controls; nodes in one Verse; Switchboard composition — not feed/dashboard).
- **RESPONSIVE_MATRIX** implemented per §15. **CONTROL_TRUTH_LEDGER** honored per §9/§12. **ACCESSIBILITY_CONTRACT** partial per §17. **ADAPTER_SHAPE_MAP.divergent** mapped per §32. **DESIGN_SPEC_TRACE** owned per §6.

## 22. Component / DOM / responsive / visual tests

Pure contract (`switchboardViewModel.contract.mjs`, **27/27**): control-truth normalization; only real/retry active; permission_hidden hidden; deferred reference-only; inactive→no action; **no role/actor authority inference**; typed intents validate against R1A; tombstone/readable classification; deterministic formatting; divergent people/presence/command shape mapping; **whole R1B catalog → props never throws and never leaks authority keys**; selection is floor-or-exact-channel; posting-disabled → no active send; failed-send → NOT SENT + retained draft; private-outsider → content-free locked node; single real `open_command` per scene; harness references have null props; synthetic 503 has `httpError.status` + no wall.

Playwright (`switchboard-r3a.spec.ts`, **30/30**): 16 evidence frames each asserting **zero backend requests**; exactly one Command + one Exit + landmarks + no dock + one composer; one Command at phone; accessible node names with unread/occupancy; roving tabindex (one focusable, arrows move focus); posting-disabled inert composer; content-free tombstone (no preview leak); locked node with no identity; failed-send NOT SENT; context sheet focus enter + Escape return to trigger; icon-only control names; no horizontal overflow at 320; 768 ribbon (rail hidden); phone floor↔stage; dense 30-channel renders.

## 23. Exact commands / results / evidence labels

Run from `rora-frontend/`:

- `node src/blocks/features/channel-hub/switchboard/__tests__/switchboardViewModel.contract.mjs` → **27 passed, 0 failed** (`COMPONENT_VERIFIED`, `CONTRACT_VERIFIED`).
- `npx playwright test switchboard-r3a --reporter=list` → **30 passed (52.9s)** (`COMPONENT_VERIFIED`, `RESPONSIVE_VERIFIED`, `ACCESSIBILITY_PARTIAL`, `VISUAL_VERIFIED`).
- R1A/R1B floor (six `contracts/__tests__/*.contract.mjs`) → **75/75** (`FIXTURE_VERIFIED`): adapterFixtureSend 12 · semanticState 15 · contractValidity 12 · coverage 12 · determinism 12 · privacyAuthority 12.
- `npx eslint src/blocks/features/channel-hub/switchboard` → **0 problems** (`BUILD_VERIFIED`).
- `npm run build` → **✓ built in ~24s** (`BUILD_VERIFIED`); pre-existing chunk-size warning only.
- Bundle-isolation grep over `dist/` (§24) (`BUILD_VERIFIED`).

## 24. Lint / build / bundle-isolation results

Production `dist/` greps (all **count 0 / ABSENT**, required):

- `CHANNEL_HUB_SWITCHBOARD_FIXTURE_ONLY__NOT_PRODUCTION` (FIXTURE_ONLY_MARKER) → **0**
- `sbw-harness-root|SwitchboardHarnessApp|harnessScenes|buildHarnessScenes` → **0**
- `FIXTURE_ONLY — NOT PRODUCTION UI` (watermark) → **0**
- `SwitchboardShell|sbw-shell` → **0** (the R3A tree is not reachable from `src/main.jsx`, so it does not enter the bundle at all — the strongest isolation result)
- `dist/switchboard-harness.html` → **absent**

Legacy Channel Hub and every shared runtime owner remain byte/behavior untouched.

## 25. Files changed and ownership classification

**R3A-owned (all new/untracked):** the 33-file `switchboard/` tree (§7); `rora-frontend/switchboard-harness.html`; `rora-frontend/tests/visual/switchboard-r3a.spec.ts`; the 16 evidence PNGs; this report. **Pre-existing, preserved, NOT R3A:** `docs/designSpecs.html`, `docs/instructions.md`, `docs/parking2.md`, `docs/parking3.md`, `docs/parkingLot.md` (modified at start) + untracked prior reports. **Untouched:** `verseNav.jsx`, `Verse.jsx`, `layout.jsx`, `verse-channel-hub.css`, live Channel-Hub blocks, shared Command/overlay/focus owners, template compiler, all backend, package manifests/lockfiles.

## 26. Ownership ledger — no commit, no push

Per brief §3.2, R3A made **no local commit** (optional; not an exit gate) and **no push/deploy/flag/migration/production mutation**. The exact R3A-owned path ledger is §25; R3B can distinguish R3A work from pre-existing changes by that list. Nothing was staged; `git add .`/`-A`/reset/clean/checkout-discard/amend/rebase were not used.

## 27. Deviations from R0/R1/R2/master packet

No contract/schema/authority/phase-ownership decision changed. Bounded presentation deviations, each master-packet-sanctioned: (a) media preview + avatars are metadata/initials-only because R2 omits URLs (§18/§14 of the R2 report); (b) the Command launcher is a slot to the shared panel, per amendment §4.8; (c) the secondary dock is reference-only per amendment §4.3 and stays semantically inactive; (d) `stageIdentity` was added to the prop contract so the stage is independent of wall pagination (matches R2's paged wall; not a contract change).

## 28. Findings by severity

**Fixed during R3A visual review (Audit→Test→Fix→Re-Test; screenshots caught all three):**
- **F-01 (P2, correctness):** `network:"initial"` (first-entry, data present) was treated as a still-loading skeleton, so the flagship populated scenes rendered a skeleton. Fixed: skeleton only on `loading`, or `initial` **with no content**. Re-verified in `01/09/10/11/13/14/15` + the landmarks test.
- **F-02 (P2, responsive):** phone/tablet body used a 2-row CSS Grid whose `align-content:normal` **stretched** the auto rows, producing large vertical gaps. Fixed: explicit `grid-template-rows: auto minmax(0,1fr)`. Re-verified in `12`.
- **F-03 (P2, correctness):** stage identity was resolved only by finding the open channel in the wall; a stage-only or off-page channel fell back to floor (no composer). Fixed: `stageIdentity` prop (also correct for R2 pagination). Re-verified by the failed-send test now passing (30/30).

**No P0/P1** privacy/authority/production-import findings. No private leak; fixtures absent from the bundle; no client authority; legacy untouched.

## 29. Deferred-feature continuity

Unchanged and carried forward: **R4** send idempotency/optimistic/Retry/attachments/composer behavior; **R5** People/Material/Reference live wiring + Command consolidation + owner-setup mounting; **R6** full responsive + axe/keyboard/SR certification + attachment promotion; **R7** real secondary dock (semantic dock stays inactive); **Phase 8** roles/capabilities/delegation; **Phase 9** notices/inbox/mute/reactions backend; **Layout phase** Floorplan/Concourse. R3A models each honestly (absent / honestly-unavailable / reference-only), never as a live control.

## 30. Exact local preview instructions

From `rora-frontend/`: `npm run dev`, then open **`http://localhost:5173/switchboard-harness.html`**. Use the top bar's **Scene** and **Viewport** pickers, or drive deterministically with URL params: `?scene=<SCENE_ID>&vp=<1440|1280|1024|768|390|320|zoom_200>&chrome=0` (chrome=0 hides harness chrome for a clean frame; the FIXTURE_ONLY watermark remains). The harness is dev-only and never in a production build (§24).

## 31. Exact owner visual-review checklist

Recommended scene order: `01` → `02` → `03` → `04` → `05` → `06` → `07` → `08` → `09/10` → `11` → `12/13/16` → `14` → `15`. For each, judge:

1. Does it read as **one person's whole Verse** (domain-first), not generic chat/Discord/dashboard?
2. Is the **living wall** lively from real data, coherent at 30 channels, with no fabricated motion/counts?
3. Is the **stage** clearly the current focus; is the composer honest where posting is disabled/offline?
4. Are **People vs presence** clearly distinct; are Material/Reference distinct and contextual (not a permanent rail)?
5. Exactly **one Command**, an explicit **Exit**, **no** duplicate/owner chrome, **no** active dock?
6. Is the **dark-neutral + ember** identity right (accent intensity, surface warmth, mono tracking, density)?
7. Do **degraded** states (stale/offline/503/denial) feel calm and truthful, never attention-begging?
8. Does **phone/zoom** feel purpose-built, not a squeezed desktop?

Decision: **Approve** → authorize R3B · **Bounded correction** → name exact scenes/components/rules → R3A YELLOW pass → re-review · **Reject direction** → return to director.

## 32. Exact R3B component / import / prop / style handoff

- **Import:** `import { SwitchboardShell } from "src/blocks/features/channel-hub/switchboard";` (barrel also exports sub-components + `switchboardViewModel` helpers + `switchboardPresentationAdapter`). Import styles via the shell (it imports all `.sbw` CSS); never import anything under `__harness__/`, `__tests__/`, or `contracts/fixtures/` from production.
- **Props:** feed the §8 contract from live transport. `wall` = R2 `switchboardWallSummary` v1 (one request owner + one refresh owner, **no per-card polling**); map R2 typed errors → `network.httpError.status` (400/401/403/404/409/429/503) and never fall back to per-card requests.
- **Divergent adapters (R3 obligation, previewed pure in `switchboardPresentationAdapter.js`):** bind `adaptPeopleBackendToFrontend` / `adaptPresenceBackendToFrontend` / `adaptCommandBackendToFrontend` to the real People/Presence/Command backend schemas (membership stays distinct from presence; lift `presence.activeCount`; dispatch one typed intent to the existing universal Command provider — no recipe panel).
- **Wiring R3B owns (R3A deliberately did not):** `presentationKey` resolution at exactly one branch (legacy/unknown/global-kill → legacy); semantic-state precedence (authorized deep link → authorized resume → first-entry floor) via `resolveHubSemanticState`; global Exit without a Back trap; `onOpenCommand` → shared Command Panel; `onExit` → existing verse navigation; `nowMs`. Keep the active dock inactive.

## 33. Rollback / removal posture

Zero-risk. R3A is additive isolated files with no production import edge, no route, no flag, no schema, no data. Removal = delete the `switchboard/` directory, `switchboard-harness.html`, the spec, and the evidence dir. Legacy Channel Hub is unaffected because nothing references R3A yet (proven by its absence from `dist/`).

## 34. R3A gate recommendation

**GREEN — stop for owner/director visual review; recommend R3B integration only after approval.** All R3A exit-gate conditions (§21 of the brief) hold: lineage + design spec present; canonical isolated components/styles exist; the design closely matches the accepted Direction A; all required R1B states/viewports are represented; props consume only presentation envelopes + typed intents; no client authority; one Command entry and no duplicates; no active dock/unsupported system runtime-ready; the fixture viewer is test-only + deterministic; required evidence exists; component/responsive/a11y-partial/lint/build gates pass; fixture/harness identifiers are absent from the bundle; the live Channel Hub + legacy lane are untouched; R3B receives exact imports/props/styles/constraints; owner review instructions are complete; **no P0/P1 remains.** R3A GREEN does not itself authorize R3B — the owner/director must inspect and accept first.

## 35. Final gate statement

R3A GREEN — presentation implementation is ready for owner visual review; recommend R3B integration only after owner/director approval.
