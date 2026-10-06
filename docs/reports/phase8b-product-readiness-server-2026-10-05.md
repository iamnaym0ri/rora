# Product readiness — server, 5 October 2026

**Step 0: SERVER_PREFLIGHT_IN_PROGRESS.** Scoped C4 website integration and the
reviewed fixes pass affected checks. Deployment verification, the owner's private
root reauthentication, and a repaired common-candidate receipt remain required.
No measurement window or watcher is active. This is not MAIN_SERVER_STABLE or
physical Main acceptance. The coordinator declares M and opens the broader Verse
phase only after all tracks finish the required windows.

The coordinated physical-acceptance runbook in the owner's `rora/docs/parking.md`
supersedes stale next-step lists. Original dirty `rora` and `rora-p8b-r3` worktrees
are preserved. This track uses `rora-p8b-main`, branch
`server/phase8b-main-closure`. Existing evidence and failures are retained.
Observations after midnight UTC remain 5 October in the owner's timezone.

## Source and owner decisions

C4 is **`21c6ba73172838347093ef9b8c3755ef9e932e04`**; its tree is
`44da7f2b855b9705c86cc4e4636b62b711e32e7d`. Full iOS merge
**`7e0b1ca7bcce27b0a39940d257ee113f61f32cad`** differs from C4 only in docs,
verified against Git. C4 includes the settled expiry fix
`d9f954a1741b33075eff30e223f19b193b404e5f`. Its actual callbacks refresh after an
expired/rejected snapshot and require renewed user action; they never replay with
a fresh token. The old b864faaa counterexample is superseded by this repair.

The website incorporates 33 reviewed C4 Main paths, retaining newer backend code,
migration callers and earlier integration protections. Native packaging is
excluded; deferred inner-Verse work remains outside Main scope. Main tweet/post
composer entry points and profile Posts are retired on phone/tablet/desktop.
Verse hub Create and Settings logout remain. Phone-menu logout is removed.
Legacy data, routes, profile-posts r1 and atomic deletion/save protections remain
compatibility surfaces; new legacy Main-post creation is no longer an acceptance
case. Automatic older DM history preserves the anchor, requests one page at a
time, and shows an explicit retry on failure.

## Verified in-scope repairs

The C4 review reproduced three further client races: delayed dismiss looked up a
newer snapshot after its animation; partial multi-snapshot dismiss falsely said
nothing was dismissed; and remaining groups could submit after an account switch.
The fix carries the clicked row snapshots through the animation, counts completed
groups for honest copy, and checks account identity before each group and after
the final response. Backend account-bound tokens already prevented cross-account
mutation. Four new regressions fail against untouched C4; 45 affected checks pass
with the repair, including actual hook callbacks. No automatic fresh-token replay
was introduced.

Usable **C4-parent repair `98b15344c7461f40dfeca5a7eedb2a9cd72b1170`** is published
on `server/c4-inbox-snapshot-repair`, tree
`4403f6ae6b1fe46d1baa5bd6d86b190edba08aff`. It changes three shared source files,
tests/evidence and MainShell's legal fingerprint; no backend or native changes.
Android owns the combined C5+ candidate. Both phones must consume the repaired
application source before final parity. The server's website carries this exact
repair; merging the server's older phone snapshot is unnecessary.

Historical event 36 is not a deleted-account case: actor 74 and pending request
398 to controlled account 30 exist, but the actor lacks current age eligibility.
The server projects the request as unavailable, removes its actions and fallback
navigation, excludes it from v2 unread/activity counts and retains it under
All/Requests. Stored event/request rows remain unchanged and can become actionable
again if eligibility becomes valid. A stale Accept/Reject returns 409 before
writes. No Accept was pressed, no historical data removed and no migration is
needed. C4 renders this additive status without a phone change. Legacy list/count
and the existing OS activity component remain unchanged. Review and live
read-only evidence: `phase8b-historical-request-2026-10-06.md`.

## Checks and evidence tiers

- Integrated account-state 181/181; mobile/platform 165/165, with the three
  Mac-only Swift suites skipped here. Initial unmodified C4 subset was 169/169.
- Production build passed, including Command Panel 9,526 and private-plane scan:
  69 text assets, zero forbidden findings. All 306 legal source bindings verify;
  changed MainShell fingerprint refreshed, policies and activation unchanged.
- Eighteen production-bundle browser journeys pass using synthetic authenticated
  HTTP: retirement/Settings logout at 390/900/1440px, retained Verse Create,
  profile menu, inbox r2 renewed-action behavior, history return/automatic pages
  and existing inbox compatibility. The first run's 17 passes and one missing
  self-profile fixture failure are preserved; correcting only that fixture made
  the remaining case pass. This is browser evidence, not physical or natural
  15-minute expiry acceptance.
- Event availability and protected-token tests 29/29; push neighbors 7/7;
  actual Main-router/current-schema PostgreSQL/PostgREST checks 15/15.
  Initial disposable setup and read-all assertion failures are preserved and
  explained in the historical-request report. Integrated unit rerun is 29/29.
- Bounded collector tests 6/6 and a disposable PostgreSQL profile-report proof
  pass. Live current-schema empty-fixture and API/dispatcher log reads pass.
  No watcher is left running.

## Production and rollback

Before this rollout, actual healthy API source is
`4a2f0b542090ffe3f48935fae3b676febff0ebe4`, backend equivalent to
`880f9bbfb2e0025ddf16b7f1751b8ff030f6e317`. API deployment
`921fc395-bfff-4e42-8a56-9e0360863dc2`, dispatcher
`54b37d62-539d-41a0-a520-4729287e1d9b`, cohort 28/30, notification r5/protocol 2,
APNs development. Website baseline asset is `/assets/index-C3hH-Out.js`, SHA-256
`b22bff2ed62d9a88498f24c7300d963da6c8093841931e8af939a9d8f3e94019`.
The following deployment receipt will replace these baseline observations with
actual final source, runtime revisions, health and live website asset proof.

Publication uses the existing GitHub connector, exact-tree comparison and normal
fast-forward refs; no force push. Direct Vercel API access returns 403, so GitHub
deployment statuses and the live website verify that rollout independently.
No production environment variable change is needed. Rollback is a new normal
commit restoring the prior backend/web source after explicitly lifting a window
hold. No database rollback accompanies this migration-free Step 0 change.
Restoring C0's UI would violate the owner decision, so prefer a narrow revert of
only a failing repair and explicitly record any temporary UI regression.

## Carried server proof (unchanged)

Profile router/PostgREST 9/9, atomic Main deletion 7/7, independent save/delete
concurrency 6/6 and affected backend 61/61 remain valid. Exact-owned-set deletion
locks/removes interactions and parent atomically; injected failure preserves the
prior snapshot. Save/delete share the parent lock, and all seven accepted saved
Main-post aliases are cleaned without touching Verse data.

Migration `TRACK_B_2026-10-05_main_content_delete.sql` was applied at 20:28:29Z:
two SECURITY INVOKER service-role-only RPCs, no row rewrite/RLS/table-grant change.
Forward/repeat/rollback/reapply, live catalog and safe-empty backend runtime calls
were verified. SQL SHA-256
`233fd2d605ca4878cbe246563abc4939869a9c69912a9dd5f1d3d2d2731ebba8`;
rollback SHA-256
`8efd81fbeaf890e57c5562600493b09d3ef4f740e027e95d8d115bcb454f6849`.
Revert its callers before dropping RPCs. Same-host encrypted recovery remains
verified; it is not host-loss resilience proof.

Prior controlled post 3476, interactions and exact derived activity are absent;
no media was uploaded; audit remains. Prior separate browser sessions were logged
out. No new posts, messages, inbox actions, phone sign-ins or account changes
were performed during Step 0. The historical post proof does not require repeating
retired UI journeys. Disposable proof containers and decrypted task material were
removed; existing owner work and encrypted recovery remain.

## Root, collectors, windows and remaining dependencies

The supplied existing root session genuinely expired at
`2026-10-06T02:21:29.962Z`; GET auth/me returned 401, while the account is active.
The owner has been asked once to privately refresh the same storage-state file;
no substitute privileged identity or credential in chat is requested. Root must
be reverified after that confirmation and immediately before W-M. See
`phase8b-main-physical-preflight-session-2026-10-05.md` for exact W-S identification
and bounded correlation commands. Current controlled bindings are iOS 28/rev19,
Android 30/rev21, active protocol 2/development; exact session keys stay private.

W-S ordinary named revoke detaches the exact installation. At the owner's explicit
GO W-S REPLACEMENT cue only, a separately identified exact iPhone session can be
deleted with account/key predicates, row locks and exactly-one-row guards while
leaving the binding untouched; normal sign-in then exercises transferOnce. This
is injected session end, not natural thirty-day expiry. Restore 28/30 afterward.
W-M uses only the named harmless profile Report and supported no-action resolution
under freshly verified root, including actual audit correlation.

Android's 02:30Z receipt is ANDROID_PREFLIGHT_READY on C4: A16 pr-7, installed
22:46:54Z, APK SHA-256
`f465a385d26aaf620cfc1e0a1c2c962a0464d70259b36b2d6c8a26572ba57f26`,
25,041,034 bytes, account 30. iOS's 02:41:59Z receipt is IOS_PREFLIGHT_READY on
C4 via full 7e0b1ca7 above, installed 22:53:06Z, account 28, Apple Development
Debug; matching Release archive is not distribution proof. Each lead verifies
its own installation. C4 parity was verified; repaired C5+ receipts remain pending.
Latest peer observations are recorded beside this report, without rewriting
peer-owned status files. The iOS transient inbox-stall report is being correlated
against its exact reported interval; it is not yet a reproduced code defect.

The shared coverage ledger is
`docs/mobile/product-readiness/main-physical-acceptance-ledger.json`.
W-A/W-I/W-S/W-M remain pending. Existing two-account proofs are carried; actual
notification sound/wake, natural expiry, session replacement, screen readers,
pickers, calls, export and moderation need their named windows. Controlled third
adult access is needed only for two-sender group cases; minor 78 stays untouched.
Memory-only queued sends are not claimed durable across process death.

After deployment/root/common-candidate prerequisites pass, publish
SERVER_PREFLIGHT_READY and hold deployments. Only owner START W-A starts bounded
read-only correlation: one output each 60 seconds, maximum 90 minutes per segment,
stop on window end/pause/source change/failure/truncation. No phone inbox endpoints,
independent sends or account changes during collection. A stopped session is not
monitoring. Each later window requires an explicit new start and actual source,
artifact, controller, UTC bounds and fixture labels. Repairs require explicitly
lifting and restoring the hold; docs-only receipts do not force phone binaries.

Owner packet:
`/mnt/c/Users/roras/Downloads/roraDev/2026-10-05-phase8b-main-closure-server/`.
