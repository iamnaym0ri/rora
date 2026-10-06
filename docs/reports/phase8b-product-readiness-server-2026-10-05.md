# Product readiness — server, 5 October 2026

**Current checkpoint: SERVER_PREFLIGHT_READY for W-A/W-I including website (6 October, 14:41Z).** Owner-authorized frontend release `e913970e` is READY and both public aliases serve the verified new bundle. Five deployed-bundle browser checks pass with synthetic HTTP. API/dispatcher remain healthy on `256b58db`; both C5 phone receipts are consumed and ordinary account bindings remain active. The website deferral is removed: include the browser-dependent cases in their coordinated windows. Deployment guards remain in place and the release freeze resumes. Collector stopped; await owner `START W-A`.

Saved root admin session now returns401; privately reauthenticate before W-M. This does not block W-A/W-I, but full moderation readiness is not claimed. No physical acceptance case or Main completion is claimed. See `phase8b-website-live-phone-test-handoff-2026-10-06.md` for the pasteable current baseline and evidence. Earlier timestamped observations below are retained as history and are superseded where they describe C0 or root readiness.

The coordinated physical-acceptance runbook in the owner's `rora/docs/parking.md`
supersedes stale next-step lists. Original dirty `rora` and `rora-p8b-r3` worktrees
are preserved. This track uses `rora-p8b-main`, branch
`server/phase8b-main-closure`. Existing evidence and failures are retained.
Observations before 07:00Z on 6 October remain 5 October in the owner's timezone;
the deployment-control task after 07:00Z is 6 October locally as well.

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

Published application commit **`256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1`** is
on main and the server branch, exact tree
`de7f96a11d3dce0de6786d74627aacfdec55b1dc`, equal to tested local
`1490605268088f34fbc89ba9a97782d4e2ddda66`. At 02:59:43Z, API deployment
`37f238a7-f7b2-47f7-846a-d7ef2061475c` and dispatcher
`b1503a55-6734-409c-95ea-1ad49d48b1f8` both report SUCCESS on that source.
Live health is 200/ok with healthy Supabase/session store/Redis and successful
poller/essential workers. Notification r5, protocol 2, cohort 28/30 and APNs
development are unchanged. Embedding was skipped by its unchanged watch paths.

A same-source service projection against the live runtime database verifies event
36 as unavailable with no actions/navigation; stored actionable event and pending
request 398 remain unchanged. This is read-only service/database evidence,
separate from the disposable real API boundary proof; no phone action was made.

**Website rollout is blocked.** Vercel's Git statuses for app, landing and waitlist
report “Deployment rate limited — retry in 24 hours.” At 02:58:46Z both
`rorasocial.com` and `app.rorasocial.com` still serve `/assets/index-C3hH-Out.js`,
4,147,587 bytes, SHA-256
`b22bff2ed62d9a88498f24c7300d963da6c8093841931e8af939a9d8f3e94019`.
No successful C4 website deployment or live C4 UI acceptance is claimed.
Existing CLI authorization is invalid; the configured release token returns 403
for the existing team, including correctly scoped/direct project queries. The
owner was asked to restore access/quota privately or await its reset. No plan
purchase, new hosting account, credential disclosure or infrastructure workaround
was attempted. Vercel documents prebuilt deployment, but existing authorization
cannot presently use it and it is not assumed to bypass deployment quotas:
[CLI deployment](https://vercel.com/docs/cli/deploy),
[deployment limits](https://vercel.com/docs/limits).

The completed local build and complete asset manifest remain available. After
access/quota recovery, deploy this exact commit through the existing Vercel
project, verify its actual production source/asset, then run
`npx playwright test -c playwright.step0-live.config.ts` from `rora-frontend`.
This prepared live-public-asset check forces synthetic authenticated HTTP,
blocks unmatched API requests and WebSockets, and carries no user cookie. Five
local fixture checks pass after adding the guard; the live check is intentionally
pending while the wrong bundle is deployed. This website prerequisite is separate
from the successful Railway rollout.

Publication uses the existing GitHub connector, exact-tree comparison and normal
fast-forward refs; no force push. GitHub deployment statuses and live public assets expose the Vercel failure
independently of its inaccessible management API.
No production environment variable change is needed. Rollback source is `4a2f0b542090ffe3f48935fae3b676febff0ebe4` (backend
equivalent to `880f9bbfb2e0025ddf16b7f1751b8ff030f6e317`). Use a new normal
commit restoring only affected source after explicitly lifting any active window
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

The previous supplied root session expired at `2026-10-06T02:21:29.962Z`; that
failed preflight remains as historical evidence. At the owner's request, the
existing operator signed in through the actual admin panel with owner-supplied
TOTP at **03:12:37Z**. The dashboard loaded. At **03:13:11Z**, `/auth/me` returned
200 with active root, and a private database check matched the exact saved cookie
to its active actor/session. The existing storage-state file is refreshed and
kept private; no password, code, bearer cookie or portal path is in Git evidence.
No moderation action was performed. Revalidate this time-bounded session before
W-M. See `step0-root-reauthenticated.json` for sanitized proof.

GitHub connector read/write permissions remain available; local SSH still fails
`Permission denied (publickey)`. Successful committed receipt publication uses
the connector and does not depend on local SSH. Vercel app/waitlist still reject
the latest receipt for quota; landing completed on that receipt. Thus server
branch receipts also trigger Vercel jobs even without moving main. They may
contribute to quota consumption, but exact usage/plan/reset time is unavailable
through the rejected management credentials. A source-code build failure is not
the reported rejection. No further retry or plan change has been made.

See `phase8b-main-physical-preflight-session-2026-10-05.md` for W-S identification
and bounded collection commands. Fresh controlled bindings remain iOS 28/rev19,
Android 30/rev21, active protocol 2/development with unique live same-account
sessions. Exact keys stay private and must be refreshed for W-S.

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
its own installation. C4 parity was verified; repaired C5+ receipts remain pending. The newer iOS
03:09:30Z receipt acknowledges repair98b15344 and awaits Android C5. Its inference
that the stalled requests never reached the edge exceeds the available logs;
the server conclusion remains cause undetermined.
Latest peer observations are recorded beside this report, without rewriting
peer-owned status files. I-7 remains observed, unreproduced, cause undetermined: retained edge logs have
no inbox-list request during 02:34:46–02:36:40Z, while unread-count succeeds.
Later list calls are 200 in 870–1,103ms; all 100 bounded runtime completions are
at most 1,102ms, with no warnings/errors and no truncation. Runtime logs lack
account/route attribution and a common edge request-ID join. This neither proves
client fault nor that the stalled requests reached the origin. See
`phase8b-main-i7-inbox-stall-correlation-2026-10-05.md`.

The shared coverage ledger is
`docs/mobile/product-readiness/main-physical-acceptance-ledger.json`.
W-A/W-I/W-S/W-M remain pending. Existing two-account proofs are carried; actual
notification sound/wake, natural expiry, session replacement, screen readers,
pickers, calls, export and moderation need their named windows. Controlled third
adult access is needed only for two-sender group cases; minor 78 stays untouched.
Memory-only queued sends are not claimed durable across process death.

No further production changes are scheduled while these external prerequisites
are unresolved. This is a pending Step 0 rollout, not a frozen compatible test
baseline: the website still needs its already-authorized rollout. Reserved
windows remain closed. Receipts are published only to the server branch, so main is not redeployed.
Vercel can still attempt preview jobs for that branch, as the latest access
recheck confirms; avoid unnecessary receipt-only publications.

After website/common-candidate prerequisites pass, publish
SERVER_PREFLIGHT_READY and hold deployments. Only owner START W-A starts bounded
read-only correlation: one output each 60 seconds, maximum 90 minutes per segment,
stop on window end/pause/source change/failure/truncation. No phone inbox endpoints,
independent sends or account changes during collection. A stopped session is not
monitoring. Each later window requires an explicit new start and actual source,
artifact, controller, UTC bounds and fixture labels. Repairs require explicitly
lifting and restoring the hold; docs-only receipts do not force phone binaries.

Owner packet:
`/mnt/c/Users/roras/Downloads/roraDev/2026-10-05-phase8b-main-closure-server/`.

## Owner deployment-cadence correction

The owner clarified that the central coordinator reconciles all three tracks;
ordinary commits/reports must not repeatedly deploy. This supersedes earlier
routine source-to-production cadence. Main and every other agent branch remain
unchanged in this correction. The server prepares only its configuration/control
handoff, preserving application code, native artifacts and existing proofs.

`git.deploymentEnabled: false` is set in the server track's three Vercel project
configs. It prevents Git-triggered deployments from snapshots carrying this
configuration. There is no Ignored Build Step because canceled builds still consume
the quota. Other branch snapshots without the change can still deploy; the
coordinator must incorporate this usable config-only input through its normal
reconciliation. This is not a claim that all remote branches or dashboard settings
have already changed. New branches should inherit the reconciled configuration.

After a meaningful tested milestone, deliberately deploy only the affected project
from the coordinator's selected main commit, outside any reserved measurement
window. Saving minor fixes, evidence and status receipts continues without releases.
The already-tested website integration remains a pending significant release;
there is no need to redeploy the unchanged landing page or waitlist alongside it.
Vercel access/quota remain required. Read-only checks cannot expose an exact reset
timestamp through the current403 credentials. The provider documents a24-hour
quota window; no precise countdown or midnight reset is inferred.

Config validation and preserved-rewrite evidence are recorded in
`phase8b-product-readiness-server-2026-10-05-evidence/deployment-cadence-validation.json`.

## C5 readiness reconciliation — 06:02–06:04Z

Both phones are technically ready for phone-only physical checks. No additional
backend deployment is required for C5. The remaining rollout is the public website.
This supersedes the earlier statements that C5 and the two install receipts were
still pending. It does not declare the original website-first Step 0 complete.

- Android receipt `095127156998d81f02435c0600a868942c1714ea` declares
  ANDROID_PREFLIGHT_READY on `be3ba72de6b59665fafd4b3652d68412eba85fdc` (C5),
  installed as pr-8 at 03:15:39Z; APK SHA256
  `2353389d240c091c569c7779bcdc4646ccb760adadd4d11bd4014cfd7cf41eea`.
- iOS receipt `6d86117028c61fec2c0081079e3363d514ff69bd` declares
  IOS_PREFLIGHT_READY on C5 through merge
  `a835b42fb66d14f1b943d2123ce10130244c438d`, installed at 03:21:33Z.
  Installation and physical-device facts remain the device leads' evidence.
- Independent Git comparisons show only docs changes from reviewed repair
  `98b15344` to C5, and from C5 to the iOS merge. The inbox repair is consumed.
- Fresh live preflight at 06:02:39Z verifies healthy API source `256b58db`,
  active same-account protocol-2 bindings for Android 30 and iPhone 28, and
  active root with an exact actor/session match. No new admin sign-in is needed
  now; recheck the time-bounded root session before the named W-M action.
- Both website domains still serve C0 `index-C3hH-Out.js` at 06:03:49Z,
  SHA256 `b22bff2ed62d9a88498f24c7300d963da6c8093841931e8af939a9d8f3e94019`.
  The pending tested website source carries the owner menu decisions, newer
  inbox behavior/race repair and history changes. It has not been deployed.

The coordinator runbook, section 3, says: "Start condition: all three receipts
are ready and refer to one compatible test baseline." It requires website
rollout before full SERVER_PREFLIGHT_READY. This review identifies a narrower
technical option; it does not silently override that explicit sequence.

Recommendation to the owner/coordinator: authorize `START W-A — defer website
checks` to begin the phone-only cases against C5/backend `256b58db`, with Android
leading and iMac paused. Server starts the bounded read-only collector and pins
the deployment hold on that cue. Subsequent phone windows retain their explicit
owner transitions. Browser-dependent cases remain pending until separately
cleared, and incomplete windows must not be reported as fully done.

The website dependencies are not limited to W-A step 6. The published iPhone
plan uses a browser for W-I step 10 (read elsewhere), step 11's subsequent
read-reset baseline, W-S case 1's session UI and W-S case 2's browser peer sends.
The old browser may support ordinary conversation reads, but that possibility
is not a verified substitute for the required website rollout or browser cases.
No such actions were performed during this read-only review.

The Android W-A plan file still labels its header C4/pr-7 and describes the old
unavailable request as actionable; its latest C5 status supersedes those stale
fixture assumptions. Record C5/pr-8 and fresh baselines at the actual start.
Event 36's actor 74 and request 398 exist: the actor is currently ineligible,
not deleted. Valid pending requests must remain actionable; this historical
unavailable request must not offer Accept/Reject.

Receipt: `READY_FOR_PHONE_ONLY_CASES`, scope exception not yet authorized;
full `SERVER_PREFLIGHT_READY` remains false, every physical window remains
not started, and collectors remain stopped. Evidence:
`phase8b-product-readiness-server-2026-10-05-evidence/c5-phone-compatibility.json`
and `c5-live-preflight.json`. Only the assigned server receipt/ledger/report
are updated; coordinator retains reconciliation of main and the other tracks.

## Owner-authorized website release — 6 October 14:41Z

The owner selected the prepared reviewed frontend release. One production deployment `dpl_HEQbXXKpqdxCPSaQzULBv2x1eHiS` was admitted at14:34:06Z and READY14:34:58Z from main `e913970e5d3b1c832f7a988f547eb0faa2b8b3f5`. Both app aliases serve `/assets/index-u7rCeL4Q.js`, SHA256 `98db32312cbbfa4c2b5561b5121ade27d33c07845722c7e544e4edd216c94d1d`,4,167,317bytes. Five deployed-bundle browser checks pass in27seconds. Only public assets were fetched; authenticated APIs were local synthetic fixtures and other traffic denied. Actual phone/browser acceptance remains pending.

Railway readback14:40:56Z confirms all7 Git autodeploys disabled and active/latest deployments unchanged; API/dispatcher retain256b58db. Vercel landing/waitlist targets unchanged; only this deliberate frontend deployment exists since guard activation.12 branch/config readbacks confirm guards retained. No new migration/env change. A first read with the cached Railway CLI credential returned Not Authorized; the existing configured BUILD_RAILWAY_TOKEN read succeeded without changing credentials.

Readonly preflight14:41:14Z confirms same-account sessions/bindings for28/30, protocol2. Saved admin session401 requires sign-in beforeW-M; no privileged write or account change. The ledger now records formerly deferred browser cases as runnable but pending. Publish this as one coherent release handoff, then retain the deployment freeze and normal batch cadence. The coordinator/owner receives it through the owner packet; no peer messages sent.
