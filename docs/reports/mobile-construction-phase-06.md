# Mobile construction — Phase 6: everyday reliability

September 23, 2026. Executor: Codex / GPT-6 Astra. Branch:
`track-b/p6-lifecycle-reliability`. Worktree:
`/home/iamnaym0ri/projects/rora-p6-lifecycle-reliability`.

**Phase 6 construction is complete within the coverage below.** The carried DM
push, tap replay, current eligibility and migration-order defects are fixed;
actual Main composers and applicable Verse editors now use scoped recovery;
Main creates and Channel Hub retain stable retry identities; lifecycle,
realtime and foreground-call lifetimes are bounded. Local handler/database,
browser and Android compilation evidence is available. This is not App Store /
Play submission readiness, iOS compilation, real provider delivery, or physical
phone validation. Remaining integration and external proof are explicitly owned.

## Authority, context and provenance

Execution authority was the **original checkout's uncommitted**
`/home/iamnaym0ri/projects/rora/docs/parking.md`, the September 23 Phase 6 brief.
Its isolated-only migration/deployment boundary supersedes the ordinary repo
production-SQL convention for this work. Read the repo instructions, parent
coordination, Phase 1–5 reports and closures, Phase 4 transport/capability records,
Phase 5 contract/configuration/handoff, staging docs and deferred register before
work. Followed consumers through lifecycle/auth, realtime, actual editors,
message/post/comment handlers, uploads, calls, inbox/dispatch/tap and deletion.

| Anchor | Verified full SHA |
| --- | --- |
| Complete Phase 5 base | `2ac5e6267aa16ddc619fbdc7e5ae81ed191e1cfe` |
| Phase 5 backend | `81ed0cba7ecd74637372652938edd6bd4a5ba71b` |
| Phase 5 client/native | `868dc5d36a94f1f3430a3eaf364dd616e7d4e866` |
| Phase 5 stack proof | `a04e258688da1bc6750cf6f4c057a19b3ec25121` |
| Complete Phase 4 | `f421919898508f18e67b7ec16cd99c53ad80b7ad` |
| Main / Track A inspected | `405e57789b63910f9aa2a7d01c3b1775dcb2947d` |
| Parallel comparison anchor | `f83748693d7decb0c9b7fdd2a02265e07e8b241f` |
| Package A: opening closure | `e60a2972b619a331d73b81857d1828f87325b939` |
| Final implementation / source bindings, B–E | `314f5d87748a841a7ec92ad25c5f1c24e29c4a2e` |

Report/contracts/evidence are in a subsequent documentation-only commit. Its SHA
cannot be embedded in its own content; the closing message identifies the final
complete branch SHA. [Provenance](mobile-construction-phase-06-evidence/provenance.json)
and [changed paths](mobile-construction-phase-06-evidence/changed-paths.txt)
identify the implementation and authority exactly.

**Audit mismatch:** Phase 5's report promised a later final legal-binding commit,
but none exists after its complete report tip. Verified that tip's source hashes
rather than inventing a commit or using an implementation-only base. Parent
`docs/p1.md` is now the Phase 5 brief, `p2.md` an A3b Audience brief. They are not
recovered September 20/21 packets. Retained earlier analysis and assigned
historical-only reconciliation to the strategy owner, as authorized.

Original checkout dirtiness was preserved: the three parking files, light-theme
report/CSS, appearance media mocks and untracked B1 recon report. Phase 5 stayed
clean. Dependencies were installed only in the isolated Phase 6 worktree.
The existing `rora-b2-trial` API still mounts Phase 2 source. No service was rebound:
Phase 6 proofs import this worktree's real handlers/models and use the existing
isolated gateway/REST/PostgreSQL with synthetic accounts and a fake provider.
No production migration, merge, deployment, live provider call, enrollment,
external message or Phase 7 execution occurred.

## Package A — carried push closure, fixed

Detailed event-family authority matrix and evidence:
[phase6-push-closure](../mobile/phase6-push-closure.md).

| Carryover | Implementation / verification |
| --- | --- |
| A1: DM producer and commit-to-inbox gap | An atomic Main message INSERT trigger creates `main_message_notification_jobs`; leased recovery uses the existing external dispatcher. Both direct and group handlers reach a fake provider through actual persisted membership. Stable message/event identity plus inbox uniqueness gives one event for retries. Sender/restricted/closed/read recipients are excluded under current rules. `direct_message_received` uses `directMessages`; fixed generic payload only. Carrier is marked read, preserving conversation-seat unread authority. No historical backfill; four-hour cutoff, six attempts, sixty-second leases, twenty-four-hour cleanup |
| A2: durable tap handling | Versioned bounded opaque journal, pending/processing/retryable/handled/terminal transitions, interrupted processing recovery, expiry and account/revision isolation. Only successful authenticated route dispatch marks handled. Replacement navigation is harmless on replay; inbox read receipts stay independent. Reload/corruption/quota/account tests pass; no impossible OS/storage/navigation atomicity claim |
| A3: strict current dispatch and tap eligibility | Fresh event-specific target, membership/audience, blocks, mutes/preferences, moderation, account and binding authority. Explicit defaults remain defaults; failed authority reads retry/503 rather than permit. Definite denials suppress/non-disclosing 404. Invitation/join/removed-target families use their own semantics. Existing inbox/email policy was not rewritten |
| A4: migration-before-code enforcement | Catalog-only RPC and `preflight:mobile`; production server checks before listening even with push off. Final RPC requires `phase6-actions-v1`, rejecting the earlier closure-only signature. Disposable PG proves missing/present objects, RLS/role refusal, trigger atomicity, leases and cascade; live isolated deletion manifest passes |

The complete Phase 6 migration extends the same open migration with action
receipts, avoiding two open migrations on Main messages. Apply Phase 5 push SQL,
then the **complete** Phase 6 SQL, before any deployment or auto-deploying merge
that enables the manifest. Isolated application is evidence, not production
application or shared approval. Apple token storage-before-activation remains a
separate unchanged release dependency.

Provider acceptance does not guarantee display or recall. Recovery is bounded,
not an unlimited-delivery promise. The inherited inbox-to-outbox repair sweep
scans at most the oldest 200 events in its fifteen-minute window before filtering
already queued events; sustained bursts with inline enqueue failures can exhaust
that coverage. This existing capacity limit is separate from the new atomic DM
producer repair. Push/operations owners must assess workload and any sweep
pagination change before a higher-volume rollout; no burst-capacity result is
claimed by the one-event recovery fixture.

## Packages B–E — implemented behavior and reuse

**B, lifecycle/realtime.** `NativePlatformBridge` remains the sole native
listener owner. `lifecycleRecovery` coalesces resume/reconnect, has a twenty-second
watchdog and cancels obsolete generations. Auth refresh coalesces with a
ten-second deadline; late cold `/me` cannot replace a newer login. A network
failure preserves the principal, while confirmed expiry/restriction still
clears or gates account data. Same-account restriction retains authored work.
Push reconciliation silently renews the existing bounded attachment, serializes
token rotation, awaits listener installation, bounds work to fifteen seconds and
coalesces rapid registration. The explicit settings action alone prompts.

The existing multiplexed SSE adapter now retains one current connection through
redundant resumes, ignores old stream/subscription completions and bounds retry
to eight attempts with backoff capped at thirty seconds. Ready events keep the
existing authoritative fetch/cursor recovery; canonical IDs deduplicate overlap.
Unread counts are never reconstructed from push arrivals. Debug history is
bounded. No new background mutation poller, full-feed remount or provider worker.

**C, drafts and creates.** `recoveryStore`, `useDurableDraft` and field adapters
connect to the actual editor setters, with account plus destination/recipe scope.
The seven-day-since-last-save, fifty-row, conservative 768 KiB budget holds
private authored fields and minimal attachment metadata, not credentials,
conversations or file bytes. Future formats refuse writes; quota failure keeps
the live draft and warns. Channel Hub's quota proof also ensures no network
send without durable intent. Files/GIFs that cannot survive restart require
reselection. Main post retries can reapply saved image edits to matching files.
Drafts and submitted immutable intents remain separate. Switching conversations
preserves the prior thread's draft/reply. Logout/account replacement clears
recovery and invalidates late callbacks.

Main message/post/comment POSTs opt into a UUID header without changing request
bodies or established response shapes. Atomic resource/receipt triggers prevent
racing duplicates. Keyed request HMAC detects changed fields/targets/file bytes,
including across verifier-key rotation. Receipt tombstones prevent recreation of
deleted content during thirty-day retention. A current authenticated result lookup
precedes retry, including after a lost response/restart. Current access and
moderation still apply; reliable Verse feed comments check the exact Verse,
subaccount/private-author/block rules and then installed-recipe compatibility.
The declaration cannot grant access. Existing staged media reserve/finish/expiry
is reused with the operation ID and file ordinal; no export cache is repurposed.

Client attempts are explicit, limited to six/one day with a thirty-second wait.
Stop-waiting is not rollback. Restored in-flight work is unknown, not confidently
unsent. In particular, losing access during a later receipt check cannot make an
earlier uncertain send safely clearable. Failed first POSTs and confirmed
results can be cleared; uncertain intents cannot be blindly replaced.

Channel Hub retains its existing controller/server send and attachment receipts,
adding a browser persistence adapter, bounded waits and truthful ambiguous
cancellation. Reader/Showcase retain their CAS/idempotency semantics. Applicable
Atlas, Discovery and Aesthetic Phone forms preserve authored drafts without
inventing generic durable replay for legacy endpoints. Exact connected surfaces,
source paths and unsupported action classes are in the
[surface matrix](../mobile/phase6-surface-matrix.md).

**D, media/calls/compatibility.** Phase 4 protected video/Range, capture and
explicit authenticated export remain the transport authorities. The one Bridge
suspends their existing controllers. LiveKit room/permission generations release
tracks, disconnect and reject late completions after leave/background/account
change; listeners are detached before disconnect to avoid recursive room events.
Room tokens stay in memory and foreground rejoin is explicit. Existing cache
bounds and exported-copy limits are retained; no new native permission, SDK,
background calling or OTA delivery system. Installed-client contract revision 1,
absent-versus-empty declarations, persisted recipe identity, unknown-payload
preservation and post-authorization server verdicts remain intact.

**E, measured local work.** On the same host/dependencies, Phase 5 baseline web
build was 13.09 s Vite / 15.71 s total, 1,305,168 KiB peak RSS, 66 text assets /
7,399,550 bytes. Final build: 12.71 s Vite / 15.29 s total, 1,314,624 KiB peak RSS,
66 assets / 7,425,574 bytes. The 26,024-byte increase is about 0.35%; timing noise
and slightly higher RSS do not establish a general performance win. Final native
bundle: 12.72 s Vite, 65 text assets / 7,451,548 bytes. Both exposure guards found
zero forbidden private-data-plane content. Existing large-chunk warnings remain.

The comparable fixture loads the actual base/current realtime modules and drives
25 redundant resumes: **26 constructed streams / 26 resyncs became 1 / 1**.
Instrumented dispatch time was 0.545 ms versus 0.063 ms, with fake SSE and no
network latency; it is the avoided connections/refetches that matter. The same
fixture checks canonical gap/overlap recovery with a controlled consumer,
obsolete events and closure.
These measurements establish no phone startup, frame-rate, battery or thermal
claim. [Realtime evidence](mobile-construction-phase-06-evidence/realtime.json).

## Verification and evidence limits

[Verification record](mobile-construction-phase-06-evidence/verification.json)
retains commands, results and sanitized output summaries. Source fixtures are
committed, with browser evidence in
[browser.json](mobile-construction-phase-06-evidence/browser.json). Host Node was
24.14.1; the available supported backend Node 22.23.2 container also passed the
push/installed-client checks. No backend runtime mismatch is being waived.

| Check actually run | Result |
| --- | --- |
| Backend push unit/contract suite on Node 22 | 75/75 |
| Backend installed-client + current eligibility on Node 22 | 15/15, including exact-Verse and post-access compatibility checks |
| Phase 6 disposable PG schema proof | Pass; one multi-assert fixture covering vocabulary, absent/present/versioned preflight, jobs/leases/role isolation/cascade |
| Real Phase 6 DM/action handler stack + Phase 5 delivery stack | 10/10, run serially against the isolated stack, fake transport only |
| Account-deletion catalog manifest | 6/6; 102 manifest entries / 108 columns, isolated schema |
| Account cleanup / legal completion / media removal | 3 files, 11 tests passed |
| Auth OAuth contract | 88/88 |
| Inbox vocabulary / profile activity privacy | 31/31 vocabulary; privacy contract passed |
| Frontend mobile, lifecycle, push, recovery, media and native build checks | 58/58 |
| Frontend account/installed-client state | 33/33 |
| Channel Hub existing contract files | 10/10 files; includes stronger ambiguous-cancel assertion and deadline behavior |
| Real Main composer + Channel Hub browser proof | Seven named checks pass, zero browser runtime errors: reload draft, real operation header, lost-response reconciliation with one POST, persisted Hub retry, quota refusal, account replacement |
| Changed frontend source lint | Zero new errors/warnings; FeedSection retains four proven pre-existing unused variables. Final Messages/action edits checked separately |
| Ordinary web and native bundles / private-plane guards | Pass; zero forbidden findings in each |
| Legal artifact and source-binding integrity | Pass; selected legal text/activation flags unchanged |
| Android sync + debug / unsigned release compilation | Pass using cached JDK 21, SDK 36 and Gradle 8.14.3; final APK assets checked against final native bundle |
| iOS / physical phones / real APNs/FCM | Not run; toolchain/accounts/devices unavailable, Phase 8 evidence |

The stack fixtures initially overlapped when run concurrently and one fake-provider
count saw another fixture's event. Serial execution of both passed; tests sharing
the global isolated outbox must use `--test-concurrency=1`. An early native build
correctly rejected a stale bound package hash; refreshing authorized source
bindings and rebuilding passed. A realtime fixture invocation from repo root
needed its documented frontend working directory; rerun there passed. These
are resolved local validation issues, not hidden successful runs.

**Inherited failures, not fixed:** `accountLifecycle.contract.mjs` expects the
older `!eligibility.canDelete && !force` source expression and fails on the
unchanged existing implementation. FeedSection has four unused share variables;
checking the complete Phase 5 file reproduces them. Historical settings
`appearance.theme` assertion failure is retained context, not a newly rerun
result. Three moderate frontend CLI/xcode/uuid advisories remain from the base;
no forced dependency change. Backend install reported zero advisories.

The full release-readiness guard still refuses activation with unresolved
prerequisites, selection mismatches and incomplete release evidence. Artifact
integrity passing is not release approval. Existing legal selections and
activation prohibition were deliberately preserved.

## Fixed, partial, deferred and audit mismatch disposition

- **Fixed/source and locally verified:** all A1–A4 closure items; bounded
  lifecycle/auth/push/realtime coordination; actual scoped primary drafts and
  reliable Main creates; Channel Hub persistence and cancellation; call lifetime
  cleanup; additive compatibility integration; measured redundant-SSE reduction.
- **Partial evidence:** every surface is wired/bundled, but browser behavior was
  exercised on Main post and the actual Channel Hub controller, not every legacy
  editor. Android compiled; iOS not compiled; neither physically verified. See
  matrix for each surface's evidence tier.
- **Deferred software/integration:** shared reviews and bounded Track A
  reconciliation, release migration/worker scheduling, Track A request-shipped
  and owner-alert producers, inherited OAuth-only deactivation and test/lint
  issues, and the inherited push repair sweep's burst-capacity assessment.
  Unsupported legacy/destructive actions are explicit scope limits, not a
  supposed hardware-test implementation task.
- **Deferred external evidence:** Mac/signing, provider/account configuration,
  device process death/permissions/storage/keyboard/calls/performance and real
  notification matrices. Phase 8 is test–fix–retest, not confirmation by assumption.
- **Audit mismatches corrected:** Phase 5 final-commit claim, replay/read-receipt
  equivalence, universally nonfatal unapplied-schema language, stale DM
  product-decision assignment, and stale Track A/parent packet provenance.

## Shared-zone touches

Auth/session, notification interface, routing, shared schema/account deletion,
media upload identity, shared UI/Verse editors and legal source bindings were
recorded in parent `docs/coordination/LOG.md` and `DATA_INVENTORY.md`. Those files
are outside this Git worktree and have been updated, not silently counted in a
repo commit. Their Phase 6 changes remain **pending review**.

Seven Phase 6 paths overlap current Track A: `accountDeletion.js`,
`mainController.js`, `profileVerseLibraryService.js`, `server.js`,
`SwitchboardComposerFrame.jsx`, `ShowcaseLayoutParts.jsx`, `shared/legal/release.json`.
There are twenty-two cumulative mobile overlaps; exact full paths and anchors:
[integration-overlaps.json](mobile-construction-phase-06-evidence/integration-overlaps.json).

Bounded reconciliation: union deletion entries and verify all migrations first;
add Main result routes and server preflight around existing mounts; preserve
Track A publication/founding hooks and profile audience policy; carry the
optional strict read without bypassing publication rules; retain owner UI changes
while reapplying the small draft notice/Verse-ID props and protected-media edits.
Keep `outreachDraftGuard`, audience restrictions and `/p/:token` read-only
semantics. Those newer Track A modules are not installed here. Browser preview
fallback stays intentional until its existing renderer is reconciled. Recompute
legal bindings after combining actual source; do not copy stale hashes.

## Owner actions

1. **Shared schema/auth/privacy/recipe owners:** review the seven new and
   twenty-two cumulative overlap paths. Reviews are pending, not implied by
   this report. Keep shared-table migration review and Apple storage review explicit.
2. **Release/operations owner:** before an authorized rollout, apply push then
   complete Phase 6 SQL; pass the versioned catalog preflight; schedule the
   existing push/DM worker, daily receipt cleanup and existing media/account
   cleanup. Retain verifier keys through the receipt window and assess inherited
   repair-sweep workload bounds. No production action occurred in this phase.
3. **Phase 7 owner:** consume [phase7-handoff](../mobile/phase7-handoff.md) for
   data/retention disclosures, current SDK/native inventory, version/capability
   and store preparation. Preserve legal/provider activation prerequisites.
4. **Track A and account-lifecycle owners:** retain ownership of missing
   request-shipped/owner-alert producers and OAuth-only deactivation. Strategy
   owner reconciles historical-only packet constraints; avoid another blind search.
5. **Phase 8 executor/account holder:** use the updated
   [deferred register](../mobile/deferred-evidence.md) for Mac/signing, enrollment,
   real providers, two-account/two-device, process-death, storage, uploads,
   permissions, calls and performance evidence, then repair and retest actual
   failures. No unavailable hardware is needed to close this construction report.
