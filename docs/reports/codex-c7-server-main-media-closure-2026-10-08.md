# C7 server Main/media closure preparation — 2026-10-08

**C7_RELEASE_CANDIDATE_READY — revision 1. Deployment and main remain held.** Tested combined R is `b4642c052118e47f296f9373b494e0deb673d1ae`; exact client C is `f489267a4a880f18618bd6e473f41e50339fa352`. Both phones can independently build/install R now. Both matching install/preflight receipts and the coordinator-confirmed release window remain required. A1/iPhone A7 correlation, latency attribution and isolated A4 results are carried forward without repeated sends. A9 remains prepared, with live acceptance and owner inputs outstanding.

The owner supplied the current execution brief in `/home/iamnaym0ri/projects/rora/docs/parking.md`; this supersedes the earlier Android parking content. The owner's explicit deployment/main hold and matching-device/window gates remain authoritative. iMac's coordinator update at full head `b3406d0285e609379c8b64f65da92d1d7592183c` is documentation only; T2 stays installed. Independent preparation continued throughout the hold.

## Current combined candidate R

Candidate receipt: `docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json`. R is `b4642c052118e47f296f9373b494e0deb673d1ae`, frontend tree `14320df2d48c44f0146a0b50c8f455eda3e13c1e`. The following documentation commit publishes the receipt and does not change tested runtime. R preserves production `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`, F-MW2 `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2` and exhausted-retry correction `cbac8e1b28b888930687a1b87c811b4bb328695f`, and merges tested C `f489267a4a880f18618bd6e473f41e50339fa352`. All four agreed client intents plus C's scoped cold-offline recovery remain intact. Android's observed docs/collector head is `8ecf8ffd54064883f20f510f358a992a05bf997a`; it is not substituted for C. iMac's exact-C review at `6ff3a74c1217a945960568fc4feef88331aaeabb` has no blockers, 56 focused passes including all three Swift checks, and 7 mocked WebKit passes. Physical acceptance remains pending.

The entire `rora-frontend/` tree equals C. Eight production-only historical frontend test/config files are preserved byte-for-byte outside the frontend under `candidate-r1/preserved-server-only-frontend-tests/`, with original paths and SHA-256 values in `preserved-test-mapping.json`; replay requires restoring their original paths in an isolated historical worktree. No application/native file was removed by this reconciliation. Backend and shared trees exactly equal the tested server source. All other non-documentation roots equal production; Android/iOS native trees, dependency manifests, Capacitor config and Git workflow guards are unchanged. `candidate-r1/source-comparison.json` lists every path difference against production, C and the prepared server, every root entry, ancestry, native hashes and the two existing backend legal fingerprints. All 306 bindings match without any additional legal change or activation.

Fresh candidate checks: **113 backend, 274 account-state, 203 mobile and 16 Chromium cases passed**, plus 2 legal guards, 306 bindings, affected ESLint and 13 Node syntax checks. Three Linux Swift skips are explicit; the independent iMac review above supplies the exact-C Mac result. Production web build passed, including Command Panel 18 contract and 9,526 freeze checks; bundle scan found zero forbidden entries in 69 text assets. Existing large-bundle advisory is recorded. `candidate-r1/validation.json` gives commands, source identity and evidence paths. No tests used production credentials. Browser requests were mocked.

Fresh read-only production/guard check `2026-10-09T00:13:35.412Z`: API/dispatcher/worker retain `ae7211531cbbd0205b60b13a9c6245eec07c8f5f` and their existing deployment IDs. API health is good; both website aliases retain `/assets/index-Bal0YWJy.js`. All 12 Railway services have zero Git deployment triggers; all three Vercel Git deployment guards are false on main/client/iOS/candidate. Deployment and main were not changed.

**Next handoff:** the owner relays this R/revision to both phone tracks; neither installation waits for the other. Require both current matching receipts, then confirm the coordinated window and present one exact combined API/dispatcher/main-website release if the operator rule still requires approval. Worker, landing and waitlist are unchanged and need no release. A9 identities/originals, reviewer authority and session actions remain listed in the consolidated owner cue sheet and do not block candidate publication.

## Sources and preserved work

| Role | Full source/ref |
|---|---|
| Production/main baseline | `ae7211531cbbd0205b60b13a9c6245eec07c8f5f` |
| Accepted F-MW2 implementation | `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2` |
| Preserved F-MW2 branch/evidence | `e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3`, `server/f-mw2-admission-reads` |
| Tested C7 backend correction source | `cbac8e1b28b888930687a1b87c811b4bb328695f`, `server/c7-main-media-closure` |
| Existing C6 shared source | `301af7af1c93cc6fc9a152dbb9da6d00ee80245c` |
| Android published docs/collector head | `8ecf8ffd54064883f20f510f358a992a05bf997a`; ready receipt verified; R installation pending |
| iOS published review head | `6ff3a74c1217a945960568fc4feef88331aaeabb`; exact C review passes; no blocker; R installation pending |
| iPhone T2 installed source, carried device report | `f52d048fb80a85535b8b6c3ec9c835a4e1bc8aff` |

The new worktree is `/home/iamnaym0ri/projects/rora-c7-closure`. It began at freshly fetched production main and fast-forwarded to the preserved accepted F-MW2 history. The original dirty checkout, owner parking files, implementation worktree, F-MW2 branch and its committed evidence were preserved. No resets, force pushes, main advancement, migrations, production data mutations, provider calls, environment changes or deployments occurred.

## A4 uncovered and closed one additional read-state defect

F-MW2 originally repaired the omitted moderation metadata projection and discarded thread annotations. Its93tests and production read-only proof remain valid and preserved. The new isolated A4 rehearsal exercised a different transition: `media_safety_fail_job_v1` exhausts provider retries, sets the ledger to`awaiting_review`, and syncs the message envelope, while the moderation marker can remain`checking`. Consequently history, thread preview and operation response still showed checking. The corrected harness baseline was23/24, with only that product defect failing; earlier harness-development failures are retained and explained separately.

Commit`cbac8e1b28b888930687a1b87c811b4bb328695f` adds one owner/authorized-reviewer batch ledger lookup through the existing `latestAdmissions` helper. A result must match subject type/id, owner, admission ID and revision before supplying the canonical owner view and timestamps. Missing/mismatched/unavailable results withhold additive admission status. Human decisions and moderation visibility/redaction remain authoritative. Recipients, ordinary text, legacy holds and publication-gate posts do not trigger that ledger lookup. Main, Look Into/Verse DM and Verse chat list/single filters share the correction. It introduces no N+1 query, provider change or migration.

The new20-case unit coverage plus the carried affected suites pass **113/113**. The real-handler/PostgREST rehearsal passes **24/24**, including the failing timeout transition, review/refusal, cancellation, incomplete/error results, human precedence, owner states and held-byte denial to recipient/outsider/anonymous. The isolated decisions proof passes **19/19**. Internal Docker network, no published container ports, synthetic rows only, a loopback app gateway and blocked external fetch were verified. No dispatcher/provider was started. Its containers/network were removed.

Tests use a private schema-only dump and disposable Supabase/PostgREST, never the production `DATABASE_URL`; the15existing migrations were applied only to that disposable schema. Synthetic provider decisions are not actual unsafe-media or live-phone proof. A4's real human/UI observations and A8 review remain for C7-S.

## Evidence case ledger

| Case | State | Evidence / remaining work |
|---|---|---|
| F-MW2 | Fixed/tested, undeployed | Accepted fix preserved; additional exhausted-retry read-state fix verified; combined R verified; live label check pending. |
| A1 old iPhone operation | PASS, server correlation closed | Prefix779e7900 has tombstone00:29:12.023Z, zero message/receipt; enabled serialized cancellation/commit guards and30-day receipt retention. Carry phone caption restoration/no-send proof; do not repeat. |
| A2/A3/A5/A6 | Existing functional proofs carried; combined cases pending | Phone image/video/reuse/access/recovery observations remain; T2 uninstrumented309 is valid. Combined-client regressions and website MOV playback still require windows. |
| A7 iPhone307/308 | PASS, server correlation closed; native evidence carried | One release outbox/inbox/push each; APNs accepted after release at04:34:54.341/04:36:34.990Z; phone reports banner then quiet update and warm tap. Acceptance is not substituted for display evidence. |
| A7 Android recipient | INCONCLUSIVE, C7-A required | Account54 has no retained message/receipt/admission in bounded window. The retained send295 is30→54/thread210, opposite direction. First identify54→30 accepted message before another watch. |
| A4 | PASS isolated; live UI observations NOT RUN |19decisions +24API checks; negative controls retained. No live provider fault injection. |
| A8 held278 | NOT RUN / owner reviewer action | Fresh authorized reviewer/session and real Held-media decision, then recipient evidence; never auto-clear. |
| A9 | PREPARED; live acceptance NOT RUN | Six harmless hashed fixtures;20HTTP parser/class-policy checks; surface/authority/restore matrix, adult candidates and baseline hashes. Missing controlled board/group/member/channel context and effective originals are explicit. |
| Remaining Main W-I/W-S/W-M | NOT RUN | Exact session-target and reviewer procedures prepared; owner cues and device observations remain. |
| Verse / store | NOT RUN | Later Verse inventory prepared; no broad Verse mutations or store activity before Main/media checkpoint. |

Detailed correlation is in`…-evidence/a1-a7-correlation.md`. Database projections contain IDs/prefixes/timestamps/counts only. Current unread-signal rows cannot reconstruct the historical counter trajectory; completed`signal_unread` outbox effects are recorded. Inbox logical timestamps and notification-job transaction timestamps are not mislabeled as physical push times. Messages302–304 are preserved known extra test submissions with distinct operations, one message each.

## Latency measured without repeating phone sends

Database-clock decomposition for288/290/296/298/300/305/308 gives **11.62–24.14seconds admission→release**. For the9.4–11.6MB clips, reservation→provider-operation persistence costs9.71–13.94seconds; provider-operation→result persistence then costs6.82–9.52seconds. The former includes submission/network/persistence; the latter includes analysis/polling/persistence. Neither is labeled pure Google compute. Small clips have different provider waits, so the earlier7.7second smoke is not a universal target.

Warm admission→claim is about1second; samples accompanied by new worker boot timestamps cost2.7–3.0seconds. Reuse avoids a new provider operation but retains wake/claim and safety checks. Android's measured clock offset is carried; no exact iPhone offset or cross-clock visual duration is invented. Stored interim video-submit timings were not retained after inline completion, so the packet uses existing database boundaries and names that limit. Full tables and source semantics are in`…-evidence/latency.md` and`latency.json`.

The existing Oct7 polling/drainer improvements and tests carry forward. No new avoidable scheduler defect was established; no latency runtime/config change was added. `sleepApplication:true` stays unchanged. A later always-awake decision needs measured residency/wake frequency and current pricing; the old~$1/month estimate is not a quote or guarantee.

## A9 fixtures and owner inputs

Accounts50/64 are adult, have no attached phone installations and empty Main profile image slots. Proposed owner50 private Verse fixtures:291/Reader/persona376,292/Showcase/persona377,293/Hub/persona378,294reserve. Current personas have empty pfp/banner and raw builders have empty hero/background; revision3/config hashes are captured. These raw/historical snapshots do not replace fresh effective canonical-writer reads at the window. No controlled board or second private-Verse observer/member is selected.

Group209's owner is30;28/54 are members. Its avatar is empty, and the current writer has no clear-avatar path. It is **not selected** for a replacement that cannot be restored to its empty baseline. C7-S must identify a disposable group with agreed ordinary cleanup, a saved-original alternative, or an explicitly justified deferral. No SQL restoration shortcut is prepared.

The six harmless fixtures have type/size/SHA manifests. Actual HTTP multipart middleware refuses WAV/PDF/text on four chat surfaces (12checks), PNG reaches each synthetic handler (4controls), and Resource/Hub PDF/text use human review (4checks). These20passes prove parser/class-policy boundaries, not full authenticated A9 workflows or physical pickers. Every live row remains NOT RUN until selected observers, state transitions, authorization and restoration are recorded.

Exact remaining human/session inputs and next cues are consolidated in`…-evidence/owner-cue-sheet.md`; detailed fixtures/restore paths and later Verse inventory are in`…-evidence/a9/runbook.md`. The historical root session returned401; no current privileged session has been validated here. C7-S requires fresh normal sign-in/authority verification for the selected reviewer and exact iPhone session identification for W-S. Account78 remains excluded and untouched.

## Production and release gates

Retained preparation Railway/API/web readback **2026-10-08T21:45:24Z** (fresh candidate readback is above):

| Service | Actual deployment | Source / state |
|---|---|---|
| API | `cbf30cc4-2b71-4c9e-b99b-6230747d9cb1` | `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`, SUCCESS; Supabase/sessionStore/Redis healthy |
| Dispatcher | `9214ec71-dced-43c0-a05f-b1996d6551d8` | same full source, SUCCESS |
| Media worker | `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` | same full source, SLEEPING normally; sleep enabled |
| Main website aliases | existing C6 release | both serve`/assets/index-Bal0YWJy.js`; no release performed |

All12Railway services have zero deployment triggers; all three Vercel Git guards remain false on main, Android, iOS and prepared server source. Existing notification protocol2/development cohort28/30, worker settings and legal activation remain unchanged. All306legal source bindings match; legal guard2/2. Only the bound readFilter fingerprint was refreshed for the new follow-up (repository is not among the306bound files); no legal prose or publication activation changed.

The retained pre-client `server-source-comparison.json` records every changed path against production and full root trees. Runtime changes are confined to the accepted messaging/read projection plus the new repository/readFilter reconciliation and legal source fingerprints. Frontend/native, worker, admin portal, landing and waitlist trees equal production. Tests and evidence account for the remaining source diff. That receipt describes the earlier prepared server source; current R is separately verified in `candidate-r1/source-comparison.json`.

Candidate assembly and the final source/legal/guard checks are now complete, as recorded above; the earlier wait for Android C is superseded.

Either phone may then install/preflight independently. **Both receipts must match the current R/revision**, data preservation must be recorded, the coordinated release window must be confirmed and no device window may be active. The owner hold remains; if the repository operator rule still applies then, present the exact combined release once for approval. Expected affected targets are API, dispatcher and main website; worker source is unchanged and does not require deployment. No landing/waitlist/unrelated release or migrations/config expansion.

Rollback preserves admission holds: retain the current production commit/deployments/C6 website as known baseline; any rollback to them restores the old owner-label behavior but keeps private admission/screening. Never roll back to publish-first or remove the15migrations. Following an approved release, the brief's bounded50/64/thread208 smoke and health/source/asset checks precede`C7_LIVE`. Live windows then require owner`START C7-A`, `START C7-I`, `START C7-S`, one at a time.

## Verification and artifacts

Retained preparation results:113/113focused unit tests;19/19isolated decisions;24/24isolated API;20/20A9HTTP/class-policy checks;2/2legal guards;306/306bindings; changed JS/MJS syntax; diff check; metadata-only database correlation; Railway/web/guard readback; fixture hashes/file types; evidence secret-pattern scan. Node24.14.1 ran local proofs (production package declares Node22); disposable Supabase17.6.1.165 and PostgREST14.12 restore the private schema without production rows. Existing F-MW2 and Oct7 migration/worker/provider proofs are carried rather than relabeled as new executions.

The initial Vitest invocation of the Node-test legal guard discovered zero tests; the corrected`node --test` invocation passed2/2. The diagnostic remains separately named. A4 harness-development receipts and the genuine pre-fix failure are retained with labels; final passing receipts identify tested file hashes. No remaining local test failure is hidden.

Repo evidence:`docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/`. Status:`docs/mobile/product-readiness/server-status.json`. Historical prepared control receipt:`docs/mobile/product-readiness/c7-2026-10-08/server-prepared.json`. Owner copy:`/mnt/c/Users/roras/Downloads/roraDev/2026-10-08-codex-c7-server/`.

**Next exact dependency:** both phones publish matching revision-1 installation/preflight receipts for R, then the coordinator confirms the release window. No live device traffic cue is requested yet. Main/media readiness remains false. Post-test video-key rotation, disclosure publication, upload-key backup, worker sleep/cost choice, O-WA4, specialist applications and media quality/HEIC limitations remain explicit owner decisions.
