# Variant Layer Phase 4A-R4B — Working Progress Ledger (IN PROGRESS, NOT A CLOSURE REPORT)

**doc_key (working):** `variant_layer_phase_04a_r4b_opus_switchboard_composer_interaction_progress`

**Status:** IN PROGRESS. This is a living execution ledger, not the §22 closure report. The final report is authored only at the GREEN gate.

**Executor:** Claude Code Opus 4.8
**Binding brief:** `docs/parking.md` (the R4B packet; note the owner referenced it as `parking3.md`, which is empty in the worktree — its HEAD content is the Phase 3 brief. Corrected source = `docs/parking.md`.)
**Baseline branch / HEAD:** `main` / `29a940c6`
**No commit / push / deploy / migration / production action has occurred or will occur in R4B.**

---

## A. Soundness verification (COMPLETE — brief is SOUND, execution authorized)

Every premise of the brief verified against real source:

| Claim | Verified |
| --- | --- |
| R4A1 reliable text send subsystem exists | `backend-logic/verseArch/channelHub/send/*` (handler/service/model/routes/dbCodes) ✓ |
| R4A2 private attachment lifecycle exists | `backend-logic/verseArch/channelHub/attachments/*` (handler/service/model/storage/inspection/projection/cleanupWorker) ✓ |
| FE reliable controller (dormant) exists | `channel-hub/runtime/send/reliableSendController.js` exports `createReliableSendController`, `RELIABLE_SEND_PHASE`, `ATTACHMENT_STAGE_PHASE` ✓ |
| Entrypoint intentionally excluded from bundle | `runtime/send/index.js` documents it; `runtime/index.js` barrel does NOT re-export `./send/*` ✓ |
| `SwitchboardRuntime` does not mount controller; Send/Retry/Attach honestly unavailable | `SwitchboardRuntime.jsx:68-90` `composerState()` fakes all three controls as `honestly_unavailable` "prepared for R4B but is not mounted yet" ✓ |
| Canonical stage source = `ChannelStageBlock -> ChatBlock`, observed for reconciliation | `SwitchboardRuntime.jsx:296-304` `onStageRuntime` → `mapChatRuntimeToStage` ✓ |
| R3A component system present | full `switchboard/*` tree (Shell/Stage/MessageList/ComposerFrame/Control/adapters/harness/css) ✓ |
| R4A1 migration SHA-256 = `aff5042…f0d0f4e76` | independently `sha256sum`-confirmed — MATCHES brief §4.3 ✓ |
| R4A2 migration exists | `…r4a2_private_attachment_lifecycle.sql`, SHA-256 `5808853…cb9c34ed9c` ✓ |
| R4A1 + R4A2 reports present | both under `docs/reports/self-verse-variant-layer/` ✓ |

## B. §4 Bounded predecessor corrections (COMPLETE)

1. R4A2 report doc key corrected: `…_private_attachment_lifecycle` → `…_private_attachment_lifecycle_report` (marked R4B bounded correction). ✓
2. R4A2 own-migration SHA-256 recorded in R4A2 report: `5808853…cb9c34ed9c` (was omitted; predecessor only recorded the R4A1 checksum). ✓
3. R4A1 migration checksum reverified = `aff5042…f0d0f4e76` (matches). ✓

## C. §3 Pre-edit integration map (COMPLETE)

1. **R4A entrypoint** — `runtime/send/index.js` re-exports controller + `reliableSendTransport.js` (pure) + `browserReliableSendTransport.js` (`reliableSendTransport` = real Axios/CSRF transport) + `scopedDraftMemory.js`.
2. **Controller lifecycle** — `createReliableSendController({transport,uuidGenerator,createAbortController,draftMemory,clock})`; `subscribe(fn)` immediately emits + returns unsubscribe; `bindScope({accountId,verseId,roomId,channelId},{isOnline,canWrite})`; `dispose()`. Methods: `setDraftText`, `setReplyTarget`, `selectAttachments(files)`, `retryAttachment`, `removeAttachment`, `send`, `retry`, `cancel`, `abandon`, `observeCanonicalStage({verseId,roomId,channelId,messageIds})`, `setOnline`, `setWriteAvailable`, `refreshTime`, `getViewModel`.
3. **View-model fields** — frozen `{version,phase,scope,draft:{text,replyToMessageId,attachments[0..1]:{phase,name,mimeType,sizeBytes,progress,stageId,expiresAt,failure}},canSubmit,offline,sendControl,retryControl,attachControl (each {truth,event,reason}),pendingMessage:{text,replyToMessageId,delivery},receipt,acceptedStatus,failure:{category,retryable,ambiguous,retryAfterMs,delivery,reason},attemptCount}`.
4. **Canonical message IDs** — from `mapChatRuntimeToStage(runtime,{verseId,roomId,channelId})` → `stage.messages[].id` (numeric OR UUID). Feeds `observeCanonicalStage`. NOTE/RISK: `observeCanonicalStage` filters `messageIds.filter(uuid)` (UUID-only) while receipt `messageId` is a UUID — settlement-by-id needs the canonical `ChatBlock` runtime to surface the reliable message's UUID. Must verify ChatBlock message-id shape during §8/§9 (adversarial §17.7-10). Committed attachment descriptors are currently STRIPPED by `stageAdapter.js:50-51` — R4B must surface them for §9.4.
5. **`canWrite`** — server/stage control truth. Current runtime derives `postingLabel` from `stageIdentity.postingState`; the sanctioned write truth for the composer must come from the stage/control envelope, not role. (Resolve exact field in §8 — candidate: `stageIdentity.postingState !== disabled/read_only` gated by stage control envelope; confirm the server-derived `canWrite` source.)
6. **Composer ownership** — `SwitchboardComposerFrame.jsx` owns textarea/Send/Attach/failure note; `SwitchboardMessageList.jsx` owns message rows (pending overlay + canonical attachment target). `SwitchboardStage.jsx:120-126` spreads `composerState` onto the frame.
7. **Fixtures to extend** — `contracts/fixtures/switchboardScenes.js`, `fixtureFactory.js`, `acceptanceMatrix.js`; harness `switchboard/__harness__/harnessScenes.js`, `runtime/__harness__/*`.
8. **Focus/live-region** — Shell focus recovery `SwitchboardShell.jsx:85-107` (recover focus when open stage disappears); keep stable. Composer must not steal focus on reconciliation/target change.
9. **Bundle gate** — `runtime/index.js` omits `./send/*`. R4B makes the entrypoint enter the bundle through ONE Switchboard branch (the mounted composer container). Change is narrow + explained (exit gate E).
10. **Smallest shared-owner edit** — `SwitchboardRuntime.jsx` replaces fake `composerState()` with a controller-mounting child; wire `observeCanonicalStage` in `onStageRuntime`. Thread new composer props through Shell→Stage→ComposerFrame + MessageList pending/attachment.

**Adapter-shape divergence (known):** controller controls are `{truth,event,reason}`; `switchboardViewModel.normalizeControl` expects `{truth,action}`. The composer presentation adapter maps `event`→controller-method binding (`send`/`retry`/`attach`). Transport has NO attachment-access method → R4B adds a small read-only access transport for §9.4 (backend route `GET /verses/:id/channel-hub/messages/:messageId/attachments/:attachmentId/access`).

## D. Planned implementation architecture

- `runtime/send/composerPresentationAdapter.js` (PURE) — controller view model → composer props/events + canonical attachment descriptor mapping. (Test suite A.)
- `runtime/send/useReliableComposer.js` (hook) — constructs ONE controller, subscribes, binds scope, forwards online/offline, `observeCanonicalStage`, disposes; exposes VM + typed callbacks. Injectable controller/transport factory for tests.
- `switchboard/SwitchboardComposerFrame.jsx` — becomes controlled (value/onChange, Enter/Shift+Enter/IME, real Send/Attach + hidden file input, attachment chip, failure + real Retry + Retry-After countdown) — visual language preserved.
- `switchboard/SwitchboardMessageList.jsx` — one pending/reconciling overlay (not inside canonical history) + committed attachment descriptor row with deliberate Open/Download (short-lived capability, no URL retention).
- `runtime/send/attachmentAccessTransport.js` — read-only authorized access for §9.4.
- `runtime/SwitchboardRuntime.jsx` — mount the container; wire `observeCanonicalStage`; import from `./send/index.js` (bundle entry).

## E. Execution phases (checklist)

- [x] P0 Soundness + §4 corrections + integration map
- [x] P1 Pure composer presentation adapter + suite A — `composerPresentationAdapter.js` + `__tests__/composerPresentationAdapter.contract.mjs` **17/17 GREEN**
- [x] P2 Hook + controlled composer + mount + suite B-core — **GREEN**
      - New: `runtime/send/composerSession.js` (pure session manager; browser transport injected by the hook, never imported here so Node contracts run), `runtime/send/useReliableComposer.js` (React hook; one session per account/Verse, disposes on unmount), `runtime/send/__tests__/composerSession.contract.mjs` (**11/11**).
      - Rewired: `switchboard/SwitchboardComposerFrame.jsx` → controlled (value/onChange, Enter/Shift+Enter/IME, real Send/Attach+hidden file input, attachment chip w/ real-progress-only bar, failure + Retry-After countdown, honest offline/posting notes); `switchboard/SwitchboardStage.jsx` → single pending/reconciling overlay between stream and composer foot (§8.4); `runtime/SwitchboardRuntime.jsx` → mounts ONE controller via the hook (bundle-entry branch, exit gate E), navigator online/offline tracking, `observeCanonicalStage` wired into `onStageRuntime`, server `canWrite = postingState === "enabled"`; adapter gained `writable`/`postingClosed`.
      - **Isolation gate flips (§16F, narrow + explained):** `reliableSendIsolation.contract.mjs` (dormancy→mounted: one controller mounted, transport enters bundle, placeholder removed, controlled composer; "no timer" narrowed to the behavior-authority controller so the bounded Retry-After countdown is allowed but poller/auto-retry stays forbidden) **17/17**; `reliableAttachmentIsolation.contract.mjs` (mounted + real one-file attach control) **16/16**.
      - **Vite build GREEN** (17s) — JSX wiring compiles; dist now contains `channel-hub/messages/send`. Full CH node contract sweep + contracts-dir fixtures **all GREEN, zero regressions**.
      - Deferred to P3: `stageAdapter.js` still strips committed attachment descriptors (attachment-isolation check 30 still guards this until P3 surfaces them).
- [x] P3 Attachment UI + canonical descriptor + access transport (§9.4) — **GREEN**
      - DONE: ChatBlock normalizer additive preservation (`id`/`mediaClass`/`sizeBytes`/`access` + `mimeType` in type chain; legacy byte-unchanged); `stageAdapter` surfaces the committed descriptor (UUID id + `access.available`) as safe `message.attachment`; `SwitchboardMessageList` renders it with authorized Open + per-attachment loading/error; `attachmentAccessController.js` (pure open-and-forget, no URL retention) + `useAttachmentAccess.js` (browser anchor opener + Axios transport) + `attachmentAccessTransport.js`; threaded `attachmentAccess` runtime→Shell→Stage→MessageList.
      - Tests: `attachmentAccessTransport.contract.mjs` **6/6**, `attachmentAccessController.contract.mjs` **5/5**, `stageAdapterAttachment.contract.mjs` **3/3**; attachment-isolation check-30 flipped (R3B omission → R4B surfacing) **16/16**; runtime-isolation now 20 modules (pass). **Vite build GREEN**; bundle contains send + attachments/stage + attachment-access endpoints.
      - **Pre-existing flake noted (NOT R4B):** `switchboardRuntimeController.contract.mjs` › "foreground timer pauses hidden…" fails ~2/4 runs — an R3B real-timer/visibility test on `wallSummaryController` (untouched by R4B). Flag for owner; out of R4B's presentation lane.
      - **Integration finding (resolved):** channel-scoped chat reads apply `attachSafeChannelHubAttachmentDescriptors` (`verseService.js:9427`) → each message carries `attachments:[{id,name,mediaClass,mimeType,sizeBytes,access:{available:true}}]` (no url/key/hash — access is deferred to the route). BUT `chatBlock.jsx` normalizer (`:284-317`) flattens attachments to `{name,type,url}`, dropping `id`/`mediaClass`/`sizeBytes`/`access`. So the descriptor reaches ChatBlock but is stripped before the runtime observer emits it.
      - **Plan:** (1) minimal ADDITIVE edit to the ChatBlock normalizer — preserve `id`/`mediaClass`/`sizeBytes`/`access` (+ add `mimeType` to the `type` fallback); legacy rendering (name/type/url) byte-unchanged (the "smallest shared-owner edit", §3.10/§7). (2) `stageAdapter.mapChatRuntimeToStage` surfaces committed descriptors (UUID `id` + `access.available`) as a safe `message.attachment` (ends R3B's intentional omission — update attachment-isolation check 30 like the P2 dormancy flips). (3) new `runtime/send/attachmentAccessTransport.js` (read-only GET `…/messages/:messageId/attachments/:attachmentId/access` → `{version:1, access}`; no retention). (4) `SwitchboardMessageList` renders the committed attachment with a deliberate Open/Download that calls the access transport once, opens via safe browser semantics, retains no URL; bounded per-attachment loading/failure. (5) suites: canonical-attachment adapter mapping + access transport classification/no-retention.
      - Access handler returns `{ version:1, access }` (200); errors are content-free with `code`.
      - **DONE this pass:** `runtime/send/attachmentAccessTransport.js` (read-only GET; returns only `{url,expiresAt}`; 403/404 collapse to one indistinguishable `unavailable`; strict UUID validation; no retention) + `__tests__/attachmentAccessTransport.contract.mjs` **6/6 GREEN**.
      - **Remaining P3 (next pass, interdependent):** ChatBlock normalizer additive preservation → `stageAdapter` surfacing → `SwitchboardMessageList` Open/Download wiring (open-and-forget hook) → canonical-attachment adapter test + attachment-isolation check-30 flip.
- [x] P4 Pending overlay (P2) + reconciliation + adversarial suite (§17) — `composerAdversarial.contract.mjs` **16/16 GREEN** (double-activation→one action, frozen retry payload, identity reuse, terminal conflict, lost→replayed, canonical before/after/never, target/account change mid-send, offline before/after, no auto-send on reconnect, 429 deadline, malformed receipt, attachment retry/replace/lock, attachment-only, created-vs-replayed). DOM cases (IME/focus) → browser suite.
- [x] P5 Keyboard/IME/focus/live-region (§11) — implemented in P2 ComposerFrame (Enter/Shift+Enter/IME composition guard, focus-after-send, aria-labels, aria-live). Node-verifiable live-region matrix added to suite A (**18/18**). DOM certification → Playwright (P8).
- [x] P6 30 deterministic fixtures (§15) — `contracts/fixtures/composerScenes.js` (adapter-mapped, no secrets) + `contracts/__tests__/composerScenes.contract.mjs` **6/6 GREEN** (coverage/determinism/no-leak). Harness rendering → P8.
- [x] P7 Source/bundle isolation (§16E) + regression floor (§16F) + lint/build — **GREEN**
      - `runtime/send/__tests__/composerBundleIsolation.contract.mjs` **21/21** (one mount; no transport/storage/UUID/persistence/legacy-uploader in composer; access deliberate-only + no URL retained; fixtures/harness absent from dist; legacy sender reachable; R5/R7 inactive).
      - FE floor: all channel-hub node contracts GREEN (incl. flipped isolation gates), **eslint clean** on all R4B files, **Vite build GREEN**, dist clean.
      - BE floor (R4B changed zero backend): reliable-send service **14**, handler **5**, private-attachment lifecycle **12**, adapter schemas **14**, presentation selection **17**, wall summary 0-fail. PG proofs are R4A-owned DB invariants unaffected by a frontend-only change (not re-run).
- [~] P8 Visual/browser (§12/§16C/§16D) — capture DEFERRED to joint certification per owner. **Preview harness DELIVERED**: `switchboard/__harness__/ComposerHarnessApp.jsx` + `composerHarnessEntry.jsx` + `switchboard-composer-harness.html` (dev-only, NOT a build input; renders all 30 scenes × 7 viewports; eslint clean; absent from production dist). Baseline CSS for chip/progress/pending/message-attachment added to `switchboard.stage.css` (+reduced-motion). DOM keyboard/focus + natural-scale screenshots run at the joint session.
- [x] P9 §22 closure report — `phase-04a-channel-hub-r4b-switchboard-composer-interaction-report.md` (all 38 sections). **Verdict: GREEN for all logic/authority/isolation/regression/bundle/lint gates, pending owner joint visual/interaction acceptance.**

---
## CERTIFICATION CLOSURE (docs/parking3.md) — COMPLETE
- **§16C DOM/browser suite** `tests/visual/switchboard-r4b.spec.ts` **20/20** against the mounted production runtime (R3B integration harness). All required behaviors proven.
- **§16D visual evidence** `tests/visual/switchboard-r4b-evidence.spec.ts` **34/34**, **32 PNGs** in `…/phase-04a-channel-hub-r4b-evidence/`, inspected. Audit→Fix→Re-Test found + fixed: (1) committed-attachment glyph overlap [production defect], (2) silent local file rejection, (3) Retry-After countdown inside live region, (4) harness `.sbw-visually-hidden` fidelity (raw file input + narrow phone textarea).
- **Retry-After CORS finding (reported, outside R4B authority):** cross-origin (`VITE_BACKEND_URL=https://api.rorasocial.com`) the backend sets `Retry-After` on 429 but omits `Access-Control-Expose-Headers: Retry-After` → browser hides it → no countdown, retry immediately available (SAFE: same-identity, server re-gates). Frontend logic proven correct with the expose-header simulated. Fix = one-line backend CORS header (not executed).
- **Timer flake FIXED + deterministic 40/40:** root cause = real-clock drift on the exact-30000ms delay assertion; fix = injected fake clock + awaitable `setVisible`/`setOnline` refresh (no delays added, nothing weakened).
- **Re-run:** R4A PG proofs (reliable-send 40, attachment 32, security 5, presentation-CAS 5, wall green), backend contracts green, FE contracts 21/21, eslint clean, build green, bundle isolation 21/21. R3A/R3B browser suites re-run (R3B "inert composer" updated to R4B mounted truth).
- **Verdict: R4B GREEN; combined R4 GREEN** with one scoped production prerequisite (backend CORS expose-header). Report §39 has the full record.

## FINAL STATUS — R4B implementation COMPLETE (pending deferred joint visual/interaction certification)
- New R4B tests: adapter 18, session 11, adversarial 16, access-transport 6, access-controller 5, bundle-isolation 21, stage-attachment 3, scenes 6 = **86 GREEN**; flipped isolation gates send 17 + attachment 16 GREEN. FE sweep 21/21 files, eslint clean, Vite build GREEN, dist clean. BE R4A contracts GREEN (unchanged).
- No commit/push/deploy/migration/production action taken.
- Pre-existing predecessor flake flagged: `switchboardRuntimeController` timer test (not R4B).
