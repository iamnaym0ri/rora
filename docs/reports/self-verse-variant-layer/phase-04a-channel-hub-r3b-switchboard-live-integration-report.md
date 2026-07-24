# Variant Layer Phase 4A-R3B — Switchboard Live Integration Report

**doc_key:** `variant_layer_phase_04a_r3b_codex_switchboard_live_integration_report`

**Status:** GREEN — implementation artifact complete; not deployed or enabled in production

**Prepared:** 2026-07-22 PDT

**Binding brief:** `docs/parking3.md`

**Baseline branch / HEAD:** `main` / `29a940c695ee466640317282e194dcf522d47e15`

## 1. Executive verdict

R3B is complete and recommended **GREEN**. The visually accepted R3A Switchboard is now mounted by one reversible frontend presentation branch, consumes the already-proved R2 aggregate wall through one actor/Verse-scoped request and refresh owner, reuses the existing selected-channel message/read/presence lane, binds the locked R1A URL/resume/history semantics, and delegates Command and Exit to their existing Verse-global owners.

The implementation remains intentionally dormant unless the backend supplies the exact sanitized public value `channel_hub_switchboard_v2`. Legacy/default/missing/unknown/global-kill, non-Channel-Hub, and predefined lanes still follow the existing render path and make no R2 wall request. No production presentation value or flag was changed.

The final artifact passed 21 pure runtime-controller contracts, the production source/bundle isolation contract, 31 real-component browser/integration/visual cases, the accepted 30-case R3A Playwright suite, the R1A/R1B/R2 contract floor, 79 focused Channel Hub handler/account/moderation/runtime tests, the 22-assertion R2 disposable-PostgreSQL proof, the five-phase/47-denial security proof, the R1A JSONB-CAS PostgreSQL proof, scoped lint, backend syntax checks, and a production frontend build.

The Switchboard composer is **honestly deferred to R4**. People, Material, Reference, setup and management surfaces remain **truthfully absent pending R5**. The secondary dock remains absent pending R7. Accessibility is **ACCESSIBILITY_PARTIAL**, not an R6 certification.

## 2. Baseline, lineage, and immutable predecessors

The pre-edit baseline was recorded before implementation:

- Branch: `main`.
- HEAD: `29a940c695ee466640317282e194dcf522d47e15` (`docs(channel-hub): record R2 wall read-model gate`).
- R1A `2fb4214056fa6d1cd14feb3f4463a7b075f96318`: proved ancestor of HEAD.
- R1B `30e0347b`: proved ancestor of HEAD.
- R2 implementation `a6c518a05d383e33cf05baef4c018f8bf9f7fb31`: proved ancestor of HEAD.
- R2 database/query proof `4d28342cfc075ff0c9612ae4aa4a676da843b3ac`: proved ancestor of HEAD.
- R3A was intentionally uncommitted and was treated as accepted predecessor input. Its report records technical GREEN and owner/director visual acceptance on 2026-07-22.

No rebase, reset, checkout-discard, clean, stash, stage, amend, commit, push, deploy, or production mutation occurred.

## 3. Dirty-worktree classification

### 3.1 Pre-existing user-owned documentation and reports

The following paths were present as modified or untracked before R3B and were not taken over as implementation files:

- Modified: `docs/designSpecs.html`, `docs/instructions.md`, `docs/parking2.md`, `docs/parking3.md`, `docs/parkingLot.md`.
- Untracked reports/evidence: the Phase 03 final confirmation, production security closure certification, R0 report, recon report/evidence, security-authority preproduction report, R3A report/evidence, and related report assets under `docs/reports/self-verse-variant-layer/`.

The binding documents remained owner-owned. R3B did not rewrite or normalize their whitespace.

### 3.2 Accepted R3A predecessor paths

The entire pre-existing `rora-frontend/src/blocks/features/channel-hub/switchboard/` tree (33 files), `rora-frontend/switchboard-harness.html`, `rora-frontend/tests/visual/switchboard-r3a.spec.ts`, the R3A report, and the R3A evidence directory were treated as accepted predecessor work.

R3B made five bounded integration corrections inside that accepted component tree:

- `SwitchboardShell.jsx`: synchronize owner-supplied semantic selection and recover focus when refresh invalidates the active stage.
- `SwitchboardDomainMast.jsx`: ensure callback and typed-intent fallbacks are mutually exclusive, preventing double Command/Exit dispatch.
- `SwitchboardStage.jsx`: render loading/error conversation text from the live stage envelope.
- `SwitchboardComposerFrame.jsx`: keep the disabled phone placeholder concise while retaining the explicit R4 explanation.
- `switchboard.tokens.css`: bridge the compiled owner accent into the isolated Switchboard token so the legacy four-region CSS cannot overwrite the accepted ember accent.

The R3A Playwright run regenerated its evidence frames as verification output; no R3A fixture vocabulary or accepted visual direction was redesigned.

### 3.3 R3B-owned implementation and evidence

R3B owns:

- `rora-frontend/src/blocks/features/channel-hub/runtime/` including selector, transport, parser, controller, hook, navigation adapter, stage adapter, runtime container, pure/source tests, and the test-only integration harness.
- `rora-frontend/switchboard-integration-harness.html`.
- `rora-frontend/tests/visual/switchboard-r3b.spec.ts`.
- `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r3b-evidence/` (16 PNG frames).
- This report.
- Narrow shared-owner bridges in `Verse.jsx`, `verseNav.jsx`, `channelStageBlock.jsx`, and `chatBlock.jsx`.

No backend source, route, service, migration, SQL, package manifest, lockfile, or build configuration changed.

## 4. Sources read and conflict order

The implementation followed the brief's complete reading order: `AGENTS.md`; this R3B brief; `variantContext.md`; the corrected blueprint and decisions; the master redesign packet; `docs/designSpecs.html`; R0, R1A, R1B, R2, and R3A reports; R3A evidence frames; recon evidence; and preproduction/live security reports. The actual R1 contracts/fixtures, R2 route/model/parser tests, current frontend owners, and backend presentation resolver were inspected before edits.

Conflict order used: direct owner acceptance and R3B brief → governing decisions/blueprint → locked R0/R1/R2 contracts → verified source/runtime truth → accepted reports/master packet → historical prose.

Repository truth resolved two important choices:

1. No reusable Channel Hub activity-realtime signal exists. The Config Provider invalidation signal is configuration-only and owner-scoped; selected-stage polling is not a wall signal. Therefore the wall controller owns one bounded foreground timer.
2. The current `ChatBlock` send path owns optimistic insertion and attachment behavior that overlaps the R4 reservation. Reusing it as a Switchboard composer would falsely imply R4 reliability. The Switchboard composer is therefore inert and explicit about R4.

## 5. Pre-edit source-grounded integration map

| Question | Verified owner / seam before R3B | R3B disposition |
|---|---|---|
| Current Channel Hub layout path | `Verse.jsx::renderLayout()` selects `ChatHubLayout`; manifest features populate the rail/list/stage regions. | Add one exact public-key branch in `Verse.jsx`; leave the existing buckets, `ChatHubLayout`, and floating legacy launcher as fallback. |
| Public presentation value | `verseNav.jsx::refreshRecipeState()` reads `GET /verses/:id/recipeState`; the backend handler exposes sanitized top-level `presentationKey`. | Consume only `recipeState.presentationKey`; no raw config or flag input reaches Switchboard. |
| Kill/fallback owner | Backend `resolveChannelHubPresentation()` collapses kill, missing, malformed and unknown persisted values to public legacy/missing truth. | Exact Switchboard key only; all other frontend inputs select legacy. |
| Room/channel selection | `verseNav.jsx::handleIntent(SELECT_CHANNEL)` owns route target and `markChannelRead()`. | Emit through that seam, adding only exact room fields and a Floor clear case. |
| Semantic URL/history | No live Channel Hub semantic owner; R1A helpers were dormant. The Verse-global Back guard existed. | Bind R1A helpers in a scoped adapter; stamp semantic entries so Back/Forward is permitted without weakening global exit protection. |
| Resume | R1A provides an ID-only account+Verse adapter and deep link > resume > Floor precedence. | Use it directly; drafts remain memory-only and are never persisted by R3B. |
| Selected-channel messages | `ChannelStageBlock -> ChatBlock::loadMessages()` is the single selected-stage HTTP/poll/presence owner. | Mount it headlessly and map its already-authorized state; add generation/abort protection to the existing owner. |
| Send/attachments | `ChatBlock::send()` owns legacy send, optimistic insertion and attachment upload. | Leave legacy behavior intact; do not bridge it into Switchboard before R4. |
| Wall summary | R2 owns actor-authorized wall truth and fixed-query projection. | One transport/parser/controller consumes the exact endpoint; no card call or fallback endpoint. |
| Universal Command | Verse hotkey/floating launcher emit `OPEN_COMMAND_PANEL`; `verseNav` owns the panel. | Switchboard emits that same intent once; it never imports a panel interior. |
| Global Exit | `verseNav::handleIntent(EXIT_VERSE)` owns global navigation. | Add `SwitchboardRuntime` to its sanctioned direct callers; never call browser Back. |
| People/Material/Reference/dock | No sanctioned live R3B owners. | Pass `null`; render no fake toggles or dock. |

## 6. Files changed and ownership classification

### New R3B modules

- `runtime/presentationSelection.js`: one exact public-key family resolver plus bounded content-free legacy diagnostic.
- `runtime/wallSummaryContract.js`: strict dependency-free clone/validator for the locked R2 response; URL-bearing optional values are validated and omitted before presentation props.
- `runtime/wallSummaryTransport.js`: authenticated Axios GET, exact params, cancellation, content-free typed errors, bounded Retry-After parsing.
- `runtime/wallSummaryController.js`: actor/Verse scope, abort/generation, coalescing, cursor lineage, target discovery, retry, visibility/reconnect, freshness and the one timer.
- `runtime/useWallSummary.js`: React lifecycle/event binding for the controller.
- `runtime/semanticNavigation.js`: R1A URL/state/history adapter and scoped history stamp.
- `runtime/stageAdapter.js`: exact-source bounded mapping from current Chat state to the R3A stage envelope.
- `runtime/SwitchboardRuntime.jsx`: orchestration container and existing-owner bridges.
- `runtime/index.js`: production barrel.
- `runtime/__tests__/switchboardRuntimeController.contract.mjs`: 21 pure contracts.
- `runtime/__tests__/switchboardRuntimeIsolation.contract.mjs`: production source/bundle isolation proof.
- `runtime/__harness__/*`, integration HTML, and R3B Playwright spec: test-only real-component harness/evidence.

### Narrow shared-owner changes

- `Verse.jsx`: imports the resolver/runtime, computes a scoped accent bridge, makes the one branch, and adds a content-free fallback diagnostic attribute on eligible legacy renders.
- `verseNav.jsx`: permits stamped semantic history; recognizes direct Switchboard Exit; extends `SELECT_CHANNEL` with exact room fields/Floor clear while retaining `markChannelRead`.
- `channelStageBlock.jsx`: headless pass-through to the existing message owner.
- `chatBlock.jsx`: headless observer plus abort/request-generation/source-key guarding. Its normal JSX and send functions remain the legacy owner.

## 7. Presentation selection and complete fallback matrix

The only render decision is `Verse.jsx` calling `selectChannelHubPresentation(...)` once and branching once on `.family`. The selector requires all of:

- block mode `self_verse`;
- recipe key `channel_hub`;
- exact public key `channel_hub_switchboard_v2`.

| Runtime condition | Result | Runtime diagnostic | R2 call |
|---|---|---|---:|
| Exact public Switchboard key + eligible Channel Hub | Switchboard | none | one initial wall request |
| Public `channel_hub_legacy` (including backend global-kill result) | Existing legacy | `legacy_selected` | 0 |
| Missing/null public value/provider unavailable | Existing legacy | `public_value_unavailable` | 0 |
| Unknown/malformed/raw persisted-looking value such as `switchboard_v2` | Existing legacy | `unknown_public_value` | 0 |
| Non-Channel-Hub recipe | Existing recipe path | none | 0 |
| Predefined/pinned-legacy/non-self lane | Existing path | none | 0 |

The diagnostic is a fixed allowlisted DOM value only. It contains no config, identifier, persisted value, flag, reason body, or private data. Backend global-kill ownership remains authoritative: the frontend does not read an environment flag.

## 8. Exact runtime topology

`Verse` owns the single family branch. Inside Switchboard:

1. `SwitchboardRuntime` reads only sanitized Verse context and composes presentation envelopes.
2. `useWallSummary` owns one controller instance for the mounted branch.
3. `wallSummaryTransport` makes the only aggregate request and validates before return.
4. `semanticNavigation` resolves R1A state against `controller.ensureTarget()`.
5. `SELECT_CHANNEL` updates the existing selected-channel owner.
6. Headless `ChannelStageBlock -> ChatBlock` remains the sole full-message poll/read/presence-heartbeat lane.
7. `stageAdapter` discards stale coordinates and maps bounded safe message fields.
8. `SwitchboardShell` remains presentation-only: no network, config, session, authority, or timer ownership.

People, Material, Reference and dock props are `null`. Wall presence is displayed per channel only; the mast does not sum channels and falsely double-count people.

## 9. R2 transport and final response validation

The transport uses the repository Axios client and exactly:

`GET /verses/:id/channel-hub/wall-summary?limit=30&cursor=<opaque when present>`

The parser requires exact root/channel/member/media keys, version/kind, matching positive Verse ID, ISO timestamps, bounded text/count/cardinality, unique rooms/channels, strict readable/locked shapes, known policies/states, bounded IDs and HTTP(S) syntax. It clones accepted values. Unknown fields, cross-Verse payloads, duplicate identifiers, oversized arrays/text, malformed tombstones, and raw `runtime_flags` fail closed as one content-free 503-class unavailable state.

Optional R2 `avatarUrl` and `safePreviewUrl` values are syntax-validated but deliberately omitted before Switchboard props because R3B has no sanctioned preview-URL lifecycle owner. Existing channel media-kind labels remain available without passing a URL. The stage adapter likewise omits attachments, preview URLs, signed URLs, permission objects, profiles and raw backend rows.

No R2 response is stored in local/session storage or a module cache. Cache scope exists only inside the mounted controller instance and is cleared on account/Verse change or unmount.

## 10. Request generation, cancellation, and stale-response design

Each bind increments a scope generation. Each request receives a request generation and `AbortController`. A completion may publish only when both generations still match and the controller is started. Account/Verse rebinding aborts the active request, clears wall/cursor/target indexes, publishes the new empty scope, and initiates only the new scoped request. Stop/unmount aborts and invalidates generations. Offline aborts active work and retains only a prior wall from the same already-bound scope.

The selected-stage message owner received the analogous minimal protection: target change increments a generation, aborts the prior Axios request, clears the old source key, and only publishes messages matching the exact `verseId:roomId:channelId` key. The headless observer never reports prior-channel messages under a new selection.

Concurrent head refresh signals coalesce to one active request and at most one useful trailing refresh. Append/discovery requests serialize behind any active/trailing request. Concurrent append signals re-read cursor lineage and cannot reuse an exhausted cursor.

## 11. Refresh policy and proof of one owner

Source inspection found no reusable authoritative Channel Hub wall-activity signal. The chosen cadence is one foreground refresh every **30 seconds**, matching a calm summary wall rather than selected-message chat. The same single dynamic `setTimeout` wakes earlier only when the nearest `presence.expiresAt` must be cleared; it does not create a second timer.

| Event | Decision |
|---|---|
| Initial eligible mount | One head request; one timer scheduled. |
| 30-second deadline | Expire stale presence, schedule next deadline, refresh head. |
| Earliest presence expiry before 30 seconds | Clear only expired display presence, reschedule the same timer; no HTTP request until refresh deadline. |
| Hidden document | Clear timer; no timer refresh. |
| Visibility restored | Reset one deadline and request one refresh. |
| Offline | Abort active request, stop timer, publish offline truth; retain same-scope prior wall only. |
| Reconnect | Reset one deadline and request one refresh. |
| Multiple signals during request | Store one trailing reason; issue at most one useful follow-up. |
| 429 | Honor bounded Retry-After, maximum two retries and 30 seconds per delay. |
| 503/network | Exponential bounded retry, maximum two retries; no hot loop. |
| 400/401/403/404/409 | No automatic retry. |
| Verse/account/presentation switch/unmount | Abort, invalidate generation, clear timer and scoped data. |

Owner count: one wall controller, one active request slot, one timer slot, one `visibilitychange` listener, one `online` listener, and one `offline` listener per mounted Switchboard. It owns no selected-stage poll, presence heartbeat, Config invalidation subscription, realtime channel, or per-card call.

## 12. Cursor and pagination behavior

The cursor is passed through unchanged, compared only for loop detection, and never decoded, logged, reconstructed, persisted, displayed, or included in diagnostics. Page one uses the R2 maximum 30 because the accepted dense scene contains 30 channels.

An explicit append merges by stable channel ID, preserves first occurrence, and advances server lineage. A new head refresh replaces page-one truth and resets obsolete cursor/target indexes. Concurrent append requests serialize. R3A has no accepted interactive load-more control, so production UI retains page one and the truthful `more channels below · paged` hint.

Authorized semantic deep links may discover an off-page target by following opaque cursor pages without appending those pages to the visible wall. The target identity index is actor/Verse-local and reset on every new head or scope.

## 13. Typed error and freshness mapping

| Input | Frontend state/action |
|---|---|
| Malformed schema/parser failure | Content-free 503-class recoverable/unavailable wall; never legacy-card fallback. |
| 400 head | Typed denial/reset truth; prior same-scope wall may remain but no retry. |
| 400 append cursor | Clear cursor lineage; retain safe head; no repeated append loop. |
| 401 | Clear actor wall/targets; typed denial; session owner remains external. |
| 403 | Clear actor wall/targets; `Not available to you`; no retry. |
| 404 | Clear target/wall without enumeration; no retry. |
| 409 | Clear mismatched recipe truth; never manufacture Switchboard data or retry. |
| 429 | Recoverable/stale display; bounded Retry-After and two-retry ceiling. |
| 503 families | One wall-level recoverable/stale state; maximum two retries; no card fallback. |
| Network offline with prior wall | Prior same-scope wall remains explicitly offline/stale; send stays unavailable. |
| Network offline without prior wall | Empty offline state; no leaked previous actor/Verse data. |

`generatedAt` remains the server timestamp. `presence.expiresAt` is enforced at initial parse publication and by the one timer; expired positive presence becomes `{activeCount: 0}` and member minis disappear. Membership is never reinterpreted as presence.

## 14. Semantic deep links, resume, Floor, history, and Exit

The runtime imports the locked R1A helpers rather than forking the state machine. Initial precedence is exact and tested:

1. valid and currently authorized `/messages?room=<id>&channel=<id>`;
2. valid and currently authorized ID-only resume for the exact actor+Verse;
3. first-entry Floor.

URL coordinates never authorize. Current R2 target truth must resolve them. Invalid, private, foreign, archived, unavailable and off-page misses reveal no label or content. A denied deep link may still fall to a separately authorized resume per R1A; invalid saved resume is cleared.

User Floor/channel navigation writes one approved history transition. Canonical hydration replaces; user navigation pushes; history traversal writes nothing. A content-free `__channelHubSemanticV1` stamp tells the existing Verse Back guard that Floor/channel entries are in-Verse semantic history. An unstamped Back remains guarded. A history entry with no channel resolves to Floor and does not reopen resume.

Exit always emits `EXIT_VERSE` to `verseNav`; it never calls browser Back, so Floor → channel 1 → channel 2 history cannot trap the actor.

Drafts are not implemented or persisted in R3B. The disabled Switchboard textarea has no active draft state. Existing legacy drafts remain owned by `ChatBlock` and are reset on selected target changes as before.

## 15. Stage source reuse and off-page identity

`ChannelStageBlock` still computes the target from `routeState`. In Switchboard only, it renders `ChatBlock` headlessly. `ChatBlock` remains the sole caller of `/verses/chat/messages`, message poller, selected-channel presence heartbeat owner, normalizer, and legacy send owner.

The stage adapter accepts state only when its source key matches the exact semantic Verse/room/channel. It bounds the last 100 messages, validates IDs/timestamps, truncates text/display names, preserves authorless content-free tombstones, and emits no URL, attachment, permission, profile, raw row, or foreign coordinate.

On a newly authorized selection the runtime creates a safe empty `messageState: loading` envelope so the UI shows the channel identity and `Loading conversation…`, never the Floor or old channel, while the existing owner resolves. Wall errors never trigger a legacy message/card fallback.

Off-page stage identity comes from the controller's authorized target index, not the visible wall page. The browser proof opens channel 9099 through an opaque second wall page, keeps it absent from visible page one, and sends exact Verse 41 / room 501 / channel 9099 coordinates to the existing message source.

## 16. Composer decision — honest R4 deferral

Chosen outcome: **Outcome B, honest deferral**.

Source evidence: `ChatBlock::send()` currently owns legacy optimistic insertion, upload/promotion work, failure behavior and non-R1A action identity. Bridging that local function into `SwitchboardComposerFrame` would either fork the owner or imply stable idempotency/Retry semantics reserved for R4.

The Switchboard therefore supplies:

- `sendControl.truth = honestly_unavailable` with an R4 reason;
- `retryControl.truth = honestly_unavailable`;
- `attachControl.truth = honestly_unavailable`;
- server-projected posting-state label and offline truth.

Textarea, attachment and send controls are disabled; no optimistic row, success, Retry, idempotency key, attachment upload/promotion, reaction/edit/delete, slow-mode, mute, or unread mutation was added. The existing legacy `ChatBlock` UI and send functions remain reachable through the fallback path.

## 17. Universal Command and global Exit

Switchboard shows exactly one visible Command control. Its availability comes from `verseManifest.runtime.commandPanel.enabled`, not a role string. A real click/keyboard activation emits `OPEN_COMMAND_PANEL` once from `SwitchboardRuntime`, and `verseNav` remains the shared owner. The legacy `SelfVerseCommandLauncher` is not rendered inside the early Switchboard branch, but remains unchanged on every fallback lane. The global Cmd/Ctrl+K seam remains Verse-owned.

Switchboard shows one explicit Exit at all target widths. It emits `EXIT_VERSE` once, which `verseNav` accepts from the sanctioned runtime source and routes through the existing global navigation owner.

The integration correction in `SwitchboardDomainMast` makes the injected callback and typed-intent fallback mutually exclusive; this closed a duplicate-dispatch risk in the accepted presentation component.

## 18. People, Material, Reference, owner setup, and dock boundary

`people`, `material`, `reference`, `inviteControl`, `createControl`, and `ownerSetupControl` are `null`. No live context toggle, owner button, invite, create, Resource fetch, profile action, moderation action, role capability, membership-as-presence inference, signed URL, or new request/subscription exists. The browser suite explicitly proves no R5 toggle and no R7 dock.

The accepted R3A harness still proves the visual/keyboard behavior of a 390 People sheet using deterministic R1B presentation fixtures. R3B does not present that sheet as live because repository inspection found no sanctioned already-loaded R5 envelope. This resolves the visual-matrix request in favor of the brief's stricter R5 authority boundary.

## 19. Authority/privacy negative matrix

| Threat | Result/proof |
|---|---|
| Role/owner string grants read/write | No runtime selector/controller/stage decision reads role; backend R2/message owners remain authoritative. |
| URL ID treated as authorization | `ensureTarget` requires current actor-scoped R2 readable truth; invalid/foreign/private targets fall content-free. |
| Denied/private candidate probed | No candidate-specific endpoint exists; only authorized R2 pages are consumed. |
| Locked node reveals content | Parser accepts only `{access,id,roomId}`; controller never indexes it as a stage target; presentation omits it. |
| Removed message reveals author/text | Authorless latest/stage tombstones remain content-free; R2/backend/R3A contracts pass. |
| Raw config/flags become presentation authority | Selector receives only public `presentationKey`; parser rejects `runtime_flags`; bundle/source gate passes. |
| Raw permission/session/backend object reaches shell | Runtime constructs bounded envelopes; pure adapter drops permissions, profiles, attachments and raw rows. |
| Avatar/media/signed URL reaches Switchboard | Optional R2 URL syntax is validated then omitted; stage attachments/URLs are omitted. |
| Cross-actor/Verse response wins | Scope/request generations plus abort; pure and browser race tests pass. |
| Per-card authority fallback after R2 error | No route/call exists; malformed/403/503 browser cases remain inside Switchboard wall status. |
| Client access-request approval | No control or mutation added; existing honest unsupported 409 posture preserved. |
| Cursor leaks | Opaque pass-through/equality only; no DOM/storage/log/diagnostic value. |

## 20. Rapid switch and adversarial race matrix

| Race/adversarial case | Proof/result |
|---|---|
| Verse A resolves after bind to Verse B | Old signal aborted; generation discard; only Verse B wall publishes (pure). |
| Account A resolves after account B login | Old signal aborted and scoped data cleared; browser renders only account B wall (pure + browser). |
| Logout/null actor | Controller rebind clears actor data and starts no request. |
| Exact key changes to legacy in flight | Switchboard unmounts, request aborts, legacy renders; delayed content never flashes (browser). |
| Global kill while mounted | Same public transition to `channel_hub_legacy`; tested through the public-value setter, not a client flag. |
| Unknown/malformed key | Legacy + fixed diagnostic; zero R2 calls. |
| Malformed R2 | Strict parser failure; honest wall-level unavailable; no legacy/card fallback. |
| 400/401/403/404/409 | Permanent, no retry storm; cursor and actor-data clearing tested. |
| 429/503/network | Maximum two retries; bounded delay; 429 Retry-After honored. |
| Offline with/without prior data | Same-scope stale wall or empty offline respectively. |
| Refresh burst | One active plus at most one trailing head. |
| Hidden/restore | Timer paused; one restore refresh. |
| Floor/channel1/channel2 Back/Forward | Exact URLs and stages reproduced without loop. |
| Authorized off-page target | Opaque discovery; stage opens; visible page one retained. |
| Active target disappears | Canonical Floor replacement; URL cleared; focus recovers to next visible wall/ribbon/Command target. |
| Stale presence | Expired immediately or on exact one-timer deadline. |
| 30-channel dense page | One R2 request with limit 30; coherent wall/no overflow. |
| Sparse member/empty owner | Dedicated final evidence frames; honest Floor. |

## 21. Visual parity and responsive evidence

The final R3B evidence directory contains 16 deterministic real-integration frames:

- 1440: owner normal, 30-channel dense, empty owner, posting disabled, private omission, typed 503, member busy, stale/offline, and sparse member.
- 1280 and 1024 compact desktop.
- 768 live ribbon.
- 390 Floor and selected stage.
- 320 no-overflow Floor.
- 640-wide 200%-zoom equivalent.

Visual inspection against the accepted R3A frames found the same domain-first mast, living-wall density, focused stage, dark-neutral surfaces, restrained ember, one Command, explicit Exit, natural status/empty states, and no active dock. No Discord-clone channel rail, generic dashboard, or permanent tri-column context pane was introduced.

Two integration corrections were necessary and bounded:

1. The legacy four-region stylesheet defines `--rora-accent: #000`; without a bridge it made the integrated Command/unread accent black. `Verse` now supplies `--sbw-runtime-accent` from the compiled design profile (canonical ember fallback `#f07a4b`) and the isolated token consumes it.
2. The disabled phone composer placeholder was shortened to `Sending unavailable`; the explanatory R4 note remains immediately below it.

These are integration fixes, not a redesign.

Evidence: `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r3b-evidence/01-live-owner-1440.png` through `16-live-member-sparse-1440.png`.

## 22. Accessibility partial

Verdict: **ACCESSIBILITY_PARTIAL**.

Passing integration evidence includes semantic header/nav/main landmarks inherited from R3A, one logical visible Command/Exit pair, keyboard activation of both owners, roving wall focus, stable focus across a background wall refresh, deterministic focus recovery when the selected target disappears, stamped Back/Forward navigation, visible status text that is not color-only, offline/error live-region behavior, 44px phone-critical targets, reduced-motion CSS, 320 no-overflow, and 200%-zoom equivalent composition.

The full accepted R3A accessibility cases also pass: roving arrows, context sheet focus entry, Escape dismissal/focus return, icon labels, and responsive phone selection. Live People context is intentionally absent in R3B, so the R3A fixture proof remains presentation-only.

R3B does not claim full screen-reader journey, axe, assistive-technology, high-contrast, or production-session certification. Those remain R6.

## 23. Verification results

### 23.1 R3B tests

| Command/gate | Final result |
|---|---:|
| `node .../runtime/__tests__/switchboardRuntimeController.contract.mjs` | 21 passed, 0 failed |
| `node .../runtime/__tests__/switchboardRuntimeIsolation.contract.mjs` | PASS; 9 production runtime modules, 4 dist assets inspected |
| `npx playwright test tests/visual/switchboard-r3b.spec.ts` | 31 passed |
| Scoped R3B ESLint | 0 errors; two pre-existing `verseNav.jsx` hook warnings |
| `npm run build` in `rora-frontend` | PASS; 2,144 modules transformed |

The final branch/diagnostic change received an additional focused three-case browser rerun (exact branch, all legacy fallbacks, in-flight presentation/kill transition), all passing. No product failure remained from the earlier development runs; locator ambiguity and focus recovery discovered while adding tests were corrected before the final gate.

### 23.2 R1A/R1B/R3A frontend regression floor

| Suite | Result |
|---|---:|
| R1A semantic state | 15/15 |
| R1A adapter/fixture/send reservation | 12/12 |
| R1B determinism | 12/12 |
| R1B contract validity | 12/12 |
| R1B coverage | 12/12 |
| R1B privacy/authority | 12/12 |
| R3A Switchboard view model | 27/27 |
| Universal Command registry | 153/153 |
| R3A Playwright visual/a11y/responsive suite | 30 passed |

### 23.3 R2/security/account/moderation/runtime/Config Provider floor

| Suite | Result |
|---|---:|
| Presentation resolver/writer | 17/17 |
| Switchboard adapter schemas | 14/14 |
| R1B backend schema proof | 11/11 |
| R2 wall contracts/controller/route/parity | 16/16 |
| Channel Hub pure security authority | 14/14 |
| Channel Hub runtime / Phase 2 / Phase 3 | 7/7, 16/16, 51/51 |
| Account serialization / manifest / patch schema | 24/24, 10/10, 11/11 |
| Moderation service | 8/8 |
| Focused Vitest handlers/account/moderation/runtime-realtime | 79/79 across 4 files |
| Canonical Config Provider / offline Config Core | 29/29, 104/104 |
| Config invalidation / hardening / Gate H | 19/19, 5/5, 16/16 |
| Runtime projection / writer cutover / repair | 12/12, 14/14, 4/4 |
| Backend `npm run check:syntax` | PASS |

Database proofs were disposable local PostgreSQL only:

- R2 production-shaped wall proof: 22/22, fixed 11 model calls for one and 30 channels, zero row mutation, migration not required.
- Security authority proof: 5/5 phases, 47 direct role-operation denials.
- R1A presentation JSONB CAS proof: 5/5.

The first R2 PostgreSQL attempt could not bind a localhost socket in the restricted sandbox and ran no proof assertions. The identical approved out-of-sandbox disposable-local command passed 22/22. This was an infrastructure denial, not a product failure. No proof contacted production.

### 23.4 Lint/build/source/diff gates

- Final scoped ESLint: 0 errors. The two `verseNav.jsx` exhaustive-deps warnings at the existing large owner callback/effect remain repository debt and were not introduced or suppressed by R3B.
- Final Vite build: PASS, 2,144 modules. Existing `verse-reader.css` comment-minification warnings and existing large-chunk warning remain unchanged audit debt.
- Bundle isolation: public Switchboard key and one branch marker are present; fixture-workshop, both harness roots/pages, R3B globals, fixture scene IDs, and fixture-only markers are absent. No direct Supabase call or harness/fixture import exists in production runtime.
- Scoped tracked `git diff --check` and untracked R3B trailing-whitespace scan: PASS.
- Whole-tree `git diff --check`: fails only on pre-existing owner-owned whitespace in `docs/designSpecs.html` and `docs/parking2.md`; not normalized in R3B.

## 24. Source/bundle isolation and legacy reachability

The automated source gate proves:

- exactly one `selectChannelHubPresentation({...})` call in `Verse.jsx`;
- the frontend public constants equal the locked backend public constants;
- exactly one aggregate wall path in the transport;
- no direct Supabase client or per-card route in runtime modules;
- no runtime import from `__harness__` or fixtures;
- Switchboard intentionally enters production dist through the single branch;
- both harness HTML pages and fixture markers remain out of dist;
- `ChatHubLayout` and `SelfVerseCommandLauncher` remain in the legacy source path.

The browser fallback matrix adds behavior proof: legacy/missing/unknown/global-kill-equivalent inputs mount `.layout-chat-hub`, mount no `.sbw-shell`, and make zero R2 requests.

Legacy message/send/navigation functions were not rewritten. `ChatBlock`'s normal JSX and send/upload handlers remain below the new headless observer return and are used only when `headless` is false. R3B did not claim an authenticated production send test because production sessions were forbidden.

## 25. Observability and content-free diagnostics

No new analytics, telemetry backend, console logging, or content-bearing error log was added. The controller exposes internal content-free diagnostic state to tests/UI: network enum, request generation, last refresh reason enum, retry attempt, and stale-discard count. Error props carry only HTTP status. Cursor, IDs, names, snippets, response bodies, identities, config, and tokens are never logged.

Eligible legacy renders expose only one fixed fallback category (`legacy_selected`, `public_value_unavailable`, or `unknown_public_value`). The rejected value itself is never reflected.

## 26. Deviations and bounded resolutions

1. **No imported frontend locked presentation constant existed.** R1A's canonical constants live in backend code, which the browser must not import. R3B defines the frontend public pair once and adds an automated equality source proof against the backend file. This is a bounded platform-layer mirror, not a second rollout authority.
2. **No wall realtime signal existed.** R3B uses one 30-second foreground timer rather than misusing Config invalidation or selected-chat polling. Fake-time lifecycle tests cover it.
3. **R3A no longer treats `selection` as mount-only.** Live Back/Forward and refresh invalidation require prop synchronization. This is a bounded presentational correctness correction.
4. **Live R3B 390 People sheet is absent.** R5 has no sanctioned live envelope. The accepted R3A fixture test still proves the component behavior; R3B truthfully renders no toggle.
5. **Safe preview/avatar URLs are not forwarded.** The R2 schema permits bounded safe URLs, but the stricter R3B privacy and R4/R5 ownership boundary requires validation then omission until a real lifecycle owner exists.
6. **Existing design accent collision.** The compiled accent is bridged to a namespaced Switchboard token to prevent a legacy CSS variable from blacking out the accepted ember.
7. **R3A rollback wording clarification.** Its phrase “delete ... the spec” means the Playwright test spec `rora-frontend/tests/visual/switchboard-r3a.spec.ts`, never `docs/designSpecs.html`. Neither file was deleted in R3B.

## 27. Findings by severity and disposition

### Fixed

- Missing production presentation branch and R2 transport lifecycle.
- Cross-actor/Verse wall completion risk.
- Cross-channel selected-message completion risk in the reused owner.
- Duplicate Command/Exit callback-plus-intent dispatch risk in the accepted mast.
- Mount-only R3A selection state, which could not follow browser traversal.
- Focus continuity when refresh removes the active channel.
- Integrated black-accent collision.
- Overlong disabled composer placeholder at phone width.
- URL-bearing optional wall data reaching a presentation that does not own URL lifecycle.
- Append concurrency/cursor reuse edge case.

### Partially fixed / certification deferred

- Accessibility integration checks are strong but remain `ACCESSIBILITY_PARTIAL`; full R6 certification is not claimed.
- Legacy behavior is preserved by source topology, unchanged normal render/send handlers, R1/R2 regressions and build. An authenticated live legacy send was out of scope and not run.

### Deferred by phase

- R4: reliable send, stable idempotency, optimistic reconciliation, Retry, attachments and composer polish.
- R5: live People, Material, Reference, profile/Resource intents, invite/create/setup and remaining Command consolidation.
- R6: full accessibility/runtime certification.
- R7: active secondary dock.
- Later phases: delegated capability, notice/inbox/mute/reaction systems and future layout families.

### Audit mismatch / unrelated debt

- Two pre-existing `verseNav.jsx` hook warnings.
- Two pre-existing CSS comment minifier warnings and the existing large-chunk warning.
- Whole-tree whitespace failures in owner-owned design/parking docs.
- Some environment-loaded Config Provider regression tests initialize the existing Supabase client with configured host metadata, as their accepted reports document, but issue no production request. R3B itself made no authenticated production inspection.

No P0/P1 authority leak, second config authority, per-card fan-out, fake active control, cross-scope contamination, or broken fallback remains.

## 28. Residual risks

- The production branch has not been enabled against a real actor session; browser integration uses deterministic mocked sanctioned responses by design. Rollout still requires a later controlled flag/presentation operation and production certification.
- The large shared `verseNav` owner retains pre-existing hook dependency debt; R3B kept its edits narrow and did not refactor it.
- Wall refresh is bounded polling rather than event-driven. If a future authoritative wall activity signal is introduced, it should replace—not supplement—the timer.
- Off-page discovery is capped at 20 pages to prevent unbounded work. A Verse with more than 600 authorized channels may fall to unavailable for a very deep target until a dedicated exact-target read model exists.
- The test harness models account/presentation changes through context setters, not a full auth provider. Pure generations and real component unmount/abort behavior cover the isolation invariant.

## 29. Exact R4 handoff

R4 receives these existing imports/owners:

- `SwitchboardRuntime.jsx::composerState(identity, offline)` — current place supplying disabled control truth.
- `SwitchboardComposerFrame.jsx` props: `sendControl`, `retryControl`, `attachControl`, `postingLabel`, `offline`, and existing failed-send display props.
- `semanticState` exact Verse/room/channel target and account+Verse scope.
- `ChannelStageBlock -> ChatBlock` as the current message/poll/presence and legacy-send owner.
- Locked R1A action and send/retry/idempotency contracts in `contracts/adapterContracts.js`, `contracts/sendRetryContract.js`, and their tests/fixtures.

R4 must decide and implement one sanctioned send owner. It must not call the legacy local `send()` and also create a second optimistic store. The new boundary needs stable action identity, exact target binding, actor/account scope, created/duplicate-suppressed/failed receipt truth, memory-only draft ownership, deterministic retry reusing identity, offline/reconnect behavior, abort/scope reset, attachment lifecycle/promotion, and reconciliation into the existing selected-stage message source.

Required R4 tests include duplicate suppression, lost-response retry, target/account/Verse switch during send, offline failure/reconnect, server rejection, attachment partial failure/cleanup, optimistic reconciliation without double insertion, draft scope/discard, and legacy send preservation. R3B intentionally supplies no fake success or Retry implementation.

## 30. Exact R5 handoff

R5 receives:

- `SwitchboardShell` null slots for `people`, `material`, `reference`, `inviteControl`, `createControl`, and `ownerSetupControl`.
- Existing pure R3A divergent-shape adapters in `switchboardPresentationAdapter.js` for People and presence presentation only.
- Existing presentational components `SwitchboardPeopleView`, `SwitchboardMaterialView`, `SwitchboardReferenceView`, and `SwitchboardContextPane`, already fixture-tested for focus behavior.
- Typed R1A `open_profile`, `open_resource`, and `open_command` intents and control-truth rules.
- R2 channel presence summary as display-only wall data; it is not a People membership source.

R5 must establish sanctioned data owners before supplying props. It must not add per-card/member/pane polling, infer live presence from membership, expose raw profile/resource/private URLs, grant capability from role labels, duplicate Config/Command/profile owners, enable unsupported access approval, or activate the R7 dock. Context panes should receive bounded already-authorized envelopes and reuse shared profile/Resource/Command seams.

## 31. Rollback/removal posture

Rollback is frontend-only and requires no data/schema/flag reversal:

1. Remove the exact `Verse.jsx` Switchboard branch/imports; all public keys then fall through to the unchanged legacy renderer.
2. Remove the isolated `channel-hub/runtime/` directory, integration harness/spec, and R3B evidence/report if the artifact itself is being withdrawn.
3. Remove the narrow `verseNav` stamped-history/clear-room/direct-exit extensions and the headless `ChannelStageBlock`/`ChatBlock` observer only after the branch is unreachable.
4. Revert the five R3A integration corrections only if the accepted predecessor must be restored exactly; they do not affect backend/data state.

Do not delete `docs/designSpecs.html`. The R3A “spec” wording referred only to its Playwright test spec, and neither should be deleted as part of normal runtime rollback. No rollback was executed because all gates passed.

## 32. No-commit/no-production statement

R3B performed no SQL, migration, production database mutation, authenticated production session, production Verse creation, presentation-key change, feature/global flag change, Railway/Vercel action, commit, push, or deployment. PostgreSQL proofs used temporary local clusters and shut them down. The production frontend was built locally only.

## 33. Gate recommendation

**GREEN — hand this report and artifact to the director, then stop.**

Every R3B exit gate is satisfied: accepted R3A continuity; one locked branch; complete reversible legacy matrix; one validated R2 request/refresh owner; no N+1 calls; bounded race/retry/visibility behavior; R1A semantic precedence/history/Exit; off-page stage identity; reused message/read/presence owner; honest R4 composer; one Command and global Exit; truthful R5/R7 absence; privacy/source/bundle isolation; responsive visual parity; accessibility-partial keyboard/focus proof; regression/build gates; and no production or repository publication action.

The next implementation phase is **R4**, not R5 or R7.
