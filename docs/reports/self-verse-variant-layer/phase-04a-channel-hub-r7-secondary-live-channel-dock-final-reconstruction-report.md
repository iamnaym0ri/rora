# Phase 04A Channel Hub R7 — Secondary Live Channel Dock Final Reconstruction Report

Status: **R7 GREEN — LOCAL IMPLEMENTATION AND CERTIFICATION COMPLETE**

Local reconstruction date: 2026-07-23

Production work: **none authorized and none performed**

Migration work: **none authorized and none planned**

## 1. Binding source precedence

R7 is governed, in descending order, by:

1. the explicit R7 product and engineering decisions in `docs/parking3.md`;
2. `AGENTS.md`;
3. `docs/variant-layer-docs/variantContext.md`;
4. the governing Variant Layer blueprint v3;
5. `docs/variant-layer/DECISIONS.md`;
6. the Channel Hub master implementation packet in `docs/instructions.md`;
7. accepted R0–R6B reports and evidence;
8. repository reality.

The older Switchboard concept art includes an extra dock composer. R7 explicitly supersedes that depiction: the Secondary Live Channel Dock is a read-forward projection and must not create a second composer or second chat runtime.

## 2. Pre-edit worktree classification

The repository was already dirty when R7 began. Existing modified and untracked paths are accepted R0–R6 lineage, documentation packets, and evidence unless an R7 diff later identifies a new path explicitly. They must not be reverted, reformatted wholesale, or attributed to R7.

Accepted pre-existing groups:

- backend Channel Hub reliable send, attachment, Context, security, background-worker, and dependency-closure work;
- frontend Switchboard runtime, wall, Stage, reliable composer, attachment, Context, harness, and evidence work;
- governing design/instruction/parking documents;
- R0–R6 reports and evidence;
- the three accepted SQL artifacts listed below.

R7 will use small additive modules and narrowly scoped edits at the existing Channel Hub seams. Unrelated backend functions are out of scope.

## 3. Accepted SQL integrity baseline

The accepted production SQL artifacts exist in `backend-logic/scripts/sql/` and had these pre-edit SHA-256 hashes:

| Artifact | Pre-edit SHA-256 |
| --- | --- |
| R4A reliable Channel Hub send | `aff50426418e75736e80f1e5170c0960056b098a081f44f3225ce32fad0f4e76` |
| R4A2 private attachment lifecycle | `58088531936f13807e47cddde2c5e435858b05585c2ce23123d213cb9c34ed9c` |
| Channel Hub security authority closure | `e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271` |

R7 will not modify these files.

## 4. Dependency-audit baseline

The correct package roots were audited before implementation:

- `npm --prefix rora-frontend audit --json`: **0 vulnerabilities**
- `npm --prefix backend-logic audit --json`: **0 vulnerabilities**

An initial command against the repository root was not a product-package audit and reported a root-only transitive advisory; it is an audit-target mismatch, not an R7 or accepted R6B product regression. The authoritative frontend and backend package-root audits above are clean.

## 5. Existing ownership census

| Concern | Existing authoritative owner | R7 rule |
| --- | --- | --- |
| Variant selection and one mounted experience | `Verse.jsx` Variant Layer branch | Preserve |
| Switchboard semantic selection | `SwitchboardRuntime` plus adapter contracts | Extend only through typed dock intent |
| Wall summary refresh | `useWallSummary` / `wallSummaryController` | Reuse its 30-second lifecycle-aware scheduler |
| Primary Stage messages | `ChannelStageBlock` → `ChatBlock` | Preserve as the only canonical Stage chat runtime |
| Primary composer | reliable composer runtime | Never instantiate in the dock |
| Attachment upload/open | existing attachment owner | Dock may render only safe committed metadata |
| Presence heartbeat | canonical Stage presence owner | Never join or heartbeat from the dock |
| Read advancement | canonical primary Stage path | Dock fetch/view must never mark read |
| Context | one existing Context controller/pane | Preserve; capacity may suspend dock |
| Command / Exit / navigation | existing Switchboard owners | Preserve |

## 6. R7 architecture decision

### Chosen option

**Option B: a bounded, dedicated dock projection driven exclusively by the shared wall refresh owner.**

The wall aggregate already provides identity, latest activity, unread, and presence summaries, but not the bounded 12–20-row activity stream required for a useful dock. Expanding the wall response with recent rows for every channel would overfetch protected content and weaken the aggregate contract. A separate exact-target projection is therefore the smaller and safer contract.

### Runtime ownership

The dock controller will own only:

- one memory-only selected target scoped to actor + Verse + Switchboard mount;
- eligibility/suspension state received from the shared layout capability signal;
- one abortable projection request at a time;
- projection freshness, generation, unavailable/error state, and focus-return identity.

It will own no timer, interval, visibility listener, online listener, realtime subscription, storage, URL state, composer, read mutation, or presence heartbeat. Its initial and subsequent refreshes will be authorized by the existing wall controller lifecycle and successful wall-refresh generation.

### Responsive contract

The existing Switchboard container remains authoritative. CSS container-query capability flags will define:

- below standard desktop capacity: dock suspended and absent;
- standard desktop capacity: Stage + dock, or Stage + Context;
- truly wide capacity: Stage + dock + Context.

Opening Context at standard desktop capacity suspends and aborts dock work without clearing its memory-only selection. Returning to eligible capacity reauthorizes and refreshes before protected content is shown.

## 7. Security and data contract lock

The new endpoint will be recipe-gated and authenticated. It will reuse the exact Channel Hub actor + Verse + room + channel read-authority primitives, including active membership, private-room membership, recipe read policy, and non-enumerating denial.

The response will be strict and bounded:

- maximum 16 recent rows;
- exact requested Verse/room/channel only;
- chronological activity after a bounded descending database read;
- safe channel identity and posting/read state;
- authoritative unread and presence summaries;
- safe mini-author identity for same-Instance senders;
- content-free tombstones for removed/restricted activity;
- safe committed attachment descriptors only;
- no signed URLs, storage paths, raw database rows, user IDs, email, phone, tokens, audit metadata, moderation reasons, or private membership detail.

Viewing or refreshing the dock is read-only and cannot advance `last_read_at`.

## 8. Invalidation and request-budget lock

The wall controller remains the only 30-second scheduler. The dock receives the shared wall refresh generation and may issue at most one exact-target request for that generation while active. Hidden, offline, narrow, Context-constrained, unmounted, actor-changed, Verse-changed, or primary-equal states own zero dock requests.

HTTP 429/503 responses will honor the shared scheduler’s later cadence rather than introducing a hot retry loop. Permanent authorization/not-found denial clears protected projection data and the selected target.

## 9. Planned verification evidence

R7 will add:

- backend schema, authority, non-enumeration, no-read-mutation, fixed-query-count, and one-row/max-row proofs;
- frontend strict parser, controller lifecycle, stale-generation, suspension, one-dock replacement, primary-equality, and timer/observer ownership proofs;
- presentation fixtures for selected/no activity/loading/refreshing/fresh/stale/offline/rate-limited/error/archived/private-denied/moderated/attachment/presence states;
- keyboard, focus-return, responsive capacity, Context coexistence, zoom, and no-overflow Playwright coverage;
- natural-scale desktop/tablet/phone evidence under a new R7 evidence directory;
- the complete accepted frontend, backend, PostgreSQL, audit, build, ownership, and hash regression floor.

This ledger is the first R7 file edit. Implementation begins only after this lock.

## 10. Executive verdict

**R7 is GREEN.** The canonical Switchboard now supports one useful secondary live-channel dock without creating a second Stage, chat store, composer, scheduler, read owner, or presence owner. The dock is a bounded, exact-target, read-forward projection. It is available only when the Switchboard has sufficient desktop capacity; suspension removes protected content and stops dock work.

The final local floor proves:

- one dock, replacement semantics, exact Close focus return, and semantic Open in Stage;
- zero compose, read-marker, presence-heartbeat, storage, URL, timer, or realtime ownership;
- exact actor + Verse + room + channel authority with private-room and policy enforcement;
- same-Instance sender and presence fences, safe tombstones, and safe attachment descriptors;
- a fixed 17-read backend budget at one and maximum cardinality;
- a fixed 16-row activity ceiling with no client-controlled limit;
- 32 deterministic R7 state fixtures and 13 natural-scale evidence frames;
- 19/19 R7 Playwright cases, including keyboard, axe, responsive, lifecycle, and request-count proof;
- all 171 retained R3A–R6B cases pass in the final aggregate run;
- all selected frontend, backend, PostgreSQL, security, build, bundle-isolation, install, and dependency-audit floors pass.

No production action or schema change was necessary.

Evidence labels: **SOURCE_VERIFIED · CONTRACT_VERIFIED · AUTHORITY_VERIFIED · RUNTIME_VERIFIED · LIFECYCLE_VERIFIED · PERFORMANCE_BOUNDED · ACCESSIBILITY_VERIFIED · RESPONSIVE_VERIFIED · VISUAL_VERIFIED · DB_PROOF_VERIFIED · BUILD_VERIFIED · AUDIT_VERIFIED · PRODUCTION_NOT_RUN · POLISH_HANDOFF_READY**

## 11. Selected architecture and rejected options

### Selected: dedicated bounded projection

The implemented route is:

`GET /verses/:id/channel-hub/dock?roomId=<id>&channelId=<id>`

It is authenticated, recipe-gated, rate-limited to 60 reads per actor per minute, private/no-store, exact-target, and response-only. It reuses Config Provider recipe truth and existing Channel Hub chat authority.

### Rejected options

| Option | Disposition | Reason |
| --- | --- | --- |
| Expand every wall-summary lane with recent messages | Rejected | Overfetches protected content for channels the user did not dock, inflates the aggregate response, and weakens the fixed wall contract. |
| Mount a second `ChatBlock`/Stage in the dock | Rejected | Would duplicate message, composer, read, presence, and lifecycle ownership. |
| Add a dock timer/realtime subscription | Rejected | The existing wall lifecycle already owns visibility, online state, and the single 30-second refresh cadence. |
| Persist dock target in URL or storage | Rejected | Conflicts with the binding actor + Verse + Switchboard-memory-only contract. |
| Add a migration/RPC | Rejected as unnecessary | Existing schema, read models, and indexes support a fixed bounded projection. |

## 12. Canonical dock product contract

- At most one non-primary channel is docked.
- Selecting another target replaces the prior target and aborts stale work.
- Selecting the primary target is refused; navigating the primary Stage to the docked target closes the dock.
- Close restores focus to the exact Dock trigger when that trigger still exists.
- Open in Stage uses the existing semantic navigation owner, clears the dock, and focuses the Stage heading.
- The surface is read-forward only: activity, unread truth, safe presence summary, channel identity, and attachment descriptors.
- It contains no composer, send action, attachment upload/open action, message action, read action, access-request action, or presence join.
- Viewing the dock explicitly keeps unread intact.
- The selection is transient and is cleared by actor change, Verse change, unmount, permanent denial, or primary equality.

**CONTRACT_VERIFIED**

## 13. Files changed and ownership

### Backend

New isolated dock owner:

- `backend-logic/verseArch/channelHub/dock/dockLimits.js`
- `backend-logic/verseArch/channelHub/dock/dockErrors.js`
- `backend-logic/verseArch/channelHub/dock/dockSchemas.js`
- `backend-logic/verseArch/channelHub/dock/dockModel.js`
- `backend-logic/verseArch/channelHub/dock/dockService.js`
- `backend-logic/verseArch/channelHub/dock/dockController.js`
- `backend-logic/verseArch/channelHub/dock/dockRoutes.js`

Narrow integration edits:

- `backend-logic/verseArch/verseController.js` mounts the authenticated dock route;
- `backend-logic/verseArch/channelHub/contracts/switchboardAdapterSchemas.js` adds the typed `DOCK_CHANNEL` intent;
- `backend-logic/tests/channelHubDockContracts.mjs` adds service/authority/schema/route proofs;
- `backend-logic/tests/channelHubDockPgProof.mjs` adds the disposable PostgreSQL proof.

### Frontend

New dock runtime:

- `runtime/dock/dockContract.js`
- `runtime/dock/dockTransport.js`
- `runtime/dock/liveDockController.js`
- `runtime/dock/useLiveDock.js`
- `runtime/dock/index.js`
- three focused dock contract/isolation/controller tests.

New presentation and fixture artifacts:

- `switchboard/SwitchboardLiveDock.jsx`
- `switchboard/switchboard.dock.css`
- `contracts/fixtures/dockScenes.js`
- `contracts/__tests__/dockScenes.contract.mjs`
- `tests/visual/switchboard-r7.spec.ts`
- the R7 evidence directory and this report.

Narrow edits extend the existing typed intents, fixture exports, wall lifecycle snapshot, one `SwitchboardRuntime` hook call, Shell capacity/focus wiring, wall Dock affordance, Stage focus target, harness scene catalog, responsive CSS, tokens, and component exports. Existing composer, Context, Resource, Command, profile, Stage, and wall owners remain authoritative.

One bounded retained-floor fix touches `switchboard/SwitchboardComposerFrame.jsx`: its existing IME guard now binds composition start/end directly to the textarea so non-bubbling browser/IME events are tracked synchronously. It does not change send contracts or ownership.

## 14. Authority and data contract

The backend resolves in this order:

1. active, non-predefined Verse;
2. canonical Config Provider projection with recipe key `channel_hub`;
3. active actor membership and Verse-bound subaccount;
4. active room and exact active room/channel hierarchy;
5. private-room membership where required;
6. existing member/mod/owner read-policy evaluation;
7. exact-lane activity, moderation, read marker, unread, attachment, and presence projections;
8. strict response-schema validation.

Missing, archived, cross-Verse, private-outsider, hierarchy-mismatched, and policy-denied targets collapse to the same content-minimizing target-unavailable posture. Provider uncertainty and contract/capacity uncertainty return unavailable, never an invented empty state.

The output allowlist contains only:

- version/kind and exact numeric coordinates;
- bounded channel name, kind, optional topic, read policy, and derived posting state;
- bounded authoritative unread count;
- active presence count, up to 12 safe minis, and an expiry;
- up to 16 chronological visible or removed activity rows;
- safe mini-author identity for Verse-bound senders;
- safe committed image/document metadata: identifier, display name, media class, MIME type, size, and availability.

It excludes raw rows, user IDs, email, phone, profile internals, signed URLs, storage paths/keys, tokens, membership detail, moderation reason/actor/audit data, and removed message text or author.

**AUTHORITY_VERIFIED**

## 15. Controller, lifecycle, and suspension topology

```text
existing wall controller
  ├─ one visibility/online lifecycle owner
  └─ one successful wall generation every bounded 30-second cadence
       └─ one useLiveDock controller
            ├─ exact memory-only selection
            ├─ at most one abortable request
            └─ one projection or an honest non-data state
```

The dock controller has no timer, listener, observer, storage access, navigation history, WebSocket, EventSource, or presence client. The Shell has one shared layout-capability `ResizeObserver` only while a selection exists. No selection means no R7 observer. Narrow capacity, hidden state, offline state, Context constraint, unmount, actor change, Verse change, or primary equality aborts work and removes protected projection data.

Suspension retains only the target coordinates/name required for memory-only return. Re-entering an eligible width reauthorizes once before activity is shown. Request generations and scope generations reject stale completions.

**RUNTIME_VERIFIED · LIFECYCLE_VERIFIED**

## 16. Refresh, request, and query ledger

| State/event | Dock request budget |
| --- | --- |
| No selection, tablet/mobile, hidden, offline, or Context-constrained | 0 |
| Valid selection at eligible width | 1 exact-target request |
| Successful new shared wall generation while active | At most 1 |
| Repeated signal for the same generation | 0 additional |
| Replacement target | Abort old; 1 for replacement |
| Return from suspension | 1 reauthorization request |
| 429 or 503 | No dock-owned retry; await a later shared generation |
| Permanent 400/401/403/404/409 | Clear protected projection and target |

The backend uses 13 fixed dock-model reads plus the accepted four-read Config Provider identity path: **17 reads at one row and 17 reads at maximum cardinality**. Activity is capped at 16, attachments at four per message/64 bindings, active presence scan at 1,000, safe presence minis at 12, and unread at 1,000,000. Empty inputs use nonmatching sentinels so the call graph does not branch into an N+1.

The PostgreSQL proof records existing-index plans for exact target, activity, unread plus sender Verse, read marker, moderation, presence, and attachment bindings. No SQL or index change is required.

**PERFORMANCE_BOUNDED**

## 17. Unread, read, and presence proof

Unread is computed from the authoritative read marker and exact lane while excluding actor-authored rows and senders outside the Verse. The endpoint performs no insert, update, delete, RPC mutation, or read-marker advancement. Browser proof verifies that selecting, viewing, refreshing, suspending, and closing the dock leave read mutation count at zero.

Presence is read from the existing canonical lane key and freshness window. Rows must bind through both an active same-Verse membership and a same-Verse subaccount before contributing. The dock presents only a summary and safe minis; it never joins the lane or emits a heartbeat. Foreign presence is present in the PostgreSQL negative fixture and is excluded.

**AUTHORITY_VERIFIED · DB_PROOF_VERIFIED**

## 18. Presentation and component architecture

The live dock is a named complementary `<aside>` adjacent to, not nested inside, the canonical Stage. Its hierarchy is deliberately compact:

- “Live dock” eyebrow, channel name, unread indicator, and Close;
- visible readable state, safe presence count, and bounded topic;
- chronological activity cards or content-free removed tombstones;
- safe attachment metadata descriptors;
- one calm loading/refreshing/stale/offline/rate-limited/unavailable/empty presentation;
- one polite, summary-level live region;
- Open in Stage and the explicit “Viewing here keeps unread intact” note.

The Stage retains the only message runtime and composer. Context retains its one controller and pane. Command, Exit, People, Material, Reference, profile, Resource, and attachment-open actions remain routed through their existing typed owners.

## 19. Responsive and capacity matrix

| Effective Switchboard width | Dock presentation | Context behavior | Runtime |
| --- | --- | --- | --- |
| `<1300px` | Absent | Existing responsive Context behavior | Dock request/observer activity 0 |
| `1300–1599px`, Context closed | Wall + dominant Stage + 300px dock | Available | Active |
| `1300–1599px`, Context open | Dock suspended/absent | Wall + Stage + Context | Dock request activity 0 |
| `>=1600px` | Wall + dominant Stage + 300px dock | 288px Context may coexist | Active |
| 200% effective narrow width | Absent | Existing phone-equivalent composition | Dock activity 0 |

Natural-scale proof covers 1600, 1440, 1280, 1024, 390, and effective 200% zoom. The 1600 four-surface composition retains approximately 680px for the Stage; the 1440 three-surface composition retains approximately 780px. No tested width has horizontal overflow.

**RESPONSIVE_VERIFIED**

## 20. Accessibility and focus results

- Dock affordances are real, visible keyboard controls rather than hover-only targets.
- The dock is a named complementary landmark.
- Close restores the exact trigger; permanent denial cannot strand focus.
- Open in Stage moves focus to the now-primary Stage heading.
- Activity refresh uses one bounded polite summary rather than announcing every row/tick.
- Content, status, focus-visible state, long text, and safe tombstones remain readable.
- Keyboard-only journeys, focus behavior, 320px overflow, and effective 200% zoom pass.
- Automated axe checks report no serious or critical violations in the R7 suite.

**ACCESSIBILITY_VERIFIED**

## 21. State atlas and fixture/harness architecture

The R7 atlas contains **32 deeply frozen, deterministic, fixture-only scenes**:

- normal, busy, burst, empty, and unread;
- private outsider and member/mod/owner policy variants;
- restricted tombstone and safe media descriptor;
- stale, offline, 429, 503, and archived target;
- same-as-primary and replacement;
- dock with People, Material, or Reference;
- pending and attachment-ready primary composer;
- wide coexistence, Context suspension, tablet suspension, phone absence, and return-wide revalidation;
- long content and zero/one/many presence.

The atlas extends the accepted R1/R3 harness system without importing fixtures into production. The historical R1 fixture tests still correctly state that the *R1 catalog* cannot activate its old deferred R7 reference; the new R7 atlas is the authoritative activation fixture and is separately strict-schema, privacy, determinism, and bundle-isolation tested.

Owner harness:

`http://127.0.0.1:4173/switchboard-harness.html?scene=R7-DOCK-NORMAL&vp=1440&chrome=1`

Change `scene` to any R7 fixture identifier and use `vp=1600`, `1440`, `1280`, `1024`, or `390`.

## 22. Security and privacy matrix

| Case | Result |
| --- | --- |
| Active member + members-readable exact lane | Safe projection |
| Mod/owner policy with eligible role | Safe projection |
| Ineligible policy role | Content-minimizing unavailable |
| Private outsider | No projection/content |
| Cross-Verse room or channel | No projection/content |
| Foreign sender attached to exact-lane row | Row omitted; unread excludes it |
| Foreign/stale/unbound presence | Excluded |
| Removed/restricted activity | ID/time/state tombstone only |
| Committed safe attachment | Metadata descriptor only |
| Storage key, URL, token, private profile, moderation details | Never selected or serialized |
| Suspended/hidden/offline/narrow | Protected projection cleared |
| Provider/schema/capacity uncertainty | Honest unavailable, never empty |

## 23. Backend and disposable-PostgreSQL proof

The R7 backend contract suite passes **15/15**. It proves the strict response and tombstone schemas, maximum chronological projection, 13 fixed model calls, the explicit same-Verse unread relationship/filter, private/policy/foreign/archived/legacy denials, provider uncertainty, strict request parsing, no client limit, private no-store response, bounded logging, rate-limited authenticated GET routing, and absence of a write verb.

The R7 embedded PostgreSQL 18.4 proof passes **27/27** using:

- two Verses;
- four memberships/subaccounts;
- public and private rooms;
- member/mod/owner channels;
- 19 messages including cross-Instance and room-only negatives;
- authoritative read markers;
- restricted activity;
- safe attachment metadata plus an unselected storage key;
- valid, foreign, and stale presence.

It proves 13/13 model reads and 17/17 production reads for one/max lanes, exact hierarchy, same-Instance sender/unread/presence fences, private membership, policy variants, zero row mutation, existing-index plans, and `migrationRequired: false`.

The retained seven R6 embedded PostgreSQL proofs also pass. Their established results include security closure 5/5 with 47 direct denials, wall 22 assertions, Context 24 assertions, reliable send 40/40, private attachment 32/32, presentation CAS proof, and Config Core 134/134.

**DB_PROOF_VERIFIED**

## 24. Visual evidence catalog

All evidence is natural-scale and was regenerated from the final source:

| File | Proof |
| --- | --- |
| `01-canonical-stage-dock-1600.png` | Canonical Stage + dock, readable status, unread, activity, presence, dominant Stage |
| `02-dock-context-coexist-1600.png` | One dock and one Context pane coexist |
| `03-context-suspends-dock-1440.png` | Standard desktop Context capacity suspends dock |
| `04-stage-dock-1440.png` | Standard desktop Stage + dock |
| `05-dock-suspended-1280.png` | Below-capability dock absent |
| `06-tablet-dock-absent.png` | Tablet has no dock surface/activity |
| `07-phone-dock-absent.png` | Phone has no dock surface/activity |
| `08-restricted-tombstone.png` | Content-free moderation tombstone |
| `09-stale-safe-snapshot.png` | Calm stale presentation |
| `10-offline-state.png` | Honest offline state |
| `11-unavailable-state.png` | Unavailable is distinct from empty |
| `12-long-content.png` | Bounded wrapping/density |
| `13-safe-media-descriptor.png` | Safe attachment metadata only |

The canonical and four-surface coexistence frames received final visual inspection. The Stage remains dominant, dock controls are compact, activity is scannable, and no second composer appears.

**VISUAL_VERIFIED**

## 25. Exact verification results

### Frontend contracts and adjacent owners

| Command | Result |
| --- | --- |
| `for f in $(rg --files src/blocks/features/channel-hub -g '*.mjs' \| sort); do node "$f" \|\| exit 1; done` | All 30 Channel Hub contract files pass |
| `node src/commands/__tests__/commandRegistry.contract.mjs` | 153/153 |
| `node src/commands/__tests__/channelResources.contract.mjs` | 15/15 |
| `node src/commands/__tests__/verseResources.contract.mjs` | 34/34 |
| `node src/commands/__tests__/verseResourceReporting.contract.mjs` | 29/29 |
| `npx eslint <R7 production paths>` | 0 errors, 0 warnings |

### Backend/security

| Command | Result |
| --- | --- |
| Selected 25-file backend contract sweep, including `channelHubDockContracts.mjs` | All pass; dock 15/15 |
| Eight-file targeted Vitest route/runtime/security floor | 8 files, 180/180 |
| `npm run test:privilege` | 29/29 |
| `npm run check:syntax` plus direct dock syntax checks | Pass |

### Browser/accessibility

| Command | Result |
| --- | --- |
| Seven retained R3A–R6B Playwright specs | **171/171 final aggregate pass** |
| `npx playwright test tests/visual/switchboard-r7.spec.ts --workers=1` | **19/19** |

The first retained two-worker aggregate observed one legacy IME composition failure and 170 passes. The exact case initially passed in isolation, but a two-worker repeat stress reproduced it once in ten runs. Investigation showed the composer relied on a bubbling composition event even though `CompositionEvent` may be non-bubbling. A direct, synchronously cleaned-up textarea listener fixed the retained defect. The case then passed 10/10 under two-worker repeat stress, and the complete final aggregate passed 171/171.

### Build, bundle, install, and audit

| Command | Result |
| --- | --- |
| `npm run build` in `rora-frontend` | Pass, 2,172 modules |
| Six runtime/context/composer/attachment/send/dock isolation contracts after build | Pass; fixtures absent from four production assets |
| Frontend `npm ci --dry-run --ignore-scripts` | Pass |
| Backend `npm ci --dry-run --ignore-scripts` | Pass |
| Frontend `npm audit --json` | 0 vulnerabilities |
| Backend `npm audit --json` | 0 vulnerabilities |

The build retains two accepted CSS-minifier warnings caused by prose-like text in pre-existing CSS and the existing large-chunk warning. A repository-wide lint command also retains 27 errors and 48 warnings in unrelated baseline files outside R7. The authoritative targeted R7 production lint is clean. Neither mismatch was altered because broad cleanup is outside this brief.

**BUILD_VERIFIED · AUDIT_VERIFIED**

## 26. Deviations, bounded fixes, and findings

### Fixed

- Added the requested canonical read-forward dock and complete responsive/lifecycle integration.
- Added a strict dedicated projection because the wall aggregate cannot safely supply a useful activity stream.
- During final security review, unread counting was tightened to join the sender subaccount and require the same Verse. This preserved the fixed query count and closed aggregate influence from a corrupt foreign-sender row.
- Reduced the wall Dock affordance to a compact keyboard-visible action and removed duplicate presence presentation after visual review.
- Limited the shared layout observer to periods with a dock selection so the no-selection R6 observer baseline remains unchanged.
- Made the retained composer IME Enter guard deterministic for non-bubbling composition events. The change is one directly owned listener pair with exact cleanup, preserved send behavior, 10/10 stress proof, and a clean 171/171 final floor.

### Audit mismatches, not R7 defects

- The old R1 atlas retains a deliberately deferred/reference-only dock assertion. The new R7 atlas is isolated and authoritative for active dock states.
- Full repository lint contains unrelated accepted baseline findings; targeted R7 production lint has zero errors/warnings.
- Repository-wide `git diff --check` reports accepted pre-R7 whitespace in governing documentation; the targeted R7 tracked diff plus untracked-path whitespace scan is clean.
- Vite reports the two accepted CSS syntax-warning comments and existing bundle-size warning.

### Findings by severity

- P0: none.
- P1: none.
- Blocking P2: none.
- Nonblocking P3: hands-on use may prefer different compact wording, density, or the exact 300px dock width.

## 27. Residual risks and deferred product features

Known low-severity risks:

- A 300px secondary lane is intentionally dense; very long discussions require scrolling and may benefit from polish after lived use.
- The dock follows the wall’s 30-second generation cadence; it is “live” as a current read-forward summary, not a realtime subscription.
- A permanent denial clears the transient target by design, so the owner must select again after authority is restored.

Deferred features:

- compose/reply/reaction/moderation inside the dock;
- read advancement or a “mark read” action;
- dock persistence, pinning, multiple docks, URL restoration, or cross-session memory;
- independent realtime subscription or presence join;
- attachment upload or raw attachment access from the dock.

These are deliberate contract boundaries, not incomplete R7 work.

## 28. Migration, rollback, and production posture

Migration decision: **no migration**. The disposable PostgreSQL proof demonstrates the projection against existing tables and indexes with fixed counts and zero row mutation.

Rollback/removal is additive and bounded: unmount the dock router, remove the typed dock intent/runtime/presentation modules, and remove the narrow Shell/wall/CSS seams. Existing Stage, wall, Context, composer, send, attachment, Resource, Config, and security owners do not depend on the dock.

The three accepted SQL artifact hashes remain:

| Artifact | Final SHA-256 |
| --- | --- |
| R4A reliable send | `aff50426418e75736e80f1e5170c0960056b098a081f44f3225ce32fad0f4e76` |
| R4A2 attachment lifecycle | `58088531936f13807e47cddde2c5e435858b05585c2ce23123d213cb9c34ed9c` |
| Security authority closure | `e61c17703e7718394efbcded449b0d02e5f1d0f803d14438c7a81e9a6df62271` |

Production prerequisites remain separately gated: clean review/commit, release approval, environment readiness, authenticated owner certification, rollout plan, monitoring, and rollback approval. R7 did not commit, push, deploy, apply a migration, provision a bucket, change a feature flag, open an authenticated production session, or mutate production.

**PRODUCTION_NOT_RUN**

## 29. Hands-on polish handoff

Start the local frontend on port 4173, then open:

`http://127.0.0.1:4173/switchboard-harness.html?scene=R7-DOCK-NORMAL&vp=1440&chrome=1`

Recommended scene sequence:

1. `R7-DOCK-NORMAL` at 1440: select, scan, Close, reopen, Open in Stage.
2. `R7-DOCK-WIDE-COEXIST` at 1600: open People, Material, and Reference beside the dock.
3. `R7-DOCK-CONTEXT-SUSPENDED` at 1440: confirm Context wins capacity and dock returns only after reauthorization.
4. `R7-DOCK-REMOVED`, `R7-DOCK-MEDIA`, and `R7-DOCK-LONG-CONTENT`: judge safety, density, and wrapping.
5. `R7-DOCK-STALE`, `R7-DOCK-OFFLINE`, `R7-DOCK-429`, and `R7-DOCK-503`: judge honest state wording.
6. 1280, 1024, 390, and effective 200%: confirm there is no ornamental or hidden dock behavior.

Real interaction checklist:

- Dock a readable non-primary channel and verify exactly one complementary surface.
- Replace it with another channel and confirm the old activity cannot flash back.
- Verify unread does not decrement.
- Close by mouse and keyboard and inspect focus return.
- Open in Stage and verify canonical navigation/focus and one primary composer.
- Open each Context concern at 1440 and 1600.
- Toggle offline/online and hidden/visible in the harness.
- Judge whether the Dock button, readable label, activity density, status wording, and 300px width feel useful rather than ornamental.

Lived use should decide density, spacing, compact wording, and whether the affordance earns its visual weight. It must not silently redefine authority, persistence, read mutation, presence, or singular ownership; such changes require a scoped brief.

**POLISH_HANDOFF_READY**

## 30. Final reconstruction verdict

There are no P0/P1 findings or blocking P2 findings. The worktree and accepted SQL artifacts were preserved. All R7 product, architecture, authority, responsive, accessibility, performance, regression, audit, and process exit gates are satisfied locally.

**R7 GREEN — the secondary live-channel dock is implemented and certified, the canonical Channel Hub Switchboard reconstruction is complete, and the recipe is ready to enter hands-on polish. Production activation remains separately gated.**
