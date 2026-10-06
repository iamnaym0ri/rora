# Deployment controls and C5 continuation

**Current update, 6 October14:41Z:** owner selected and server completed the single frontend release e913970e. Both aliases and five deployed-bundle checks verify it. Guards remain active; backend/landing/waitlist unchanged; deployment freeze resumes. The earlier awaiting-release paragraphs below are historical. See `phase8b-website-live-phone-test-handoff-2026-10-06.md`.

Checkpoint: **DEPLOYMENT_CONTROL_READY**. The coordinator's 6 October addendum
was read in full and executed as one control batch. Application releases remain
on hold. No phone test window has started and no collector is running.

## Controls applied and verified

All three Vercel project configurations contain `git.deploymentEnabled: false`
on the four active branches. Existing frontend headers and rewrites are preserved.
Each new branch commit changes exactly these three configuration paths; Git
comparisons verify there are no application, backend, native, or report changes
in those control commits. Updates were fast-forwards with expected-head checks.

| Branch | Protected head | Previous head |
| --- | --- | --- |
| main | `e913970e5d3b1c832f7a988f547eb0faa2b8b3f5` | `256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1` |
| android/phase8b-device-testing | `745facd2e4724fab5821894a78d30a54cbb83676` | `eb337382b185588a657068ab38467a0b3920b363` |
| ios/phase-8b-device-testing | `e514be1bd303252b9fc3a96b1cee4ac571ac0bfd` | `6d86117028c61fec2c0081079e3363d514ff69bd` |
| server/phase8b-main-closure | Existing guards verified at `0b8e67a05721edace589dd2438dcbfac90f75912`; retained in this report batch | Already protected |

The Android branch had advanced since the addendum's quoted receipt. Its newer
`eb337382` work is retained. Device local worktrees, commits, data, signing and
installed C5 artifacts were not changed. The remote control commits need to be
retained when each track prepares its next coherent handoff; they require no
phone rebuild. Historical branches were not rewritten. A future branch derived
from an older snapshot must acquire all three guards before it is pushed.

Vercel's authenticated deployment list returned **zero new deployment objects**
after the control handoffs. All twelve branch/config combinations were read back
and verified. The three projects' roots, Git connections, build configuration and
production targets remain unchanged. This is one necessary configuration handoff,
not a series of dummy pushes. A project disconnect was unnecessary.

## Sanitized trigger map

| Vercel project | Root | Git source / production branch | Deploy hooks | Control |
| --- | --- | --- | --- | --- |
| rora | rora-frontend | iamnaym0ri/rora / main | 0 | All four active snapshots guarded |
| rora-landing-page | rora-landing | iamnaym0ri/rora / main | 0 | All four active snapshots guarded |
| rora-waitlist | rora-waitlist | iamnaym0ri/rora / main | 0 | All four active snapshots guarded |

All three have outside-root source inclusion enabled; it was preserved. No
Ignored Build Step was added. The [Git configuration control](https://vercel.com/docs/project-configuration/git-configuration)
prevents automatic Git deployments. Existing manual CLI/API/dashboard release
capability remains available under the coordinator-selected release policy.

Railway had seven production services connected to this repository's `main`.
Before updating main, the supported autodeploy control was set to disabled for
all seven and read back. Their roots, watch patterns, schedules, source connections
and active deployment IDs are unchanged. PR deployments are disabled already.

| Railway service | Root | Existing watch paths | Autodeploy now |
| --- | --- | --- | --- |
| rora (API) | / | backend-logic/**, shared/**, infra/legal-release/** | Disabled |
| push dispatcher | / | backend-logic/**, shared/**, infra/legal-release/** | Disabled |
| scrapper | / | backend-logic/**, shared/**, infra/legal-release/** | Disabled |
| verse rec worker | / | backend-logic/**, shared/**, infra/legal-release/** | Disabled |
| growth daily | /backend-logic | backend-logic/**, shared/** | Disabled |
| builder | /aestheticBuilder | aestheticBuilder/** | Disabled |
| adorable-analysis (embedding) | /embed-worker | embed-worker/** | Disabled |

Railway's other five services have no Git triggers and were untouched. Existing
scheduled jobs remain scheduled; this control stops source pushes from releasing
new versions. [Railway documents the autodeploy toggle and manual release path](https://docs.railway.com/deployments/github-autodeploys).
No watch-pattern experiment, environment change, restart, or deployment was made.
After the handoff, the API and dispatcher still run `256b58db`; health is OK and
the session store is healthy. Historical SKIPPED entries in Railway's full
deployment history are distinct from its active/latest deployment pointers.

The two checked-in GitHub workflows, `rora-baseline.yml` and `secret-scan.yml`,
run checks/builds on pull requests and main/master pushes. Neither contains a
release step. Explicit operator CLI/API actions remain possible, governed by the
hold; the controls do not remove operator permissions.

## Access and quota findings

The normal installed Vercel CLI refreshed its expired OAuth login successfully;
`whoami` returned the existing owner account. All three existing-team project
reads and deployment-history reads now return HTTP 200. No interactive owner
authentication was required and no credential is included in shared evidence.
Production environment variables and the separate release-token setting were
not changed. The earlier access blocker is resolved through the working CLI login.

At 07:07:04Z, the authenticated team response identifies **Hobby**, billing status
active. The [documented Hobby limit](https://vercel.com/docs/limits) is 100 deployment
creations per day. The historical main rejection at 02:56:33Z says deployment
rate limited; it does not identify a live remaining counter or exact reset time.

Two pages of provider history yielded 137 unique deployment IDs in the requested
roughly 24-hour lookback: app 43, landing 47, waitlist 47. These are actual stored
deployment objects, not duplicate GitHub status records and not a claimed quota
meter. Some are canceled; no remaining allowance is calculated from this count.
Successful Git previews for the newer Android receipt were created at
**06:38:18Z**, showing that capacity had become available by then. The production
website was not updated by those previews.

The read-only responses do not expose the deployment-creation reset timestamp.
The `vercel usage` billing endpoint reports no billing cost data for this Hobby
range; this does not mean zero usage. The rate-limit headers on GET deployment
listing describe retrieval requests, not the deployment-creation bucket. No
deployment was attempted to probe the quota and no reset time is invented.
Deployments will not resume automatically when capacity is available.

## One prepared website release, awaiting coordinator selection

- Candidate: main `e913970e5d3b1c832f7a988f547eb0faa2b8b3f5`. Its application
  code is identical to tested `256b58db`; only the three deployment guards were
  added. Release only Vercel project `rora` from `rora-frontend`.
- User-visible changes: retire Main post/composer/Create entries and phone-menu
  logout while retaining Settings logout; C5-compatible inbox identity/grouping,
  expiry handling and snapshot-race repairs; automatic older history and reviewed
  navigation/accessibility repairs. Legacy records/APIs remain preserved.
- Carried validation: production build; 306 legal bindings; 18 synthetic browser
  journeys; 45 inbox callback/contract checks; affected backend proofs. The new
  control-only changes pass config preservation and exact Git-diff/readback checks.
  No application rebuild was required to verify those controls.
- No new migration, production variable change, API/dispatcher, landing, or
  waitlist release is required. C5 remains compatible with the running backend.
- Current app rollback target is Vercel deployment
  `dpl_fvFkcDu1o8j7gTJR8mrdAFzcgwen`, source `77ffc6d8`, serving the C0 asset
  `index-C3hH-Out.js`. Provider production-target reads confirm it is unchanged.
- Release window: only a coordinator-selected window outside device measurements.
  Recheck candidate currency at that point, deploy once, verify the live asset
  and browser journeys, then execute the deferred website-dependent cases.

## C5 phone continuation

The addendum has now authorized deferring the website-dependent cases. No second
approval of that sequencing change is needed. The next start cue remains
`START W-A — defer website checks`; the owner has not issued it in this turn.

Android leads, iMac stays paused, and server starts a bounded read-only collector
only at the cue after fresh source/account/health/controller checks. Segments
last at most 90 minutes and stop at pause/end, source change, error, or truncation.
The next iPhone window still requires `START W-I`. No independent sends, phone
account changes, session operations, or moderation occurred in this control task.

Keep W-A browser read-elsewhere, corresponding iPhone/browser baseline cases,
and affected W-S browser cases pending. Use PHONE_CASES_DONE / WEBSITE_CASES_PENDING
when applicable; whole-window/Main completion remains unclaimed. W-S retains its
exact-target identification and original owner cue. Root was verified at 06:02Z
and must be rechecked before W-M. The unavailable request remains non-actionable.

Evidence: `phase8b-deployment-control-2026-10-06-evidence/`. Reconnect/source
metadata and unfiltered provider responses are retained privately. The owner
packet contains this report, sanitized evidence, status and publication receipt.

## Owner-requested access/quota recheck — 14:22Z

At 2026-10-06T14:22:34Z the CLI login and all three project/history reads work.
The Hobby team is active with no reported account block or soft block. These
account flags are not a live deployment-rate-limit meter. The latest successful
preview creations remain 06:38:18Z, after the earlier quota rejections; the
read-only responses still provide no remaining creation allowance or exact reset.
No deployment was attempted merely to test whether a new release would be admitted.

The four active branch heads match the protected heads published in this control
batch, including server report commit `301b5891`. Vercel reports zero new deployment
objects since 07:08Z, over seven hours. All three production targets are unchanged.
Railway's seven Git autodeploy switches still read disabled at 14:22:31Z; the live
API remains healthy on `256b58db`.

The prevention fix is already applied and does not need an application deployment
to take effect. It prevents the observed per-push fan-out on protected snapshots.
Future source batches must retain the guards, and deliberate releases still count
toward the provider's limits. No absolute promise that a quota can never be hit is
made. The separate website feature release remains held for coordinator selection.
This follow-up is saved locally and in the owner packet without another Git push.

Evidence: `quota-control-recheck-1421Z.json` and
`railway-control-recheck-1421Z.json` in this report's evidence directory (timestamps
inside the files are the actual observations, 14:22Z).

## Selected frontend release completed — 14:41Z

One deliberate production release was accepted and is READY; this directly establishes quota did not block the authorized request. All other project/service targets remain unchanged. Twelve branch/config reads and seven Railway control reads verify the protections persist. Actual coordinated website/phone cases remain pending; the deployment deferral is removed. Full release/source/asset/browser evidence is in `phase8b-website-live-phone-test-handoff-2026-10-06-evidence/`. Root needs private sign-in before W-M, which does not block W-A/W-I.
