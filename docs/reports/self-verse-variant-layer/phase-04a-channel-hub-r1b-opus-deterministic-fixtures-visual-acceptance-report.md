# Variant Layer Phase 4A-R1B — Channel Hub Deterministic Fixtures and Visual Acceptance Atlas Report

**Date:** 2026-07-21
**Lane:** R1B (Opus) — deterministic fixtures, fixture validation, and the Switchboard visual/behavioral acceptance atlas only
**Predecessor:** R1A Codex contracts/semantic-state/rollout — GREEN at implementation commit `2fb4214056fa6d1cd14feb3f4463a7b075f96318`
**R1B implementation commit:** `30e0347b` (`test(channel-hub): R1B deterministic Switchboard fixtures + acceptance atlas`)
**Production mutation / deployment / push:** none

---

## 1. Executive verdict — GREEN

**R1B is GREEN.** The Channel Hub now has a deterministic, contract-valid, security-safe fixture system and a complete Switchboard acceptance atlas that removes ambiguity for R2 (the read model) and R3 (the canonical presentation), without building any production Switchboard, route, endpoint, query, CSS, service, or runtime branch.

Concretely, R1B delivers:

- a deterministic fixture **factory** (hash-seeded IDs/UUIDs/timestamps; no wall-clock, unseeded randomness, ambient locale, or network); [`FIXTURE_VERIFIED`, `TEST_VERIFIED`]
- **adapter fixtures** that validate against the locked R1A contracts — `wall`, `stage`, `material`, `references` are *dual-valid* (one payload satisfies both the frontend envelope and the backend Zod schema); `people`, `presence`, `command` are supplied in both the frontend-envelope shape and the backend-schema shape because those two R1A layers intentionally diverge; [`CONTRACT_VERIFIED`]
- a **47-scene canonical catalog** with stable IDs, covering every required §8 behavior, every fixture-vocabulary axis value, and every required viewport, plus 12 semantic-navigation probes driven through the real R1A resolver; [`FIXTURE_VERIFIED`, `CONTRACT_VERIFIED`]
- a **machine-readable acceptance matrix** (visual rules, responsive recomposition, control-truth ledger, accessibility contract, 1:1 design-spec trace, and R2/R3/deferred handoffs); [`VISUAL_ACCEPTANCE_LOCKED`]
- **five test suites** (48 frontend + 11 backend assertions, all green) proving determinism, contract validity, coverage, privacy/authority safety, and real-Zod/real-resolver validity; [`TEST_VERIFIED`]
- a **build-isolation proof**: the `FIXTURE_ONLY` sentinel and all fixture identifiers are absent from the production `dist` bundle. [`BUILD_VERIFIED`]

No R1A contract was modified. No fixture role/control/policy label acts as authority. No active dock, access-approval success, reaction, slow-mode, mute, role, or notice is represented as runtime-ready. The one accepted security deferral (authenticated two-private-Verse certification, R0-SEC-DEFER-01..10) is **not** R1B's responsibility and is **not** relabeled complete.

R1B recommends the director close R1 and authorize R2 against the locked R1A contracts and this fixture/acceptance atlas. R1B does not self-authorize R2.

---

## 2. Baseline branch/SHA and dirty-worktree classification

| Item | Value | Evidence |
|---|---|---|
| Branch | `main` | `SOURCE_VERIFIED` — `git branch --show-current` |
| R1A implementation SHA (immutable) | `2fb4214056fa6d1cd14feb3f4463a7b075f96318` | `SOURCE_VERIFIED` |
| Ancestor check | `2fb4214…` **is** an ancestor of HEAD | `SOURCE_VERIFIED` — `git merge-base --is-ancestor` returned success |
| HEAD at start | `8d012823` (R1A report-only commit; acceptable per brief §13) | `SOURCE_VERIFIED` |
| HEAD after R1B | `30e0347b` | `SOURCE_VERIFIED` |
| Toolchain | Node `v24.x` (repo standard) | `SOURCE_VERIFIED` |

**Pre-existing, user-owned, preserved and never staged:** `docs/instructions.md`, `docs/parking2.md`, `docs/parking3.md`, `docs/parkingLot.md` (modified); and untracked `docs/reports/self-verse-variant-layer/phase-03-final-post-deployment-confirmation.md`, `…phase-04a-channel-hub-production-security-closure-live-certification.md`, `…phase-04a-channel-hub-r0-architecture-security-gate-report.md`, `…phase-04a-channel-hub-recon-evidence/`, `…phase-04a-channel-hub-security-authority-preproduction-report.md`, `…phase-04a-channel-hub-total-recon-packet.md`.

R1B staged **only** its own 10 exact paths. No `git add .`/`git add -A`, cleanup, formatting, amend, rebase, reset, or discard touched user-owned work. The locked R1A contract modules were confirmed byte-unchanged after R1A's implementation commit. [`SOURCE_VERIFIED`]

---

## 3. Sources read and conflict order applied

Read completely before editing: `AGENTS.md`; this R1B brief (`docs/parking3.md`); the master packet `docs/instructions.md` (all three fused sub-docs — master packet, blueprint v2, corrected implementation sequence with R0–R10 exit gates); the R0 report (`…phase-04a-channel-hub-r0-architecture-security-gate-report.md`); the R1A report; and the actual R1A implementation at `2fb4214…` (all eight contract modules front and back, plus `presentationSelection.js`). The Phase 4A total recon packet was read for the fixture-relevant sections (visual anatomy §13, breakpoints §14, UI-state §15, actor matrix §16, control inventory §17, accessibility §33, error/offline §35, legacy/dead-path §36); the two Phase 4A security reports were consulted through R0's binding distillation (§7/§14/§15) plus a targeted verification of the five protected tables (`verse_chat_*`, `verse_moderation_reports`, `verse_moderation_actions`, `verse_resources`, `verse_resource_links`). [`SOURCE_VERIFIED`]

**Conflict order applied (brief §1):** (1) this R1B authorization boundary; (2) the locked R1A contract code + R1A report; (3) R0's verified architecture/security truth; (4) the master packet's corrected disposition + owner vision; (5) governing decisions + current repository truth; (6) the v2 blueprint/design spec as presentation intent; (7) older prose. Where the v2 design frame depicts future behavior (dock, inbox, reactions, roles, mute, alternate layouts), it is labeled with its owning phase and represented as reference/deferred — never as an existing capability.

---

## 4. Authorized scope and explicit non-actions

**Done (within R1B authority):** deterministic synthetic fixtures; fixture validation; visual/behavioral/responsive/accessibility/control-truth acceptance ledgers; determinism/contract/coverage/privacy tests; a backend proof against the real Zod schemas and presentation resolver; local bounded commit; this report.

**Explicit non-actions:** no production Switchboard shell, node wall, stage, context pane, domain header, phone shell, dock, composer, or CSS; no edit to `verseNav.jsx`, `Verse.jsx`, live Channel Hub blocks, router/history behavior, shared overlay behavior, current chat presentation, or runtime control rendering; no R2 wall endpoint/query/service/controller/batching/pagination/polling/cache/index/performance claim; no R3 presentation switching or live `presentationKey` consumption; no R4 idempotency/duplicate-suppression/optimistic-send/Retry/attachment/composer behavior; no R5+ People/Material/Reference/moderation/Resource/Command/dock/notice/role behavior; no second Command Panel/Config Core/chat/presence/membership/Resource/subaccount/moderation/authorization authority; no active dock; no access-approval success; no production data/identifiers/usernames/messages/media/cookies/tokens/live APIs; no new framework/Storybook/browser stack/screenshot vendor/dependency; no push/deploy/migrate/production mutation/environment-flag change. [`SOURCE_VERIFIED`, `CONTRACT_VERIFIED`]

The R1A contract modules were treated as **frozen inputs** and not modified (brief §2.3). No required approved scene needed a widened adapter or authority-bearing/sensitive field, so no YELLOW/RED contradiction arose.

---

## 5. Repository/test-harness inventory and selected approach

| Concern | Finding | Disposition |
|---|---|---|
| Frontend test convention | Plain `.mjs` ESM scripts using `node:assert/strict` + a tiny custom `test()` runner, run via `node <path>` (R1A `*.contract.mjs`). No test framework. | Reused verbatim. |
| Backend test convention | Same `.mjs`/`assert` style under `backend-logic/tests/`; both packages are `"type":"module"`. | Reused; one backend proof imports the frontend fixtures directly (cross-package ESM import verified working). |
| Existing visual harness | `rora-frontend` has Playwright (`test:visual`, `playwright.config.ts`) but it **drives the live app with login and real APIs** — which R1B is forbidden to use. No test-only *fixture viewer* harness exists. | Did **not** build/adopt a Playwright fixture viewer; see §18. |
| Production-import isolation | No production module imports `channel-hub/contracts` (`rg` found none); R1A is dormant. Fixtures under `contracts/fixtures/` are therefore unreachable from the live bundle. | Proven post-build by sentinel grep (§20). |
| Frontend Zod | Frontend has no `zod` dependency; R1A frontend validators are dependency-free. | Fixtures import only R1A frontend contracts; the backend proof uses backend `zod`. |

**Selected approach (brief §6 "Preferred"):** pure fixture modules + a machine-readable acceptance manifest + contract/determinism/privacy tests, with the human-readable atlas embedded in this report. No visual harness was forced (brief §14: "The absence of a screenshot harness is not a failure if the acceptance oracle is complete and testable"). Pixel baselines are explicitly deferred to R3 when production components exist. [`SOURCE_VERIFIED`]

---

## 6. Exact R1A imports consumed

Frontend (from `rora-frontend/src/blocks/features/channel-hub/contracts/`):

- `adapterContracts.js` — `HUB_ADAPTER_KIND`, `HUB_ACTION_INTENT`, `HUB_CONTROL_TRUTH`, `validateHubAdapterEnvelope`, `validateHubActionIntent`, `validateHubControlDescriptor`.
- `fixtureVocabulary.js` — `HUB_FIXTURE_VOCABULARY_VERSION`, `HUB_FIXTURE_VOCABULARY`, `HUB_DENSE_FIXTURE_MINIMUMS`, `validateHubFixtureDescriptor`.
- `semanticState.js` — `HUB_VIEW`, `HUB_FALLBACK_REASON`, `createHubFloorState`, `resolveHubSemanticState`, `transitionHubTarget`, `validateHubSemanticState`, `decideHubHistoryTransition`.
- `sendRetryContract.js` — `HUB_SEND_CONTRACT_VERSION`, `HUB_SEND_STATUS`, `createHubSendAction`, `validateHubSendAction`, `retryHubSendAction`, `discardHubSendAction`.

Backend (from `backend-logic/verseArch/channelHub/`), consumed only by the R1B backend proof:

- `contracts/switchboardAdapterSchemas.js` — `SWITCHBOARD_CONTROL_TRUTH`, `SWITCHBOARD_ACTION_INTENT`, the seven adapter Zod schemas, `parseSwitchboardAdapter`.
- `contracts/sendIdempotencySchemas.js` — request + receipt schemas.
- `presentationSelection.js` — `resolveChannelHubPresentation`, `CHANNEL_HUB_PRESENTATION`, `CHANNEL_HUB_PERSISTED_PRESENTATION`.

Enum strings are consumed by import, not re-typed, wherever a frontend import exists. Backend wire enums (which the frontend cannot import without pulling in `zod`) are mirrored in `adapterFixtures.js` as `BACKEND_CONTROL_TRUTH`/`BACKEND_ACTION_INTENT` and **drift-guarded** by the backend proof, which asserts they equal the real Zod enums. [`CONTRACT_VERIFIED`]

---

## 7. Fixture architecture and determinism rules

Files (all new, test/design-evidence only, never in a production import chain):

```
rora-frontend/src/blocks/features/channel-hub/contracts/fixtures/
  fixtureFactory.js      deterministic primitives, ids, synthetic pools, isolation helpers
  adapterFixtures.js     adapter-shape builders (FE + BE), controls, intents, send/receipt
  switchboardScenes.js   47-scene canonical catalog + semantic-nav probes
  acceptanceMatrix.js    machine-readable acceptance oracle + handoff ledgers
  index.js               barrel
rora-frontend/src/blocks/features/channel-hub/contracts/__tests__/
  switchboardFixtureDeterminism.contract.mjs
  switchboardFixtureContractValidity.contract.mjs
  switchboardFixtureCoverage.contract.mjs
  switchboardFixturePrivacyAuthority.contract.mjs
backend-logic/tests/
  channelHubR1bFixtureBackendSchemaProof.mjs
```

**Determinism law (enforced by the determinism suite, which statically scans the source with comments stripped):** no `Date.now(`, `Math.random(`, `new Date()`, `toLocaleString`, `Intl`, or `performance.now`. Every value derives purely from its coordinate seed via FNV-1a hashing, so output cannot depend on call order or wall-clock time.

- **Structural IDs are index-based** (`verseId = 40001 + sceneIndex`; room/channel/subaccount/resource/reference IDs namespaced by position) — guaranteed unique within a scene and stable across rebuilds; verse IDs span 40001–40047.
- **Content is hash-derived** — varied but reproducible synthetic names/text.
- **UUIDs** are RFC-4122 v4-shaped (version nibble `4`, variant `8`), satisfying both the R1A frontend UUID regex and `z.string().uuid()`.
- **Timestamps** derive from the fixed epoch `2026-01-01T00:00:00.000Z` (`Date.UTC`, a pure function) via `new Date(ms).toISOString()` (locale-independent `…Z`).
- **Scenario metadata is separated from adapter data.** The 9-axis descriptor (`fixtureOnly`, `responsive`, `presentation`, `actor`, `controlTruth`, …) never enters an adapter payload — the R1A validator bans `fixtureonly`/`responsive`/`presentation` as authority keys, and the privacy suite asserts the separation.
- **Immutability/isolation:** the built catalog is deeply frozen; builders are pure and return fresh values; action handlers are spies (`createActionRecorder`) kept out of serializable data and returning `{ ok: false }` (never a real effect). [`FIXTURE_VERIFIED`, `TEST_VERIFIED`]

---

## 8. Fixture primitive inventory

**Factory (`fixtureFactory.js`):** `hash32`, `unitFloat`, `intIn`, `pick`; `stableUuid`, `stableTimestamp`, `stableCursor`, `createFixtureClock`; synthetic pools + pickers for verse/room/channel/kind/member/safe-text/topic/resource/reference names and `longSyntheticName|Preview|Message` (bounded to schema caps); `deepFreeze`, `deepClone`, `createActionRecorder`, `createIdSpace`; constants `FIXTURE_ONLY`, `FIXTURE_ONLY_MARKER` (build-isolation sentinel), `FIXTURE_WATERMARK`, `FIXTURE_EPOCH_MS`.

**Adapter primitives (`adapterFixtures.js`):** `memberMini` (id + synthetic name, **no URL**), `safeLatest`, `boundedPresence` (≤12 minis), `safeMediaPreview` (kind/resourceId/mediaType — **no signed/raw URL**), `buildReadableChannel`, `buildLockedChannel` (content-free `{access,id,roomId}`), plus adapter builders (§10) and typed-intent/control/send/receipt builders. URL fields (`avatarUrl`, `safePreviewUrl`) are omitted everywhere by design — media is metadata-only.

---

## 9. Canonical scenario catalog with stable IDs

47 scenes: core 13, policy 6, content 6, network 6, context 5, presentation 4, responsive 6, deferred 1 (reference-only). Adapter coverage: `wall` 23, `stage` 13, `people` FE 2 / BE 5, `presence` FE 1 / BE 4, `material` 5, `references` 2, `command` FE 1 / BE 2; 12 semantic-nav probes; 1 failed-send + receipt scene. Full catalog is `buildSceneCatalog()`.

**Core (§8.1) + navigation/history:**

| Scene ID | Behavior |
|---|---|
| `SB-CORE-OWNER-NORMAL-1440` | Canonical owner/normal/populated overview: mast, wall, one stage, contextual People/Material/Reference, single Command; retry honestly unavailable. |
| `SB-CORE-MEMBER-BUSY-UNREAD-1440` | Concurrent activity + unread variation, non-color pairing, bounded presence — no fake urgency. |
| `SB-CORE-BURST-1440` | Liveliest lively (non-dense) state from real fixture activity. |
| `SB-CORE-BURST-DENSE-1440` | Density stress: 30 channels across 6 rooms (declared R2 scale 30/500/200), bounded payloads, media hints, ≤12 member minis. |
| `SB-CORE-FIRST-ENTRY-OWNER-EMPTY` | Calm empty floor + truthful owner setup; no fabricated members/messages. |
| `SB-CORE-FIRST-ENTRY-VISITOR-SPARSE` | Domain-as-a-whole; no owner-only setup; no attention-begging copy. |
| `SB-CORE-RETURNING-MEMBER-RESUME` | Authorized resume → last channel (entry `resume`). |
| `SB-CORE-AUTHORIZED-DEEP-LINK` | Deep link wins over resume (entry `deep_link`). |
| `SB-CORE-INVALID-ARCHIVED-FALLBACK` | Archived target → first-entry floor, reason `archived_target`. |
| `SB-CORE-CROSS-VERSE-FALLBACK` | Cross-Verse target → floor, reason `cross_verse_target`, no foreign leak. |
| `SB-NAV-INVALID-ID-FALLBACK` | Malformed URL id → floor, reason `invalid_id`. |
| `SB-NAV-HISTORY-BACK` | Back = no write, `trapBack:false`, `allowGlobalExit:true`. |
| `SB-NAV-HISTORY-FORWARD` | Channel switch = `push`, no trap. |

**Policy/privacy (§8.2):** `SB-POLICY-PRIVATE-MEMBER`, `SB-POLICY-PRIVATE-OUTSIDER` (omit + content-free locked placeholder), `SB-POLICY-POSTING-DISABLED-READONLY`, `SB-POLICY-TYPED-DENIAL`, `SB-POLICY-INACTIVE-MEMBER`, `SB-POLICY-ARCHIVED-CHANNEL`.

**Content stress (§8.3):** `SB-CONTENT-LONG-NAMES`, `SB-CONTENT-LONG-MESSAGE`, `SB-CONTENT-ATTACHMENT-MEDIA`, `SB-CONTENT-LINK`, `SB-CONTENT-REMOVED-RESTRICTED` (authorless tombstone), `SB-CONTENT-MIXED-CHANNELS`.

**Network/failure (§8.4):** `SB-NET-INITIAL-LOADING`, `SB-NET-STALE`, `SB-NET-OFFLINE`, `SB-NET-RECOVERABLE-ERROR`, `SB-NET-FAILED-SEND` (R4 contract only; retry reuses action key, stays deferred), `SB-NET-RECONNECT`.

**Context surfaces (§8.5):** `SB-CTX-PEOPLE`, `SB-CTX-MATERIAL`, `SB-CTX-REFERENCE`, `SB-CTX-COMMAND-HANDOFF`, `SB-CTX-OWNER-CONTRAST` (owner REAL vs member PERMISSION_HIDDEN — proving labels are not authority).

**Presentation fallback (§8.6):** `SB-PRES-LEGACY-OFF`, `SB-PRES-UNKNOWN-VALUE`, `SB-PRES-GLOBAL-KILL`, `SB-PRES-SWITCHBOARD-ON` — each carries the resolved key expectation, verified against the real resolver.

**Responsive (§10):** `SB-RESP-1280-COMPACT`, `SB-RESP-1024-TABLET`, `SB-RESP-768-RIBBON`, `SB-RESP-390-PHONE`, `SB-RESP-320-SMALL`, `SB-RESP-ZOOM-200`.

**Deferred (§8.7):** `SB-DEFERRED-R7-DOCK-REFERENCE` — `reference:true`, builds **zero** runtime adapters, carries only a labeled note. The same deferral treatment applies to access approval, reactions, slow mode, mute, roles/capabilities, notices/inbox, and alternate layouts (control-truth ledger §16 and deferred ledger §27).

---

## 10. Adapter/schema validation ledger — and the shape-divergence finding

The R1A frontend presentation-envelope and the R1A backend Zod producer schema **agree** for four adapter families and **intentionally diverge** for three. This is the single most important R2/R3 clarification R1B produces; it is not a contradiction (both layers can represent every scene) and requires **no** R1A change.

| Adapter | FE envelope (`validateHubAdapterEnvelope`) | BE Zod schema | R1B fixture strategy |
|---|---|---|---|
| `wall` | requires `rooms[]`, bounds, no authority keys, locked-node content-free | strict full room/channel shape | **dual-valid** one payload |
| `stage` | requires `roomId`,`channelId`,`messages[]` | strict messages ≤100 + controls ≤24 | **dual-valid** one payload |
| `material` | requires `resources[]` | strict resource items + optional controls | **dual-valid** one payload |
| `references` | requires `references[]` | strict reference items + typed targets | **dual-valid** one payload |
| `people` | flat `{ members:[{subaccountId,role,membershipState,presenceState}] }` | nested `{ membership:{count,members(+role)}, activePresence }` | **two shapes** (`peopleFrontend` / `peopleBackend`) |
| `presence` | top-level `activeCount` | nested `presence:{activeCount,…}` + `source:'chat_active'` | **two shapes** (`presenceFrontend` / `presenceBackend`) |
| `command` | top-level `action:{intent,target}` | `provider:'universal_command', commands:[{id,label,intent}]` | **two shapes** (`commandFrontend` / `commandBackend`) |

Two further layer divergences, mapped and drift-guarded:

- **Control-truth:** frontend `honestly_unavailable` ⇔ backend `unavailable` (`CONTROL_TRUTH_LAYER_MAP`).
- **Intents:** frontend `open_profile`/`report_target` ⇔ backend `open_member_profile`/`report_content`; backend additionally has `jump_message`, `pin_content`, `create_channel` (frontend intent set is narrower).

Validation results (all green): every frontend adapter fixture passes `validateHubAdapterEnvelope`; every dual-valid and backend-shape fixture parses via its Zod schema and via `parseSwitchboardAdapter`; malformed/authority-bearing/unbounded/wrong-version/leaky-locked payloads are rejected by both layers; send action fixtures validate against `validateHubSendAction` and `channelHubSendIdempotencyRequestSchema`; receipts honor created/duplicate/failed invariants; enum-drift guard passes. [`CONTRACT_VERIFIED`, `TEST_VERIFIED`]

---

## 11. Complete vocabulary-axis coverage ledger

Every value of every R1A `HUB_FIXTURE_VOCABULARY` axis is represented by **scene descriptors alone** (verified), and independently by `axisCoverageDescriptors()` as a guaranteed backstop.

| Axis | Values | Representative scenes |
|---|---|---|
| load (5) | empty, normal, busy, burst, dense | FIRST-ENTRY-*, OWNER-NORMAL, MEMBER-BUSY/MIXED, BURST-1440, BURST-DENSE |
| content (6) | long_names, long_messages, link, attachment, removed_item, restricted_item | CONTENT-*, PRIVATE-OUTSIDER, TYPED-DENIAL |
| actor (7) | owner, moderator, member, visitor, outsider, denied, inactive | OWNER-NORMAL, MIXED-CHANNELS, (default), VISITOR-SPARSE, PRIVATE-OUTSIDER, TYPED-DENIAL, INACTIVE-MEMBER |
| channel (6) | readable, private_member, private_outsider, archived, posting_disabled, read_only | (default), PRIVATE-MEMBER, PRIVATE-OUTSIDER, ARCHIVED-CHANNEL, POSTING-DISABLED, REMOVED-RESTRICTED |
| network (7) | initial, loading, empty, stale, offline, recoverable_error, typed_denial | (default), NET-INITIAL-LOADING, FIRST-ENTRY-OWNER-EMPTY, NET-STALE, NET-OFFLINE, NET-RECOVERABLE-ERROR, denial scenes |
| navigation (8) | first, resume, valid_deep_link, invalid_id, cross_verse_id, archived_target, back, forward | FIRST, RETURNING-MEMBER, DEEP-LINK, NAV-INVALID-ID, CROSS-VERSE, ARCHIVED, HISTORY-BACK, HISTORY-FORWARD |
| controlTruth (6) | real, permission_hidden, honestly_unavailable, deferred, retry, error | (default), PRIVATE-OUTSIDER, POSTING-DISABLED/OFFLINE, DEFERRED-DOCK, NET-FAILED-SEND, NET-RECOVERABLE-ERROR |
| responsive (7) | 1440, 1280, 1024, 768, 390, 320, zoom_200 | OWNER-NORMAL + RESP-* scenes |
| presentation (4) | legacy_off, switchboard_on, unknown_value, global_kill | PRES-* scenes |

Dense minimums (30 channels / 500 messages / 200 members) are declared by the dense descriptor's `scale`; the wall payload demonstrates 30 channels within the schema caps, while 500/200 are the R2 stress target documented in the handoff. [`FIXTURE_VERIFIED`, `TEST_VERIFIED`]

---

## 12. Privacy and authority-negative ledger

Automated assertions (all green) prove: no runtime payload contains a banned authority key, raw `runtime_flags`, or any real URL/email/domain/cookie/token/secret (regex scan over all adapter/control/send/receipt strings); scenario-metadata keys never appear inside an adapter; inserting `{fixtureOnly, responsive, presentation}` into an adapter yields exactly three `authority_field_forbidden` issues; private-outsider locked nodes expose only `{access,id,roomId}` and a leaky locked node is rejected by both the frontend envelope and strict Zod; inaccessible channels may be omitted without breaking the schema; action handlers are spies that never mutate fixtures or claim success; access approval is never modeled as a supported success; no active dock is representable and the dock scene is reference-only; serialization is bounded (<600 KB) and deterministic. No production IDs, usernames, messages, media, cookies, or tokens are used anywhere. [`TEST_VERIFIED`, `CONTRACT_VERIFIED`]

---

## 13. Visual acceptance atlas

18 canonical composition/design-language rules (`VISUAL_ACCEPTANCE_RULES`, VR-01…VR-18) lock the approved Switchboard direction and the failures the oracle must reject. Highlights:

- **VR-01/03/04/05/07** — domain identity established before generic-chat chrome; one legible primary stage; contextual (not permanent-dashboard) People/Material/Reference; People is presence-aware not a permanent member rail; exactly one universal Command launcher.
- **VR-02/17/18** — the node wall communicates simultaneous life **without** a Discord server-rail + channel-rail + member-rail anatomy; channel cards remain nodes in one Verse; not a feed-with-cards or admin dashboard.
- **VR-08/09/15/16** — no stray permanent Design/Owner/Add-Banner controls; setup guidance is transient; Rora's shell recedes; no unsupported control added to look capable.
- **VR-10/11** — empty stays calm/truthful; busy/burst richness comes from real data, never fabricated motion/counts.
- **VR-12/13/14** — no fixture-local config/permission authority; no active dock before R7; status is never color-only.

The oracle explicitly **rejects** (§9.2): Discord tri-rail anatomy, feed-with-cards, admin-dashboard resemblance, empty chrome that reads unfinished, all-panels-always, cards that fracture the Verse into mini-apps, color-only status, decorative complexity, elevating Rora's shell above the domain, and unsupported controls. Each design-spec section maps to rules + scenes in `DESIGN_SPEC_TRACE` (§17). [`VISUAL_ACCEPTANCE_LOCKED`]

---

## 14. Responsive recomposition matrix

`RESPONSIVE_MATRIX` records, per required viewport, the target behavior and where each of the 10 semantic slots (`domainIdentity, navigationWall, wallSummary, stage, composer, people, material, reference, commandEntry, exit`) goes. The matrix distinguishes six dispositions so a missing slot is never ambiguous: `absent_unauthorized`, `omitted_inaccessible`, `moved_responsive`, `hidden_phase`, `unavailable_no_effect`, `deferred_product`.

| Viewport | Target behavior (summary) |
|---|---|
| 1440 | Full composition; docked wall + stage + eligible contextual pane; no permanent member rail; one launcher. |
| 1280 | Context pane overlays (does not compress stage); identity + wall legible. |
| 1024 | Compact header; coherent wall/stage; no inaccessible control from width. |
| 768 | Wall → live ribbon; stage primary; context → overlays/sheets. |
| 390 | Domain bar + channel chip strip + floor/home + channel stage + bottom sheets; explicit Exit; no desktop rail. |
| 320 | All critical actions reachable at 44px; long content safe; no horizontal overflow; Exit/nav not clipped. |
| 200% zoom | Phone-equivalent composition; coherent keyboard/focus order. |

A slot may move (sheet/overlay/ribbon/chip/sequential screen) but may not silently vanish unless the contract marks it permission-hidden, inaccessible, phase-hidden, unavailable, or deferred. [`VISUAL_ACCEPTANCE_LOCKED`]

---

## 15. Control-truth ledger

Every classified interaction carries one of the six R1B classes (`REAL_EXISTING_AUTHORITY`, `REAL_LATER_ADAPTER`, `PERMISSION_HIDDEN`, `HONESTLY_UNAVAILABLE`, `DEFERRED_PRODUCT_CONTRACT`, `REFERENCE_ONLY`), grounded in R0 §6/§7, with a phase owner and the exact fixture representation (`CONTROL_TRUTH_LEDGER`, 31 rows). Key rows:

| Control | Class | Phase | Fixture representation |
|---|---|---|---|
| select/open channel, send, reply, mark read, pin/reference, open profile, presence, open/attach Resource, invite, report, create/edit channel, access request, owner setup, visual edit | `REAL_LATER_ADAPTER` | R2–R5 | REAL control/intent; authority exists, Switchboard adapter later |
| search/Command, universal Command, Exit Verse | `REAL_EXISTING_AUTHORITY` | R3/R5 | single universal host; `allowGlobalExit:true`, `trapBack:false` |
| retry, mark unread, promote attachment, reorder, access approval, reactions, edit/delete msg, slow mode | `HONESTLY_UNAVAILABLE` | R4/R6/later | inactive control + reason; never a fake success callback |
| active dock, mute, roles/capabilities, notices/inbox | `DEFERRED_PRODUCT_CONTRACT` | R7/Phase 8/9 | omitted or reference-only |

Fixtures may record an intent in a spy but never mutate data to claim a real action succeeded; deferred actions are never modeled as successful callbacks. Owner-vs-member contrast (`SB-CTX-OWNER-CONTRAST`) proves a role label is scenario metadata, not permission: the same control is REAL for the owner and PERMISSION_HIDDEN for the member. [`VISUAL_ACCEPTANCE_LOCKED`, `CONTRACT_VERIFIED`]

---

## 16. Accessibility acceptance contract

`ACCESSIBILITY_CONTRACT` locks the oracle for R3/R6 (not runtime-certified in R1B): semantic landmarks (header/nav/main/complementary/dialog + global Exit); logical heading hierarchy; keyboard reachability for every REAL control; roving tabindex for wall/channel navigation; focus return for overlays/sheets/profiles/Command; accessible names carrying channel identity + unread/occupancy (not glyph-only); **non-color pairing** for unread/presence/private/role/stale/offline/denial/failed-send; polite live regions (new-message, reconnect) and assertive (send failure, blocking error); no nested interactive controls in message content; 44px touch targets; reduced-motion immediate; 200% zoom phone-equivalent; long-content/text-resize safety; and screen-reader journey scripts for first entry, resume, channel change, denial fallback, context open/close, and Exit. This is a **locked acceptance requirement**, explicitly not a passed runtime certification. [`VISUAL_ACCEPTANCE_LOCKED`]

---

## 17. Design-spec correction/alignment ledger

`DESIGN_SPEC_TRACE` maps each master-packet §5 section (§5.1 promise … §5.16 inspector axes) to acceptance rules + scenes + a correction note. Corrections that preserve visual intent while adopting corrected system ownership:

- Dock (§5.2) → reserved-inactive only, R7 (`SB-DEFERRED-R7-DOCK-REFERENCE`).
- Inbox/notices (§5.3) → omitted (no real source; Phase 9).
- Living wall (§5.4) → one aggregate read in R2; no per-card pollers.
- Navigation (§5.5) → popstate seal removed, global Exit retained, URL is IDs only.
- Stage (§5.6) → reactions/edit/delete absent; retry honestly unavailable until R4.
- People (§5.7) → membership ≠ live presence; role labels display-only; delegation Phase 8.
- Material (§5.8) → attachment promotion unavailable; pins/references distinct from Resources.
- Command (§5.9) → reuse existing panel; typed deep links only; no recipe console.
- Responsive (§5.10) → phone is not a collapsed desktop; no split dock on phone.
- Visual system (§5.12) → owner expression only through Config Core design-profile.

R1B-specific alignment note (new): the adapter shape divergence and the control-truth/intent layer maps (§10) are the concrete R3 adaptation obligations. [`SOURCE_VERIFIED`, `CONTRACT_VERIFIED`]

---

## 18. Optional visual harness — reason not created

A Playwright harness exists in `rora-frontend`, but it drives the **live application with login and real APIs**, which R1B is forbidden to use (no production data/API, no new bundle import, no public test route). No test-only *fixture viewer* harness exists, and the brief (§14) forbids installing/inventing one and states that the absence of a screenshot harness is not a failure when the acceptance oracle is complete and testable. R1B therefore produced the machine-readable acceptance matrix + embedded human-readable atlas as the gate. **R3 pixel-baseline binding instructions:** once R3 builds the production Switchboard components, bind visual/Playwright baselines per `scene ID × viewport` using this catalog's stable IDs and `REQUIRED_VIEWPORTS`; the fixtures feed those components deterministic props, and the atlas rules become the visual-diff acceptance criteria. [`SOURCE_VERIFIED`, `UNVERIFIED` for future pixel fidelity]

---

## 19. Tests — exact commands, working directories, results, evidence

All commands run from `/home/iamnaym0ri/projects/rora`.

### R1B fixture/acceptance suites

| Command | Result | Evidence |
|---|---|---|
| `node rora-frontend/src/blocks/features/channel-hub/contracts/__tests__/switchboardFixtureDeterminism.contract.mjs` | PASS — 12/12 | `TEST_VERIFIED`, `FIXTURE_VERIFIED` |
| `node …/__tests__/switchboardFixtureContractValidity.contract.mjs` | PASS — 12/12 | `TEST_VERIFIED`, `CONTRACT_VERIFIED` |
| `node …/__tests__/switchboardFixtureCoverage.contract.mjs` | PASS — 12/12 | `TEST_VERIFIED` |
| `node …/__tests__/switchboardFixturePrivacyAuthority.contract.mjs` | PASS — 12/12 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubR1bFixtureBackendSchemaProof.mjs` | PASS — 11/11 | `TEST_VERIFIED`, `CONTRACT_VERIFIED` |

### R1A regression floor (§15.5)

| Command | Result | Evidence |
|---|---|---|
| `node …/__tests__/semanticState.contract.mjs` | PASS — 15/15 | `TEST_VERIFIED` |
| `node …/__tests__/adapterFixtureSend.contract.mjs` | PASS — 12/12 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubPresentationSelectionContract.mjs` | PASS — 17/17 | `TEST_VERIFIED` |
| `node backend-logic/tests/channelHubSwitchboardAdapterSchemasContract.mjs` | PASS — 14/14 | `TEST_VERIFIED` |
| `node --check backend-logic/tests/channelHubR1bFixtureBackendSchemaProof.mjs` | PASS (syntax) | `TEST_VERIFIED` |

**R1A CAS PostgreSQL proof (`channelHubPresentationCasPgProof.mjs`, 5/5):** cited immutable per brief §15.5. R1B added no backend service/model/schema/CAS code and imports only the pure presentation resolver + Zod schemas; nothing R1B added can affect the CAS assumptions, so it was not rerun. [`INFERRED` non-impact; R1A result `DB_PROOF_VERIFIED`]

Fixture imports reach only the pure R1A contract modules (no shared runtime/service/DB code), so no broader Channel Hub runtime/security contract was in scope for regression.

---

## 20. Build/lint result and production-import isolation proof

| Gate / working directory | Result | Evidence |
|---|---|---|
| `./node_modules/.bin/eslint …/fixtures/*.js …/__tests__/switchboard*.contract.mjs` / `rora-frontend` | PASS — no output | `TEST_VERIFIED` |
| `npm run build` / `rora-frontend` | PASS — `✓ built in ~22s`; only the pre-existing chunk-size + CSS-comment warnings (R1A/R0 baseline debt), none from R1B modules | `BUILD_VERIFIED` |
| `grep -rl CHANNEL_HUB_SWITCHBOARD_FIXTURE_ONLY__NOT_PRODUCTION dist` | **absent** | `BUILD_VERIFIED` — fixtures did not enter the bundle |
| `grep -rl "switchboardScenes\|acceptanceMatrix\|SB-CORE-OWNER-NORMAL" dist` | **absent** | `BUILD_VERIFIED` — no fixture identifiers bundled |

The isolation proof is the concrete evidence that the fixture modules are test/design-only and cannot ship into production runtime imports. [`BUILD_VERIFIED`]

---

## 21. Files changed and ownership classification

R1B-owned, all new (implementation commit `30e0347b`):

- `rora-frontend/src/blocks/features/channel-hub/contracts/fixtures/{fixtureFactory,adapterFixtures,switchboardScenes,acceptanceMatrix,index}.js`
- `rora-frontend/src/blocks/features/channel-hub/contracts/__tests__/switchboardFixture{Determinism,ContractValidity,Coverage,PrivacyAuthority}.contract.mjs`
- `backend-logic/tests/channelHubR1bFixtureBackendSchemaProof.mjs`
- This report (separate, not in the implementation commit).

No R1A contract module, `verseNav.jsx`, `Verse.jsx`, live Channel Hub block, live CSS, backend service/model/route, or shared Command/Config-Core/Resource/presence/subaccount system was touched. No package script or manifest changed (tests run directly via `node`). User-owned docs/reports remain untouched. [`SOURCE_VERIFIED`]

---

## 22. Local commit ledger and no-push statement

- `30e0347b` — `test(channel-hub): R1B deterministic Switchboard fixtures + acceptance atlas` — the 10 explicitly staged R1B paths; `git diff --cached --check` clean; no pre-existing file captured.
- This report is isolated for an optional report-only commit; its own SHA is intentionally not self-embedded.
- No commit was amended/squashed/rebased. **No branch or commit was pushed. No deploy, migration, production mutation, or environment-flag change occurred.** Committed on `main` to preserve the R1A→R1B lineage that R2 will build on, matching the R0/R1A pattern of local main commits. [`SOURCE_VERIFIED`]

---

## 23. Deviations from the master packet / R1A

No authority or scope deviation. Bounded, in-boundary choices:

- Chose the "Preferred" pure-fixture + machine-readable-manifest + embedded-atlas approach (brief §6) and declined a Playwright fixture viewer because no non-production fixture-viewer harness exists (§18).
- Represented `people`/`presence`/`command` as two shapes each, because the R1A frontend envelope and backend Zod schema for those families intentionally diverge (§10). This is a faithful representation of both locked contracts, not a widening of either.
- Represented "removed/restricted" items as authorless tombstones with a synthetic marker line, because neither adapter schema has a first-class removed/restricted status field (see §24 finding F-2, a non-blocking R2 refinement).
- Mirrored the backend wire enums in the frontend fixtures (drift-guarded) because the frontend cannot import `zod`. [`SOURCE_VERIFIED`, `CONTRACT_VERIFIED`]

---

## 24. Findings by severity

**Fixed / delivered (this lane):**

- **R1B-FIX-01** — deterministic, isolated, bounded, contract-valid fixture system + acceptance atlas exists; all required §8 scenes, axes, and viewports covered. [`TEST_VERIFIED`]

**Informational (non-blocking R2 refinements, not defects):**

- **F-1 (adapter shape divergence)** — frontend envelope vs backend Zod diverge for `people`/`presence`/`command`, and control-truth/intent vocabularies differ across layers. R1B represents both shapes and maps the difference; **R3 must adapt backend→frontend** per `ADAPTER_SHAPE_MAP`. Recommend R2/R3 treat the backend schema as the producer target and add a thin frontend adapter. [`CONTRACT_VERIFIED`]
- **F-2 (no first-class removed/restricted marker)** — the wall/stage schemas express a removed/restricted item only as an authorless message with a safe placeholder line; there is no dedicated status enum. R1B represents it honestly within contract. **Optional R2 refinement:** a bounded `state`/`status` enum on the stage message or channel-latest projection would let the presentation render an explicit tombstone without a placeholder line. Not required; not a leak. [`INFERRED`]

**No P0/P1** authority bypass, data-isolation failure, dual-authority design, unsafe production import, private-data requirement, or foundational contradiction between the approved design and the locked R1A contracts was found. No stop condition (brief §18) was triggered.

---

## 25. Residual risks and deferred-feature continuity

- Pixel/visual fidelity to the (missing) standalone v2 HTML remains `UNVERIFIED` until R3 components exist; the atlas + fixtures are the semantic/behavioral gate and the R3 pixel-baseline binding instructions are recorded (§18).
- Accessibility, keyboard, screen-reader, axe, and responsive-layout certification are **locked requirements**, not R1B-passed runtime certifications (§16).
- The authenticated two-private-Verse cross-instance security certification (R0-SEC-DEFER-01..10) stays deferred to post–Variant Layer / pre-external-user; R1B used no live/production data and does not touch or relabel that ledger.
- R2 must still prove private-channel omission, batching/pagination, freshness, bounded presence/minis, and dense-community query/index performance against production-shaped data — R1B declares the target shapes and scale but proves no performance.
- The deferred design surfaces (dock, reactions, mute, roles, notices, alternate layouts, attachment promotion) remain honestly represented and owned by their named later phases (§27).

---

## 26. Exact R2 data / read-model handoff (`R2_HANDOFF`)

R2 must **produce** payloads matching the backend Zod schemas: room-grouped readable channel summaries (bounded latest line, unread count, bounded presence `activeCount` + ≤12 minis, safe media **metadata only — no signed URL**, `readPolicy`/`postingState`, `activityAt`, `generatedAt`, bounded `cursor`/`nextCursor`); private/denied channels **omitted** or the content-free `switchboardLockedChannelSummarySchema` placeholder (`{access:'locked',id,roomId}`) only; stage ≤100 messages, ≤24 controls, optional cursor; people membership `{count,members(+role)}` **separate from** `activePresence`; presence `source:'chat_active'`; bounded material/references + typed targets; command `provider:'universal_command'` + typed intents.

R2 must **prove:** per-candidate-lane authority applied before aggregation (no cross-Verse/private leak); one aggregated read, no N+1 per-card requests; cursor pagination + bounded freshness; dense-community query/index plan (channel messages by `(channel_id, created_at)`, read markers by actor/channel, presence by canonical lane + `last_seen_at`, Resource placement by Verse/scope); no adapter field carries authority, raw `runtime_flags`, or private content. Scenes to satisfy: `SB-POLICY-PRIVATE-OUTSIDER`, `SB-CONTENT-REMOVED-RESTRICTED`, `SB-CORE-BURST-DENSE-1440`, `SB-NET-STALE`, `SB-CTX-PEOPLE`. [`CONTRACT_VERIFIED`]

---

## 27. Exact R3 presentation handoff (`R3_HANDOFF`) and R4–R9 deferred ledger

**R3 must render** the domain mast + living node wall + one primary stage + contextual People/Material/Reference + single universal Command launcher; recompose (not amputate) across all `REQUIRED_VIEWPORTS` per the responsive matrix; render honest empty/loading/stale/offline/denial/failed-send states; and **adapt** backend→frontend shapes for people/presence/command. **R3 must satisfy** every visual rule (reject every §9.2 failure), the control-truth ledger (no fixture label as authority), semantic precedence (deep link → resume → floor; global Exit without Back trap; dock inactive), presentation resolution at exactly one branch (legacy/unknown/global-kill → legacy), and the accessibility contract (certified in R3/R6). Bind pixel baselines per scene×viewport when components exist.

**Deferred ledger (`DEFERRED_LEDGER`):** R4 — idempotent send/duplicate suppression, optimistic send, Retry (honestly unavailable now), attachment, composer. R5 — People/presence wiring, Material/Resource placement, references/pins, Command consolidation, owner-setup mount. R6 — full responsive + axe/keyboard/SR certification, attachment promotion if lifecycle exists. R7 — real secondary-thread dock (semantic dock stays inactive until then). Phase 8 — roles/capabilities/delegation. Phase 9 — notices/inbox/ACPv2, mute, reactions backend. Phase 10 — creator defaults. Layout phase — Floorplan/Concourse. Security — authenticated two-private-Verse certification (not R1B's responsibility). [`VISUAL_ACCEPTANCE_LOCKED`]

---

## 28. R1 closure recommendation and final gate statement

Every GREEN condition in brief §19 holds: the baseline contains the immutable R1A implementation; every fixture is synthetic, deterministic, isolated, bounded, and contract-valid; all required vocabulary axes and canonical scenes are covered; private/denied fixtures are content-free; the complete visual/responsive/control-truth/accessibility atlas exists; every approved design region maps to a safe adapter/source and later-phase owner; no fixture role/control label acts as authority; no active dock or unsupported feature is runtime-ready; no production UI/route/endpoint/query/CSS/service was built; no production data/API was used; focused tests, lint, and build pass; R2 and R3 receive exact, non-contradictory handoffs; and no P0/P1 remains in the R1 foundation.

R1B recommends the director **close R1 and authorize R2** against the locked R1A contracts (`2fb4214…`) and this R1B fixture/acceptance atlas. R1B does not self-authorize R2.

---

R1B GREEN — recommend that the director close R1 and authorize R2 against the locked R1A contracts and R1B fixture/acceptance atlas.
