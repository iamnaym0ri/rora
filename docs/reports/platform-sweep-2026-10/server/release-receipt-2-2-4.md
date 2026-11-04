# Release 2.2.4 — installed release reconciliation

**CHANGES-REQUIRED / release-findings, bound to release
`77f4db665eb4de6f95fadad6780ce5315615ce01`.** The release's 732, 740 and 070 fixes
have the scoped installed/live evidence below. No new production failure was
demonstrated. Carried P1/P2 verification gaps are listed below. In particular,
**PS-FUNC-IOS-731 / R221-A2 (P2) remains fixed-unverified for the cold direct-focus
entry path**, so the coordinator's rule sends the remaining work to 2.2.5. This is an outstanding verification requirement, not a claim that the
reviewed fix failed. Normal-focus deletion on both phones passed.

Task `server-verify-release`, execution `server-mw02y78g-5utd6`, PLATFORM-SWEEP
revision 3; inputs Android #1851 and iMac #1847, deployment #1844. Start check:
this reconciliation had not been completed; the managed tree was clean at
`1c779b9c`. Exact remote phone report commits were fetched. No product edit,
build, install, production write, deletion, login, environment read/change,
deploy or user email occurred. Reconciliation means comparison of receipts,
source, catalog and aggregate counts; it does not mean a cleanup mutation.

## 1. Installed identity and preservation

Seven supplied report/JSON/context hashes were independently checked against
Git blobs at Android `a492e5444252999d60cfeac27c350832e6e4b795` and iMac
`9c87c15d7ee2006f2b38cb105016f0e18caf39b9`: **7/7 match**. Evidence:
`evidence/release-2-2-4-reconciliation/inputs.json`, with exact source paths.
The APK and ZIP hashes are attested by the phone receipts; the server did not
download or inspect either binary. Physical observations below belong to the
phone agents, not to this server session.

| Phone | Artifact and relationship to R | Preservation attested in the hashed receipt |
|---|---|---|
| A16 | APK SHA256 `b86fd448d7a36a8272c341dd452f9c44dc445c740a571c2d2f626aae4dc0ca6f`; one ordinary exact-lock build and in-place install at 01:17:45Z, 3 November; installed APK rehashed on retries; 154/154 assets | Account 30, eight original durable recovery rows exactly preserved, zero actions/mutations, session/push hashes unchanged; journal `5189f253…`; no new local draft/stage; three generated Downloads removed; Joined Verses foreground, keyboard hidden, lock/forward released |
| iPhone | ZIP SHA256 `10d79e4a7d8f30cae3ad4037c7339d9349386e125cb40c912c9b18278b0f4259`; existing ordinary signed d90d4f01/native35b27392 reused, zero new build/install; fresh 154/154 assets | Account 28, seven original recovery rows and push hashes identical; working=durable `ffb8532e…`; no test draft/stage; Main Feed foreground; WDA/forwards stopped; generated Photos fixture retained |

The server independently compared R's frontend, iOS and shared trees with
d90d4f01: all three identical. The preserved journals, failed actions and older
test IDs must never be replayed. Development signing is not store signing.
Exact-R CI's ten required green jobs carry from #1839; no historical suite was
rerun for this documentation-only reconciliation.

## 2. Fix disposition and the remaining P2

| Finding | Disposition and proof | Owner / next direction |
|---|---|---|
| PS-FUNC-IOS-732 (P1) | **Verified, scoped live/installed.** Both phones fetched server image bytes and rendered identical hashes. iPhone explicitly confirmed room 2 / channel NULL. Android observed the same room route; its exact database channel field was not independently read by this session. Migration 30's reviewed audience matrix, runtime-role proof and live function identity carry from #1844/operator receipt. | Server fix complete for this release; no phone replay. Other-room/class negative controls are carried disposable-DB proof, not new phone observations. |
| PS-FUNC-IOS-740 (P1) | **Verified, scoped live/installed.** Each native pick uploaded once; Send/Create reused the same stored stage with no binary re-upload. Both authors saw normal Feed and own-profile images without scan/Done UI. Independent transport/fault fixtures carry; no live network fault was forced. | Android shared-client fix complete for the observed paths; no native code defect established. |
| PS-FUNC-API-070 (P2) | **Verified, live.** Four removal steps total, four completed, zero open. Grant receipt established the four original objects absent and the scheduler completing the corrected scrub. Fresh aggregate count is unchanged; no new step failure is inferred. | Server; completed. No manual claim/scrub/delete needed. |
| #300 unsubmitted Discard | **Verified local cleanup; server retention pending by design.** Android removed the new draft and composer-stage records, restoring its exact eight-row journal. One unexpired stored stage remains in the matching upload window. Local Discard is not remote byte deletion. | No retry/repost. Normal 24-hour stage expiry and guarded cleanup apply. Exact post-expiry byte-removal proof remains outstanding. |
| PS-FUNC-IOS-731 (P2), supersedes R221-A2 | **Fixed-unverified for cold direct-focus entry.** iMac's latest register retains this state. R's `verseNav.jsx:5145` detects `/feed/item?postId=…`, clears focus/stack and replaces the route on the matching successful deletion. Source/fixture acceptance #1788 carries. Both new normal-focus removals close correctly; neither receipt certifies the original cold direct-route entry condition. | **Android implementation, iMac physical verification.** In the 2.2.5 work package, prove the cold direct-focus successful-delete path and Back preservation under an approved isolated/phone flow; change code only if it reproduces. Do not recreate these deleted posts. |
| PS-UX-IOS-733 (P2) | iMac register **verified** by R2.2.3 native focus of an empty composer. This carries. Android's **empty-history** variant is still unverified: the available rooms have 12/8/5 messages. These are different conditions. | Coordinator chooses an eligible existing empty-history room or isolated physical fixture; Android verifies. No room creation, history deletion or membership change to manufacture it. |

Normal user-removal notices are not moderation-removal tombstone proofs across
Feed/profile/Main Overview. Those source/fixture boundaries carry separately;
no real safety reason or forced hold was used. 731's original physical gap is
why this handoff is release-findings rather than release-verified.

## 3. Phone stage and reversal reconciliation

Dates/times are host UTC, 3 November. Every query is recorded with parameters in
`catalog.json`, `counts.json` and `storage-counts.json`; runnable query sources
are adjacent. Sessions used **rora_audit_ro**, `BEGIN ISOLATION LEVEL REPEATABLE
READ READ ONLY`, checked `transaction_read_only=on`, then `ROLLBACK`. No direct
personal-data row or storage key was read. New aggregate snapshot: 02:45:25Z.

| Phone operation / stage (slot 0) | Receipt outcome and reversal | Fresh aggregate correlation |
|---|---|---|
| iPhone room `286cba80-0255-496a-a6ef-22766524bbd8`, message `09820d59-f3da-4647-922c-63c5cc7593dd` | Upload201, Send200, server/rendered PNG hashes equal; DELETE200 01:12:27.950316, subsequent list absent | In 01:10:30–01:10:50: exactly one stage, now published |
| iPhone post `4082cb92-231d-4c34-b800-279959962d0b`, post3509 | Upload201, Create200, Feed/profile loaded; DELETE200 01:17:52.142554, subsequent own list absent | In 01:15:05–01:15:30: exactly one stage, now published |
| Android room `f60f2447-a8be-44d9-bbcf-bfda6beb9cfe`, message `2711a9ae-1fc4-4890-af04-9d004551867e` | Stored2493ms; Send200; server/rendered PNG hashes equal; DELETE200 01:22:41.794 | In 01:19:35–01:20:00: exactly one stage, now published |
| Android post `32cd470c-38e6-4078-9c4d-ad2271282449`, post3510 | Stored2574ms; Create200; loaded Feed image682ms after response, own profile640px; DELETE200 01:34:03.162; absent Feed/profile | In 01:24:50–01:25:15: exactly one stage, now published |
| Android unused `327cadb5-4671-4c51-896a-9e4083a05b26` | Upload201 02:28:45.115, never published; native Discard removes local draft/stage | In 02:28:35–02:29:00: exactly one stored stage; global stored total1 and expired-stored0 |

These are **time-window aggregate correlations, not ID-level database joins**.
The audit interface cannot filter arbitrary operation IDs. Since API SUCCESS
00:28:30Z, exactly five new stages exist: four published and one stored. Exactly
four new consumer rows exist. The live `composer_stage_consumers` primary key is
`stage_id`, validated; both post/message triggers are enabled. Therefore each
stage has at most one recorded consumer; the four receipt publications agree
with the four new consumers. No extra publication or re-upload is evidenced.

All stages: published91, cleaned7, stored1, reserved0, cleanup0. Expired:
published63, cleaned7, stored0, reserved0, cleanup0. Published historical receipts
remaining after their timestamp is not evidence of leaked bytes or an unexpired
reservation. Live default expiry is **24 hours**. `claim_expired_media_uploads_v1`
retains open-admission bytes, checks active references, and otherwise claims
cleanup with a five-minute retry lease. `complete_expired_media_upload_v1`
requires storage absence before marking cleaned. The new Discard stage is not
due; no premature cleanup was attempted. Its exact `expires_at` was not read by ID; the observed live default and
unexpired count establish that it is not overdue at this snapshot.

Prescreens: total26, finished26; created since deploy3, finished since deploy3;
unfinished0. This supports a drained prescreen queue, **not per-stage successful
classifier/cache reuse**: finished includes other terminal outcomes. Source
`stageComposerMedia` enqueues by owner/digest; the unchanged worker's
`safety_providers.py` reuses eligible screening results. Actual cache-hit fields
for these five operations were not accessible. The no-second-upload proof comes
from the phone network receipts, not from an inferred cache hit.

Additional fresh aggregate reversal reads at 02:53:18Z (`reversal-counts.json`),
since 01:04Z before either phone upload: **posts remaining0, room messages
remaining0; owned-object registrations created5, deletion timestamps4**. This
confirms no newly created post/message remains. The object totals agree with
four removed publications plus one unused stage, but they are not an ID join
or proof of physical storage purge. Screening results created3/completed3 agree
with three finished new prescreens; aggregate counts are consistent with cache
reuse and do not expose a per-operation cache-hit verdict.

Resources: total24, deleted5, created since deploy0. Thus no new work-file
resource was created by these phone tests. Existing work-file-only subtype
counts and exact original-object/variant deletion remain **UNKNOWN** through
this audit interface. Attempted count-only storage queries returned SQLSTATE
42501 (schema permission); no credential fallback or grant change was used.
Phone DELETE200/list absence proves reversal in the app, not physical erasure.
Published stage rows alone neither prove nor disprove physical erasure.

## 4. Live platform and carried deployment evidence

Fresh passive HTTP at **02:46:08Z** (`http.json`): /health200/ok, exact R,
Supabase/sessionStore/Redis healthy, **19/19 workers ok**. Arachnid ready:
8 scans in its process window, successRate1, p50 307ms, p95 446ms, no matcher
error/not-ready hold; last error null. PhotoDNA slot remains unconfigured.
Three protected G-0 routes refuse direct edge403 and answer via Cloudflare200;
health exemption200. Apple available=true; iOS/Android minimumVersion=null,
updateRequired=false. Two receipt-owned removed media URLs refuse anonymous404.

Fresh queues: moderation done95/skipped62, pending/processing/failed0; since
deploy done4/skipped2. Admissions released61/awaiting_review2/cancelled1;
since deploy released2 only. Global hold-reason counts are historical across
all states (adult_policy_violation3, violent_imagery2, screening_unavailable1,
null58), **not** a join identifying reasons for the two active holds. Held text0;
17 essential-worker error codes null; active object withholds0; open removal
steps0. Content reports: open1/resolved_no_action2; child-safety cases2 closed_no_escalation;
takedowns0; parent links0. Account deletion requests: purging2 (the carried008
owner gate); fresh health success does not mean these requests completed.
Subject-state totals: clean7516/actioned4/pending_review122; this global queue
count is not a live-parent or phone-content join. No held content was viewed or released.

Receipt-bound **CARRIED**, as explicitly accepted for #1844: operator
`501558f6` at00:41:46Z proves API8876b7ef sole active, worker8cba9d56 unchanged,
pin build b8551e41 SKIPPED. Rollback chain API51080854 → 3cd52db2 → e5fde932 →
f2b5aab7; web prior dpl_Gn6ydkAcNNfzZFeZEY5kcD6Vhs9Z. Web exact R on all three
hosts, unchanged privacy notice hashes, migration30 reviewed function body,
earlier catalog groups and real service_role/D-066 audience checks carry from
#1844's fresh reads and the operator receipt. **Re-check ON carries from #1809**
and the no-change receipt; fresh healthy re-check worker is additional liveness,
not a fresh mode read. Railway/privileged access was not sought.

Remote read: prod-pin=R, main=b4642c052118e47f296f9373b494e0deb673d1ae unchanged.
Legal bindings357, activationAllowed=false; `checkLegalRelease` returns only the
four expected pre-activation readiness issues already carried in #1844.
No legal text or product bytes change in this receipt.

**Verification limits for the coordinator:** request-level 732 refusal totals
by internal reason since deployment are not available through the count-only
role/public HTTP; generic404 does not reveal the reason. Do not report zero.
Exact five-operation storage/consumer/cache joins and work-file subtype counts
likewise require an operator-produced, count-only READ ONLY receipt if required
for full closure. This is a missing observation, not evidence of a product
failure and not a request to widen the agent's credentials. No new provider
access or repeat deploy verification is requested.

### Carried P1/P2 proof gaps, separate from new defects

The prior server receipt at c354fd80 and current iMac register retain these
**fixed-unverified** scopes. The new sender/author flows do not certify them;
none is reported as a fresh reproduction or silently marked verified here.

| ID | Owner and outstanding proof / conditional fix direction |
|---|---|
| PS-SEC-API-071 (P1) | Server; signed-in other-viewer profile/list denial for held/private/removed posts. Reviewed read-filter correction carries; amend only if a scoped probe fails. |
| PS-FUNC-API-734 (P2) | Server with Android/iMac consumer proof; author board/detail/saved removal redaction while own holds remain renderable. Reviewed projection correction carries. |
| PS-FUNC-API-735 (P2) | Server + Android/iMac; Main Overview own-post removal projection, including moderation tombstones. Ordinary author deletion is insufficient for that moderation case. |
| PS-FUNC-API-736 (P2) | Server + Android/iMac; author human-held Reader/Showcase work stays readable to its author, unavailable to others. Source/fixture proof carries; no live hold was forced. |
| PS-SEC-API-737 (P1) | Server; signed-in board-preview privacy/lifecycle/block denial. Source/fixture and anonymous refusals carry; the signed-in boundary was not observed by these phone flows. |

Coordinator: consolidate these proof gaps with 731 into the 2.2.5 verification
plan or explicitly carry their already accepted proof. Do not commission new
product fixes solely because a physical case was not exercised.

## 5. 2.2.5 package and owner items

Implementation directions below are proposals for the coordinator's next
approved chunk, not changes authored in this verification turn.

- **P2 731 / R221-A2 — Android + iMac:** close the cold direct-focus deletion
  verification gap described above; diagnose/fix only if reproduced. Normal
  focus passes. Preserve late-delete/different-focus and Back guarantees.
- **P3 PS-FUNC-ADMIN-069 — server:** finish both portal projections for a files
  hold and the matching label, then build the embedded portal under its permitted
  grant. Already scheduled for 2.2.5; its initial stage/settlement fix carries.
- **P3 PS-SEC-API-067 — server:** remove internal moderationGate details from
  the author-facing create projection, preserving the ordinary posted view and
  response contract. Recorded in release-2-2-2-source §3; no change here.
- **Carried P3 notes — server:** `listProfileBoards` itemCount/postIds and Verse
  aggregate counters include unreadable rows; unmounted `getPostInteractions` /
  `createPostInteraction` need deletion or authority gating before any future
  mount. Source record: release-2-2-3-source §9.2/§12. The earlier comments-by-ID
  gap was fixed in that release and is not reopened.
- **Other carried P3s:** R222-A4 (Android old room retry seed; preserve it),
  PS-MON-API-061 (server request logs lack a route), and prior report corrections
  remain in the coordinator backlog. The protected-token damage test was fixed
  in 2.2.4 and is not carried as an open defect.
- **Coverage:** Android empty-history733 and moderation tombstone observations
  remain separately labelled. An owner walkthrough on 2.2.4 follows this
  handoff; its concrete findings join 2.2.5. Do not rerun these test posts.

Open owner gates, carried rather than newly audited: owner walkthrough/acceptance;
008 root review for the two purging requests and O-16 disposable-account
deletion/revocation proof (never switch or delete28/30); SIWA login proof;
O-14 triage of the historical non-sweep report; 036 restore proof on another host; store records/console answers/closed test/archive validation after
release-signed artifacts, no agent creation or upload; NCMEC interface/CS-4 provider-dependent reporting and PhotoDNA approval; legal activation grant on 2 December
(reviewedFinalDocuments=true earned, activationAllowed remains false); final
seal/main fast-forward and branch archives/deletions plus separate parking-history
decision/credential and deployment-source closeout. O-6/O-9/O-10/O-17/O-18 and the legal-timer decision carry as last recorded
in c354fd80, subject to the coordinator current list. Older owner/provider gates
are not declared closed by this functional receipt. Alert mailbox routing carries;
no email to a user is authorized by this task.

PS-3.11 and PS-3.26 stay **in_progress** overall. Implemented, independently
reviewed, installed/observed, owner accepted and unverified remain distinct.
MAIN UI TOUCHED: none. Skills used: none (read-only repository/receipt workflow).

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-receipt-2-2-4.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-4-reconciliation/
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
