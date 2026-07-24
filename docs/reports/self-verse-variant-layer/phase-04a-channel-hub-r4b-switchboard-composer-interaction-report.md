# Variant Layer Phase 4A-R4B — Switchboard Composer, Attachment Presentation, and Interaction Certification Report

**doc_key:** `variant_layer_phase_04a_r4b_opus_switchboard_composer_interaction_report`

**Executor:** Claude Code Opus 4.8
**Binding brief:** `docs/parking.md`
**Prepared:** 2026-07-22 PDT
**Baseline branch / HEAD:** `main` / `29a940c6`

---

## 1. Executive verdict

**Final verdict: GREEN.** R4B is complete, including the §§16C/16D certification that was originally deferred. The real DOM/browser interaction suite passes (20/20) against the mounted production runtime, natural-scale visual evidence is captured and inspected across all seven widths, every UX defect the audit found is fixed and re-tested, the previously-flaky timer test is deterministic (40/40), and all regressions/build/lint/isolation are green. The carried `Retry-After` CORS prerequisite described in §39.4 was closed through the shared backend CORS layer on 2026-07-23 and its focused browser/Axios case passed. **Combined R4 is GREEN.**

R4B mounts exactly one proven R4A reliable-send controller into the accepted Switchboard composer and presents its truth: draft, submitting, accepted-created, accepted-replayed, reconciling, settled, known-not-sent, ambiguous, retrying, offline, cancelled, and the full one-file attachment lifecycle (select → validate → upload → verify → ready → finalize → committed/replayed, with retryable/terminal failures). A single pending/reconciling overlay settles against the existing canonical selected-stage source with no duplicate bubble. Committed attachments render a safe descriptor with an authorized deliberate Open that retains no signed URL. No client authority, second message store/poller, public-storage fallback, private-data leak, changed R4A semantics, or legacy breakage exists — each proven by tests.

**No RED or deferred R4 certification condition remains.** The DOM-interaction and natural-scale visual work is closed in §39.

## 2. Baseline / lineage / dirty-worktree classification

- Branch `main`, HEAD `29a940c6` ("docs(channel-hub): record R2 wall read-model gate").
- **Predecessor accepted uncommitted work** (never discarded, staged, or normalized): the entire `rora-frontend/src/blocks/features/channel-hub/runtime/` and `.../switchboard/` trees (R1A–R4A), backend `channelHub/send/` (R4A1) and `channelHub/attachments/` (R4A2), both R4A migrations, and the R0–R4A reports.
- **Owner docs:** `docs/parking*.md`, `docs/instructions.md`, `docs/designSpecs.html`, `docs/blueprint.md`, DECISIONS.md.
- No `git add`, reset, clean, checkout-discard, stash, rebase, amend, force, commit, push, or deploy was performed. R4B added/edited files in place only.

## 3. Sources read and conflict order

Read fully before editing: the R4B brief; `reliableSendController.js` (behavior authority) + `sendRetryContract.js` + `scopedDraftMemory.js` + `reliableSendTransport.js` + `browserReliableSendTransport.js`; `runtime/send/index.js` + `runtime/index.js` (bundle gate); `SwitchboardRuntime.jsx`, `SwitchboardShell.jsx`, `SwitchboardStage.jsx`, `SwitchboardComposerFrame.jsx`, `SwitchboardMessageList.jsx`, `switchboardViewModel.js`, `stageAdapter.js`; backend `attachmentProjection.js`, `attachmentRoutes.js`, `attachmentService.js`, `privateAttachmentStorage.js`, `verseService.js` (chat read); `chatBlock.jsx` (canonical message shape); R4A1/R4A2 reports; the R4A isolation contracts.
Conflict order applied: this brief/owner acceptance → blueprint/decisions → locked R0–R4A contracts → current verified source → accepted reports → historical prose.

## 4. R4A2 doc-key correction and migration checksums (§4)

- R4A2 report doc key corrected: `…_private_attachment_lifecycle` → `…_private_attachment_lifecycle_report` (marked bounded correction).
- **R4A1 migration** `2026-07-22_variant_layer_phase4a_r4a_reliable_channel_hub_send.sql` SHA-256 = `aff50426418e75736e80f1e5170c0960056b098a081f44f3225ce32fad0f4e76` — reverified, **matches** the brief's frozen value.
- **R4A2 migration** `2026-07-22_variant_layer_phase4a_r4a2_private_attachment_lifecycle.sql` SHA-256 = `58088531936f13807e47cddde2c5e435858b05585c2ce23123d213cb9c34ed9c` — computed and recorded (was omitted in the R4A2 report; now added there).
- Neither migration was applied or modified.

## 5. Pre-edit integration map (§3)

See the working ledger `phase-04a-channel-hub-r4b-progress.md §C` for the full map. Key findings: the controller view model already emits `sendControl/retryControl/attachControl` as `{truth,event,reason}`; the sanctioned `canWrite` is server `postingState === "enabled"`; the canonical stage IDs arrive via `mapChatRuntimeToStage`; committed attachment descriptors ride on channel-scoped chat reads (`attachSafeChannelHubAttachmentDescriptors`) but were flattened by ChatBlock's normalizer; the reliable entrypoint was deliberately excluded from the runtime barrel.

## 6. Files changed and ownership classification

**New (R4B):** `runtime/send/composerPresentationAdapter.js`, `composerSession.js`, `useReliableComposer.js`, `attachmentAccessTransport.js`, `attachmentAccessController.js`, `useAttachmentAccess.js`; 8 contract suites under `runtime/send/__tests__/`, `runtime/__tests__/stageAdapterAttachment.contract.mjs`, `contracts/__tests__/composerScenes.contract.mjs`; `contracts/fixtures/composerScenes.js`; `switchboard/__harness__/ComposerHarnessApp.jsx` + `composerHarnessEntry.jsx`; `switchboard-composer-harness.html`; this report + progress ledger.
**Edited (R4B, in accepted predecessor files):** `switchboard/SwitchboardComposerFrame.jsx` (controlled rewrite), `SwitchboardMessageList.jsx`, `SwitchboardStage.jsx`, `SwitchboardShell.jsx`, `switchboard.stage.css`, `runtime/SwitchboardRuntime.jsx`, `runtime/stageAdapter.js`; the two R4A isolation contracts (dormancy→mounted flips, §16F); `chatBlock.jsx` (one additive normalizer preservation); R4A2 report (§4 corrections).

## 7. Runtime controller mounting topology (§7)

`SwitchboardRuntime` calls `useReliableComposer({accountId,verseId,roomId,channelId,canWrite,online})` exactly once. The hook owns one `createComposerSession()` per account/Verse lifecycle (recreated + disposed on identity change), subscribes once, and derives the composer UI solely from the mapped view model. `bindScope` binds the exact authorized account/Verse/room/channel; online/offline truth flows from a navigator listener; canonical stage IDs are forwarded from `onStageRuntime` via `observeCanonicalStage`. Components emit typed events only; they never call a transport. No second message array, poller, realtime subscription, presence heartbeat, config-invalidation subscription, or object-store client was added.

## 8. Controller lifecycle and scope binding (§8)

One controller per mount; disposed on unmount/account/Verse change. Channel changes rebind (drafts persist per-target because the identity is unchanged); Floor visits do not disturb the binding; account/Verse changes clear all state. Proven by `composerSession.contract.mjs` (11) and `composerAdversarial.contract.mjs` (16).

## 9. Composer information hierarchy and visual decisions

Preserved the accepted Switchboard composer: attach affordance, message field, send. Added an attachment chip above the row; a failure banner with Retry/Retry-After; a single pending overlay between the stream and the composer foot; honest offline/posting notes below. Minor CSS refinement only (dark-neutral + restrained ember tokens) — no wall/mast/stage/context redesign.

## 10. Draft / send / receipt / reconciliation state mapping (§8.3)

`composerPresentationAdapter.describeDelivery` maps each `RELIABLE_SEND_PHASE` to one honest, non-technical label + non-color tone + live-region politeness: submitting/reconciling = "Sending…"/"appearing…" (polite, pending); accepted-replayed reads "Already sent…" (success, not duplicate); settled = "Sent" (quiet); failures = "Not sent" vs "Delivery uncertain" (assertive, not pending). Internal terms (idempotency/receipt/fingerprint/stage UUID) never appear.

## 11. Pending overlay and canonical duplicate-prevention (§8.4)

Exactly one pending overlay per current scope, rendered in the Stage (not inserted into `ChatBlock` history). `observeCanonicalStage` settles the receipt when the canonical selected-stage source surfaces the receipt's UUID; settlement removes the overlay once. A pending action from another target/account/Verse never appears (proven: adversarial 12, 13; session isolation).

## 12. Retry / offline / reconnect / cancel / abandon UX (§10)

Retry invokes only `controller.retry()` (same frozen identity); 429 shows a calm countdown and keeps Retry disabled before the deadline (bounded 1s timer that only calls `refreshTime`, never auto-sends). Offline-before-dispatch is "not sent" and reconnect never auto-sends; disconnect-after-dispatch is "delivery uncertain". Cancel is a local stop; abandon follows controller identity rules. Terminal errors offer no Retry.

## 13. Attachment selection / stage / progress / verification / ready / failure UX (§9)

One-file hidden native input triggered by a labeled button; local type/size checks are convenience only. The chip shows safe name, media class, bounded size, and truthful state; **real bounded progress only** (indeterminate otherwise — never a fabricated percentage). Remove/replace follow controller rules and are locked during an active send. No object key/bucket/hash/signed URL/stage/action ID is shown.

## 14. Canonical attachment descriptor and authorized access UX (§9.4)

`stageAdapter` surfaces only a sanctioned committed descriptor (UUID id + `access.available`) as a safe `message.attachment`; the message list offers a deliberate **Open**. `useAttachmentAccess` calls the authorized route once, hands the short-lived URL straight to a `noopener` anchor, and retains nothing. No auto-fetch per render; no previews/thumbnails/transcoding. Bounded per-attachment loading/error; 403/404 collapse to one indistinguishable "unavailable".

## 15. Signed-capability non-persistence proof

`attachmentAccessController.contract.mjs` proves the URL is handed to the opener and never enters observable state; `composerBundleIsolation` proves the controller has no `state.set(...url)` and the send/access modules use no `localStorage`/`sessionStorage`. `attachmentAccessTransport.contract.mjs` proves the transport returns only `{url, expiresAt}` and drops bucket/objectKey.

## 16. Control-truth / authority proof (§13)

`canWrite` derives solely from server `postingState === "enabled"` (no role/badge/route inference). Send/Retry/Attach availability come only from controller view-model descriptors; unknown/missing capability renders unavailable. Proven by adapter suite (writable/postingClosed matrix) and bundle isolation (composer generates no identity, calls no transport).

## 17. Keyboard / IME / focus / live-region behavior (§11) — `ACCESSIBILITY_PARTIAL`

Implemented in `SwitchboardComposerFrame`: Enter sends when valid and not composing; Shift+Enter newlines; `compositionstart/end` guards IME; repeated Enter/click while submitting yields one action; Escape does not discard the draft; Send/Retry/Attach/Remove/Open are real buttons with accessible names; focus returns to the composer after Send; polite status for progress, assertive only for actionable failure; Retry-After is not a live-region hot loop; `prefers-reduced-motion` respected. The node live-region matrix and real DOM keyboard/focus suite both pass. Labelled `ACCESSIBILITY_PARTIAL` because full AT/axe certification remains R6.

## 18. Responsive matrix (§12)

Composer refinements target 1440 / 1280 / 1024 / 768 / 390 / 320 / 200%-zoom. Long filenames/text/errors wrap (ellipsis + wrap); the attachment chip is bounded; touch targets ≥ the accepted sizing; no duplicate composer or secondary dock. Natural-scale capture and inspection are complete; §39.2 catalogs the evidence.

## 19. Visual parity comparison against R3A/R3B

The wall/mast/stage/context system is unchanged; only the composer foot, attachment chip, pending overlay, and message-attachment card are added, using existing tokens. No redesign.

## 20. Deterministic fixture catalog (§15)

`contracts/fixtures/composerScenes.js` — 30 scenes (01…30) mapping the exact §15 list, built by mapping controller-shaped view models through the production adapter (cannot drift). Verified by `composerScenes.contract.mjs` (6): full unique coverage, frozen/deterministic, adapter-shaped, and no signed URL / bucket / object key / hash / stage id / expiry / token.

## 21. Natural-scale evidence catalog and paths

The preview harness (`switchboard-composer-harness.html`) renders every scene at every width. The certified 32-PNG natural-scale evidence set and its audit/fix/re-test record are cataloged in §39.2.

## 22–26. Test architecture and results

- **A. Pure adapter/view-model** — `composerPresentationAdapter.contract.mjs` **18/18**.
- **B. Session/integration core** — `composerSession.contract.mjs` **11/11** (one construction/subscription/disposal, exact scope binding, one event per user event, controller-owned identity, reconciliation, cross-scope isolation, bounded countdown).
- **Adversarial (§17)** — `composerAdversarial.contract.mjs` **16/16**.
- **Attachment** — `attachmentAccessTransport.contract.mjs` **6/6**, `attachmentAccessController.contract.mjs` **5/5**, `stageAdapterAttachment.contract.mjs` **3/3**.
- **Fixtures (§15)** — `composerScenes.contract.mjs` **6/6**.
- **Source/bundle isolation (§16E)** — `composerBundleIsolation.contract.mjs` **21/21**; R4A dormancy gates transitioned to mounted-truth with safety invariants retained — `reliableSendIsolation` **17/17**, `reliableAttachmentIsolation` **16/16**.
- **C. Keyboard/focus/browser (DOM)** — **20/20 GREEN**. **D. Visual** — **34/34 GREEN**, 32 inspected PNGs. See §39.

## 27. R4A1/R4A2 and R1–R3 regression results (§16F)

FE: every channel-hub node contract GREEN (21/21 files; controller 23, attachment controller 7, runtime controller 21 [pre-existing timer flake noted], runtime isolation pass, view model 27, R1B fixtures, wall summary). BE (R4B changed zero backend/DB): reliable-send service 14, handler 5, private-attachment lifecycle 12, adapter schemas 14, presentation selection 17, wall summary 0-fail. The R4A1/R4A2 **PG proofs** are DB invariants unaffected by a frontend-only change and are R4A-owned. **Vite build GREEN**; **eslint clean** on all R4B files.

## 28. Lint / build results

`eslint` exit 0 on all R4B source; `vite build` green (~15s); production `dist` excludes all fixture/harness markers and includes the mounted reliable-send + attachment endpoints.

## 29. Authority / privacy / adversarial matrix

No content logging or analytics added. No message text, filename beyond the visible surface, signed URL, bucket/object key/hash, or internal ID is logged or exposed as a DOM data attribute for testing. Adversarial coverage: §17 items 1,3–18,21–25 proven at session level; 2 (IME) + focus in the completed DOM suite; 19,20,26–30 proven in the adapter/access/stage/isolation suites.

## 30. Deviations and bounded fixes

1. **Isolation-gate transition (§16F, narrow + explained):** the R4A dormancy checks in the two isolation contracts were flipped to their mounted-truth (one controller mounted, transport enters bundle, controlled composer, committed-descriptor surfacing); every safety invariant (memory-only, no Supabase, no poller/auto-retry, one endpoint, legacy reachable, force-RLS) was retained, and the "no timer" check narrowed to the behavior-authority controller so the bounded Retry-After countdown is allowed.
2. **Smallest shared-owner edit (§3.10/§7):** one additive change to `chatBlock.jsx`'s attachment normalizer preserves the committed descriptor's `id`/`mediaClass`/`sizeBytes`/`access` (+ `mimeType` in the type chain). Legacy `{name,type,url}` rendering is byte-unchanged.

## 31. Findings by severity

- **P0/P1:** none.
- **Pre-existing (not R4B):** `switchboardRuntimeController.contract.mjs › "foreground timer pauses hidden…"` is a flaky R3B real-timer/visibility test on `wallSummaryController` (fails ~2/4 runs; untouched by R4B). Flagged for owner; out of R4B's presentation lane.

## 32. Residual risks / deferred continuity

Popup-blocker behavior of the attachment opener remains a benign browser-runtime nuance for R6. Full AT/axe certification remains R6. People/Material/Reference live data, owner setup, and remaining Command consolidation remain R5. The optional secondary dock remains R7.

## 33. Owner visual / interaction review instructions (§23)

Preview command (deterministic, no production access):
```
cd rora-frontend && npm run dev
# open  http://localhost:5173/switchboard-composer-harness.html
# deep link a scene/width:  ?scene=16_retry_after_waiting&vp=390&chrome=0
```
Recommended order: text draft → Send → reconciliation; lost/ambiguous → same-action Retry → replay → settle; offline before / disconnect after; attachment select → upload → verify → Send → committed; rejection + retryable upload failure; canonical Open success/failure; target switch with independent drafts; posting-disabled/read-only; 1440 dense; 768 ribbon; 390 phone; 320 long filename/error; 200% zoom; legacy fallback. Checklist (§23): composer feels part of the Switchboard, delivery truth is non-technical, ambiguous vs known-failed distinct, Retry deliberate/safe, attachment progress calm/honest, pending never duplicates canonical, phone feels designed, the Verse stays the domain.

## 34. R5 handoff and preserved phase boundaries

R5 connects live People/Material/Reference, owner setup, profile/Resource intents, and remaining Command consolidation. R4B leaves `people={null}`/`material={null}`/`reference={null}`, no secondary dock, no roles/reactions/edit/delete/mute/notices. The reliable controller, transports, and access route are the R5 substrate — unchanged.

## 35. Future production prerequisite / order summary (no execution)

Per brief §24 (unchanged, not executed): verify both migration checksums + schema preflight; provision the private bucket (deny public reads); apply R4A1 then R4A2; verify tables/RLS/grants/zero data change; deploy backend while Switchboard stays unselected; smoke-test with cleanup disabled; deploy R4B frontend; select Switchboard on an isolated certification Verse; certify created/replayed/lost/reconciliation/attachment/access/legacy; enable cleanup deliberately; broaden only after success. Always end a reapply chain with R4A2.

## 36. Rollback / removal posture

R4B is additive and reversible: unmounting is reverting `SwitchboardRuntime` to the honest-dormant `composerState()` and the two isolation-gate edits; no migration, bucket, flag, deploy, or data change occurred. The controller/transports/access modules are inert until mounted.

## 37. No-commit / no-push / no-deploy / no-production statement

No commit, push, deploy, migration application, bucket provisioning, cleanup enablement, flag change, production Verse selection, or authenticated production session occurred. All work is local against deterministic fixtures, mocked endpoints, and the local Vite build.

## 38. R4B and combined R4 gate recommendation

**R4B: GREEN. Combined R4: GREEN** (R4A1 reliable text + R4A2 private attachments + R4B composer/interaction). The DOM, visual, timer-stability, and carried cross-origin `Retry-After` exposure conditions are closed.

---

## 39. R4B Certification Closure (§§16C DOM + §16D visual, per `docs/parking.md`)

The §16C DOM/browser suite and §16D natural-scale visual audit — originally deferred — are now complete. All work ran locally against deterministic fixtures/mocks and a disposable embedded-PostgreSQL cluster; no production/commit/push/deploy/migration occurred.

### 39.1 Real DOM/browser interaction suite (§16C)

`rora-frontend/tests/visual/switchboard-r4b.spec.ts` drives the **mounted production runtime** (the R3B integration harness → real `Verse → SwitchboardRuntime → SwitchboardComposerFrame`) with Playwright-supplied reliable-send / attachment-stage / attachment-access / canonical-read HTTP. Not static markup, not a pure controller test.

Command:
```
cd rora-frontend && npx playwright test switchboard-r4b.spec.ts
```
Result: **20 passed**. Proven behaviors: Enter sends exactly once with the frozen payload; Shift+Enter newlines without sending; IME composition Enter does not send (and a normal Enter after does); repeated Enter/click while submitting yields one action; focus returns to the composer after Send; file select shows a chip + stages, remove clears, replace swaps; a locally-invalid file type surfaces an honest rejection; attachment-only send once staged; Retry-After keeps Retry disabled before its deadline and its countdown is not inside a live region (with the CORS expose-header); a 429 without the expose-header degrades safely to an immediate same-identity retry; offline-before-dispatch shows offline truth + preserves the draft + reconnect never auto-sends; disconnect-after-dispatch is ambiguous; a created send settles on canonical arrival with no duplicate bubble; canonical arriving before the receipt settles directly; ambiguous delivery offers a same-action Retry that replays and settles; channel switching keeps per-target drafts isolated; committed-attachment Open calls the authorized route and hands the URL to the browser without retaining it; Open 403/404 collapse to one indistinguishable failure; keyboard-only send; and the legacy presentation uses the unchanged legacy sender (never the reliable endpoint).

### 39.2 Natural-scale visual evidence (§16D)

`rora-frontend/tests/visual/switchboard-r4b-evidence.spec.ts` captured **32 PNGs** under `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r4b-evidence/` (34 captures; the two long-content phone frames share the required set). Command:
```
cd rora-frontend && npx playwright test switchboard-r4b-evidence.spec.ts
```
Catalog — reference width 1440: `1440-text-draft`, `-submitting`, `-created-reconciling`, `-replayed`, `-settled`, `-ambiguous-retry`, `-offline-before`, `-disconnect-after`, `-attachment-upload`, `-attachment-verifying`, `-attachment-ready`, `-attachment-rejection`, `-attachment-retryable-failure`, `-committed-attachment`, `-attachment-access-states`, `-posting-disabled`, `-dense-conversation`, `-legacy-fallback`. Responsive parity (text-draft + committed-attachment) at `1440/1280/1024/768/390/320/zoom_200`. Long filename/error on `390` and `320`. Each capture asserts zero horizontal page overflow.

**Audit → Fix → Re-Test findings (all fixed):**

1. **[production defect] Committed-attachment media glyph overlap.** The message attachment glyph rendered the full `mediaLabel` as text inside the R3A icon-box rule, overlapping the filename and duplicating the meta "kind". Fix: styled `.sbw-msg-attach-glyph` as a compact media badge and removed the redundant meta kind (`SwitchboardMessageList.jsx` + `switchboard.stage.css`). Re-capture clean.
2. **[interaction defect] Silent local file rejection.** A locally-invalid file (type/size/count) was dropped with no UI and an unhandled promise rejection. Fix: `onPickFiles` catches the controller rejection and shows a calm `.sbw-composer-attach-reject` note (`SwitchboardComposerFrame.jsx`). DOM-tested.
3. **[a11y defect] Retry-After live-region loop.** The countdown Retry button was inside the assertive live region, so every 1s tick would re-announce. Fix: the `aria-live` now wraps only the failure message; the Retry control is a sibling (`SwitchboardComposerFrame.jsx`). DOM-tested (no assertive ancestor).
4. **[harness fidelity] Raw native file input + narrow phone textarea.** The composer harness did not import `switchboard.shell.css`, so `.sbw-visually-hidden` was absent — the raw `<input type=file>` showed and consumed row width, squeezing the phone textarea. Production always loads `switchboard.shell.css` (the Shell imports it), so this was harness-only; fixed by adding the import so the evidence is faithful.

### 39.3 Attachment popup / open-and-forget behavior

Open uses a transient `<a target="_blank" rel="noopener noreferrer">` clicked after the awaited access call; the short-lived signed URL is handed to the browser and never stored. DOM proof: the anchor click records exactly the signed URL once and the DOM contains no signed URL afterward; `attachmentAccessController.contract.mjs` proves the URL never enters observable state. Popup nuance: in the tested path the async anchor click is not blocked; an aggressive popup blocker could defer a post-`await` open — a benign runtime nuance deferred to R6 (retry re-issues a fresh short-lived capability; nothing is retained).

### 39.4 Retry-After cross-origin CORS closure

**Root cause (verified in-browser):** `VITE_BACKEND_URL=https://api.rorasocial.com` makes all API calls cross-origin. The backend sets `Retry-After` on 429 (`reliableSendRoutes.js:27`, `attachmentRoutes.js:26`) but does not send `Access-Control-Expose-Headers: Retry-After`, so the browser hides the header from JS. Confirmed by probes: native `XMLHttpRequest.getResponseHeader("retry-after")` returns `"3"`, but axios `error.response.headers` contains only `content-length`/`content-type`; adding `Access-Control-Expose-Headers: Retry-After` to the mocked 429 makes axios read `"3"` (`headers["retry-after"]` works once exposed).

**Impact:** cross-origin, the 429 countdown is not shown and Retry is immediately available. This is **SAFE** — retry reuses the frozen action identity and the server re-gates a too-early retry; no duplicate send, no data change, no RED behavior. The frontend deadline-gating logic is proven correct with the expose-header simulated (countdown disables Retry before the deadline, no live-region loop) and the safe degradation is proven without it.

**Closed 2026-07-23 in the bounded R5A prerequisite:** the shared backend CORS middleware now declares `exposedHeaders: ["Retry-After"]`. Origins, credentials, methods, rate limits, response values, idempotency, retry semantics, auth, CSRF, and storage behavior are unchanged. Backend syntax passed, and the focused real-browser/Axios R4B case passed **1/1**, proving `error.response.headers["retry-after"]` is readable and the countdown remains disabled before its deadline.

### 39.5 Flaky R3B timer test — root cause and correction (task 3)

`switchboardRuntimeController.contract.mjs › "foreground timer pauses hidden and refreshes once on visibility/reconnect"` failed intermittently at the `timers.at(-1).ms === 30_000` assertion. **Root cause = nondeterministic real time, not runtime logic:** the controller used the real `Date.now()`; the post-fetch `startTimer()` (no `resetRefresh`) computes `delay = nextRefreshAt - now()`, so any real millisecond elapsing between the reset-refresh `startTimer` and the post-fetch `startTimer` produced 29999 instead of 30000. **Fix (no delays added, nothing weakened):** (a) inject a fixed clock (`now: () => fixedMs`) into the controller under test so the delay is a pure function of a stable clock; (b) as a robustness improvement, `setVisible`/`setOnline` now **return** the already-existing refresh promise so the test awaits the refresh deterministically instead of racing a bare `setTimeout(0)` for the `calls` assertions (behavior unchanged — the refresh still runs when the result is ignored). Stability: **40/40** consecutive runs pass.

### 39.6 Full re-run results (task 4)

- **R4B DOM suite** `switchboard-r4b.spec.ts` — **20/20**.
- **R4B visual evidence** `switchboard-r4b-evidence.spec.ts` — **34/34**, 32 PNGs, zero horizontal overflow.
- **R5A prerequisite re-run (2026-07-23)** — the two suites passed together **54/54** after the shared CORS exposure fix. A stale R3A harness assertion that still inspected the pre-R4B flat `composerState` shape was corrected to inspect the mounted `{ composer, actions }` contract; `switchboardViewModel.contract.mjs` then passed **27/27**. This was a test/audit mismatch, not a runtime behavior change.
- **R3A / R3B browser suites** — re-run; the R3B "inert composer" assertion was updated to the R4B mounted truth (Send disabled only for an empty draft; becomes a real control on input; R5 context toggles and R7 dock still absent) — the R3B analog of the isolation-gate flips.
- **R4A1/R4A2 PostgreSQL/storage/worker proofs** — reliable-send **40/40**, private-attachment **32/32**, security-authority **5/5**, wall-summary green, presentation-CAS **5/5** (embedded PostgreSQL; expected fail-closed `ERROR` lines are assertions).
- **R4A/R1–R3 contracts** — reliable-send service **14**, handler **5**, attachment lifecycle **12**, adapter schemas **14**, presentation selection **17**, wall summary contracts green.
- **All FE channel-hub node contracts** — **21/21 files** (adapter 18, session 11, adversarial 16, access-transport 6, access-controller 5, bundle-isolation 21, stage-attachment 3, fixtures 6, controller 23, runtime-controller now-stable, view model 27, flipped isolation gates 17+16).
- **ESLint** — clean (0 errors) on all R4B source. **Vite build** — green. **Bundle isolation** — 21/21; dist excludes all fixture/harness markers and includes the mounted endpoints.

### 39.7 Final gate recommendation

**R4B: GREEN** — every §21 exit gate is met: all browser/DOM tests pass, visual evidence is captured and inspected, no unresolved frontend UX defect remains, attachment Open works in the real browser without URL retention, the timer test is deterministic, and regressions/build/lint/isolation are green. **Combined R4 (R4A1 + R4A2 + R4B): GREEN.** The former CORS prerequisite is closed in §39.4. No R4A frozen contract was altered; no production/commit/push/deploy/migration occurred.
