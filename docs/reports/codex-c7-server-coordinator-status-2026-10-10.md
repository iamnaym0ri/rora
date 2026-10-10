# Rora C7 — full server status for coordinator reconciliation

Prepared **2026-10-10 UTC**. Server track: `server/c7-main-media-closure`. This is a reporting and read-only reconciliation handoff. Development, testing, installations, collectors and releases remain paused until explicitly resumed for a named scope. The coordinator returning does not itself restart a window.

## 1. Current position and decisions needed

**Production remains R1; both installed phones remain R2. This is intentional and compatible.** The API and dispatcher runtime in R2 is identical to the deployed R1 backend. The worker is also unchanged. No backend deployment is missing, and different commit labels do not justify redeploying unchanged services.

The server has completed its R2 integration, both installation-receipt checks and all requested server correlations from the first R2 Android window. Today's reconciliation adds the subsequently published Android proof: **incoming video323 / operation `ef83ce92` / event1928 is closed**, including native identity, owner observation, tap, correct thread, playback, seek and HTTP206. Photo312 remains closed. Neither requires another send. Banner, sound and vibration were not separately certified for either case.

The installed client still has the confirmed late-layout/reduced-motion Jump failure. Android has published a proposed correction, **`8d7dac39fa3d1f184936b67b1d6423c270127b42`**, which is neither installed nor deployed. Its exact-source iMac review is not present on the currently fetched iOS branch. The owner says iMac has completed a separate status report; reconcile that report before concluding what review remains. Do not reuse the earlier PASS for a different source.

The coordinator's immediate decisions are:

1. Reconcile all three reports and explicitly resume the intended work. Keep current R2 installations and existing production while reviewing the proposal.
2. Establish the final client source and matching iMac review. After agreement, server integration can preserve the existing backend/safety lineage and publish the next combined candidate, followed by matching new phone receipts and affected physical checks. No successor candidate was assembled for this status request.
3. Resolve the normal-path R-EDIT owner observation, and schedule remaining physical and separately privileged cases without repeating valid passes.
4. Before any later website release, resolve **Vercel read access returning HTTP403** and reconfirm its deployment/rollback records. Public website assets still match R1. This is a release-readiness limitation, not evidence of a website outage.

**Main/media readiness, Verse readiness and beta readiness remain unclaimed.** This report is not a release approval or a test-start cue.

## 2. Evidence freshness and access limits

Today's actions were Git fetch/read, retained-artifact hash checks, local process/source inspection, Railway read-only control-plane queries and public health/asset GETs. There were no new message/account database queries, provider screening jobs, sends, replays, builds, test suites, migrations, configuration changes or deployment actions. Historical results below retain their original scope and timestamps.

| Fresh check | Result |
| --- | --- |
| API health, 2026-10-10 07:38:21.820 UTC | `ok`; Supabase, session store and Redis healthy; full deployed SHA is R1. |
| Railway source/deployment inventory | API and dispatcher SUCCESS on their existing R1 deployments; worker SLEEPING on its existing deployment; all unrelated deployment IDs unchanged from retained release evidence. |
| Automatic deployment controls | Zero Railway deployment triggers across all 12 services. `git.deploymentEnabled: false` in frontend/landing/waitlist configs on main, both device reporting refs and the current server checkout. Existing cron schedules are distinct from automatic Git deployment triggers. |
| Website public bytes | Both `rorasocial.com` and `app.rorasocial.com` returned HTTP200 HTML and entry assets matching retained R1 SHA256. |
| Vercel authenticated control plane | Project-list GET returned HTTP403. Cause not established; no token rotation/login/configuration repair attempted. Current project deployment IDs and rollback READY status could not be freshly reconfirmed. Last successful retained control-plane proof: **2026-10-09 19:45:38.314 UTC**. |
| R2 install receipts | Both current published receipts still match exact R/C/revision/frontend, successful preflight and data preservation. No new preparation checkpoint is needed. |
| Android R2 window evidence | All **55/55** manifest entries match recorded byte counts and SHA256; exact event1928 native proof reconciled. |
| Source parity | R1/R2 backend, worker, native projects, package lock, deployment config and unrelated website trees match. R2 application runtime is exact reviewed C; only its documented extra frontend contract test differs. |
| Prior collector | Recorded PID929830 remains absent. No collector was started or extended. |

The health payload reports current internal jobs `ok`, none halted, and the last drift scan checked 68 subjects with zero alerts. The signup-eligibility cumulative counter is 914 successful runs out of 915 while its latest run/status is healthy; this report does not erase that historical counter difference or diagnose its cause. Health snapshots do not certify all product workflows or every scheduled service.

**Existing infrastructure exception:** Railway `audience daily` still reports FAILED with no active deployment. Its deployment pointer is unchanged from the prior release inventory. This is not a newly introduced C7 failure and was not repaired under this reporting scope. It remains an explicit separate operational item; do not describe all Railway services as healthy.

Fresh machine-readable evidence is in `docs/reports/codex-c7-server-coordinator-status-2026-10-10-evidence/`: `production-readback.json`, `website-readback.json`, `source-reconciliation.json` and `retained-evidence-reconciliation.json`. The website receipt explicitly records the403 and separates retained control-plane data from fresh public bytes.

## 3. Exact source, candidate, installation and publication identities

| Identity | Full pin |
| --- | --- |
| Batch / current installed candidate | `RORA-C7-20261008` / revision **2** |
| Tested combined R2 | `1605270d40847ee95a9d9c869b7c0fa3496cd683` |
| Accepted client C2 | `caf423b2f4fd4d6ab202467500c793b26f311a9c` |
| Combined R2 frontend tree | `21f1ab9f43597c8418f3456e8425e307145f4cd1` |
| Combined R2 root tree | `9ffe1d1ccd66526c63b7827655d21800b6e2e5c5` |
| C2 frontend tree | `c43f4b6af183179ccd8f2703d412b3c85bf73e14` |
| Exact-C2 iMac final PASS publication | `fa7ffa1ba6f0d05cfb294c2de3771b2703b07ca3` |
| Android R2 installation publication | `67569380f87623450e57d1c02f9084c91bf11df5` |
| iOS R2 installation/current fetched iOS publication | `7bf9f958c053a9bca18401a2f7cd8ec4787d443d` |
| Current fetched Android status publication | `7138bfd7ab2b54a02df548581b472d49f4901a18` |
| Android R2 physical evidence/pause publication | `9ac7016c17fb3f3c31a30b759b227b2e9ad1939c` |
| Proposed client source, not installed | `8d7dac39fa3d1f184936b67b1d6423c270127b42` |
| Proposed client frontend tree | `0189f23b7545fe5ba32315900edc5c7eac4e9595` |
| Proposed source documentation head | `979b99b16377640bb4a935dcef8480352f695415` |
| Main / actual production R1 | `b4642c052118e47f296f9373b494e0deb673d1ae` |
| R1 client C1 | `f489267a4a880f18618bd6e473f41e50339fa352` |
| R1 frontend tree | `14320df2d48c44f0146a0b50c8f455eda3e13c1e` |
| Server documentation head before this report | `33298018eb4bd6694fc2eaca8cb58c59a083124d` |

Build exact combined R, never a later documentation tip. Current `server-candidate.json` remains the R2 publication receipt, SHA256 `58b35721a46d5765c0da5c86cb7c6a1911929e88f794c5564eab7d62713d1e25`. Its original pending-install fields describe publication time. Subsequent install receipts and `coordinator-device-handoff.json` establish both installations; do not rebuild because of stale publication-time wording.

`server-live.json` intentionally records the completed **R1** production release and historical R1 device parity. It does not supersede the current R2 phone receipts. `android-client-ready.json` describes historical C1; `android-install.json` describes installed R2; `android-repair-source.json` on the repair branch describes the uninstalled proposal. These are different milestones.

Both R2 phones retained accounts, sessions, signing and two original drafts through in-place installation. Android pr-12 on Galaxy A16/account30 pulled back the installed APK and matched all 159 packaged web files. iPhone11/account28 verified 159 installed web files, signed artifact/install inventory and preflight; native binary bytes were not extracted from the iPhone. Neither installation began with a pending action, so pending-action migration is not certified.

| Artifact, intentionally platform-specific | SHA256 |
| --- | --- |
| Android installed APK | `2662c7b8ef3f7987fdd8ab810c8c43ec9ea2fe2005b1ec480d582800c4747173` |
| Android packaged web manifest | `9716e16b0ac2b0771bb7fbdd1c4d6736c530c49f0b2e6685d5431c49ddc432ad` |
| iOS built Debug app binary | `46ef53c903563c0a8e713b7f0fc11af867d4790222f03d7af4a50512109706fb` |
| iOS installed web manifest | `0e5b3cd0174c1db47eb2b9b0f382e61694b0f99338f5c459544a96da864dc9c6` |

Different native/web artifact hashes do not invalidate source parity. iOS signing/APNs remain **development**; the archive is development-signed, not a distribution certification. No APNs environment change occurred.

## 4. Production architecture, inventory and rollback

The stack remains React/Vite/Capacitor clients; Railway API, push dispatcher, media worker and Redis; and OVH-hosted Supabase/Postgres17/storage reached through the existing private Tailnet/gateway/Supavisor path. There is no separate production-like development database to use casually for tests. Isolated rehearsals used disposable local Postgres/PostgREST with synthetic data.

The API uses private media admission before release. Images use the established image screening path and videos the established Video Intelligence path. Incomplete/error results remain held; genuine human decisions retain precedence. Same-owner exact-content reuse is bounded to the existing 30-day policy; cross-owner reuse is not allowed. Protocol2 phone cohort28/30 and existing private infrastructure are unchanged. Specialist/mature-content activation remains off.

Railway project `694d97d3-76cc-4fac-a1e0-1c376221b722`, production environment `85b92c97-449a-42ec-9919-0be2d81e43b8`. Current source labels must be retained accurately:

| Runtime target | Deployment ID | Actual source / state |
| --- | --- | --- |
| API `rora` | `68126557-d466-4e12-8f82-690704dead69` | R1, SUCCESS |
| Push dispatcher | `4298cb76-8597-4866-b04a-c53ff9ffded6` | R1, SUCCESS |
| Media worker `adorable-analysis` | `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` | `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`, SLEEPING |
| `rora-tail-gateway` | `2d0fe012-7235-4e6c-a0bb-dd4f47e2b812` | SUCCESS; no Git SHA reported |
| `rora-tail-pg` | `715c064b-f309-49a1-90cc-92c5bf448613` | SUCCESS; no Git SHA reported |
| Redis | `6cdd774c-4df2-43be-91ad-703aabd7b684` | SUCCESS; no Git SHA reported |
| `function-bun` | `c15b5dff-c1ee-4448-b52b-9b86fd371e6d` | SLEEPING; no Git SHA reported |
| `builder` | `56210975-4eda-4169-b65b-4b17db2e6651` | `e1b3056779c72d454beda2fb86cad57730cff371`, SUCCESS |
| `verse rec worker` | `af429663-a7ce-4e89-8306-9ec85ac377c2` | `256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1`, SUCCESS |
| `growth daily` | `fdbe9986-60e7-49bd-be91-110df5129f54` | `256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1`, SUCCESS |
| `audience daily` | `ccb26812-e72f-4c45-8269-bfaa411ffb54` | `4fc7df4341654c78a2b336ce7a2770b28d92acd3`, FAILED, no active deployment |
| `scrapper` | `26cadcfc-2aa1-480a-872e-3ce11cd278b7` | `256b58db6bc7a726b8ef5a2b6b6f4927af62fdf1`, SUCCESS |

API and dispatcher applicable runtime tree: `36f6708168a0db4d30efe244b509b4270cf6865b`. Worker tree: `4c0ffe3e0aa2b494c8eb8a3d03e5e51b321a9770`. R2 matches both. The proposed client changes neither backend/worker nor native/deployment guard files relative to C2; future integration must still preserve the combined lineage and confirm its final diff.

Retained Vercel main website and **rollback target for the next website-only release**: `dpl_J1NMujiNcZ6wvVkqE9yJKMymy3L6`, source R1. Public entry `/assets/index-CmlulDSJ.js` still hashes to `91b383dcdd750f85f53c9b236859befdf9b9913b4e532272c380ebf3a5a21aa4` on both website hosts. Last confirmed landing deployment: `dpl_A8g1sENtyP8cy4mX4J8xj5dHaZX2`; waitlist: `dpl_8kfbzERU3aFdz3uZWK9HM4uy5HfF`. Those are retained authenticated records, not fresh Vercel confirmations today.

The earlier R1 release's emergency rollback receipt is separate: previous source `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`, API `cbf30cc4-2b71-4c9e-b99b-6230747d9cb1`, dispatcher `9214ec71-dced-43c0-a05f-b1996d6551d8`, website `dpl_H1ZQw9r6Ko7zJHc9CN4foKKh89pi`. It preserved admission protection and all existing migrations but would restore older owner-label behavior. It is historical emergency evidence, not the preferred rollback for a new website-only change. No rollback was performed.

Preserve all 15 existing admission-related migrations. A future website rollback must leave API/dispatcher/worker and database protections intact. Native rollback is separately coordinated: no uninstall/storage clearing, and no assumption that an older app can safely read the newer durable journal. No migration, credential rotation, configuration expansion, worker/landing/waitlist release or APNs change belongs to the prospective client release.

## 5. Completed server fixes and release proof

**F-MW2 is deployed and smoke-tested.** Any older ledger/README saying “undeployed” is historical and superseded. Its physical acceptance is case-specific; it is not a blanket whole-product pass.

| Preserved implementation | Purpose and proof |
| --- | --- |
| F-MW2 `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2` | Restores omitted moderation metadata and admission annotations in send/history/thread reads while preserving filtered conversation previews. Held messages must not become recipient-visible rail previews. Original evidence `e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3` remains preserved. |
| Exhausted-retry correction `cbac8e1b28b888930687a1b87c811b4bb328695f` | When retry exhaustion moves the canonical ledger to awaiting-review while a moderation marker still says checking, owner/authorized-reviewer reads reconcile against the matching subject, owner, admission ID and revision. Missing/mismatched lookup withholds additive status; human decisions and access/redaction remain authoritative. Batched lookup avoids N+1 requests; no migration/provider change. |

The R1 release followed explicit exact-candidate/window authorization and matching device preflights. Main advanced by verified fast-forward from `ae721153…` to R1. Only API, dispatcher and main website were deployed. Worker, other services, landing/waitlist, configuration and credentials remained unchanged. No repeated speculative deployment was used.

Completed release evidence carried forward:

- Actual API/dispatcher source, public health and website asset verification; bounded runtime log review without observed errors.
- **16 unique affected browser cases** against deployed website bytes with API traffic mocked and unmocked traffic blocked. Initial 15/16 exposed a coordinate/actionability harness issue during panel animation; the harness was corrected and the targeted case passed three repeats. No runtime patch or extra deployment resulted.
- **306 legal source bindings** matched; legal activation remained false. **105 read-only migration/catalog checks** confirmed all 15 existing migrations; no migration was applied for C7.
- Harmless image310 and video311 using phone-less accounts50/64, thread208: checking projections, private hold/access denial, automatic release, authorized bytes/ranges, outsider denial, and one delivery/inbox/unread effect per message. The rail retained its prior delivered preview during hold. Temporary ordinary sessions were removed; fixtures remain as evidence.

These historical smoke results do not authorize a new send and do not prove native display. Accounts50/64 being phone-less is a recorded fact at those checks, not a fresh account assertion today.

## 6. Completed R2 integration and durability repair

R2 preserved all original client fix intents: preparation ownership against duplicate optimistic rows, finite-index Back fallback, attached file-picker lifetime, and re-reading current recovery journal state/attempts before adoption. Subsequent repairs cover cold-offline reconnect, original-file reselection, reading-position restoration, edit-mode Jump exclusion, explicit Jump cancelling stale anchor restoration, strict IndexedDB checkpoints, failed durable removal and Main error feedback.

The historical abrupt-stop operation `0947aa67` had no retained server message/receipt/tombstone. The longer-wait comparison `20dcb1ce` mapped once to message318. Preserve both without replay: timing alone did not diagnose the problem, and localStorage readback was not disk-durability proof. Android traced the persistence mechanism and introduced strict transaction-completion checkpoints, preserving operation identity, snapshot, attempts and recovery ownership.

iMac blocked `fbcc339470634ec16e63d8c65810fe6a70dbcc69` on failed durable removal/missing Main feedback. Corrected C2 `caf423…` closed `IOS-REVIEW-DELETE-CHECKPOINT` with matching final PASS. `8419ecc2` and earlier blocked preparation remain historical comparison evidence, not ready candidates.

R2 application runtime equals C2. Both earlier server test corrections were already included by Android and were reconciled, not duplicated. R2 adds only the frontend contract-test adjustment `rora-frontend/src/main/contracts/savedSubmissionsLive.test.mjs` for confirmed-without-removal and removal-marker cleanup. Browser/build proof ran against an equivalent application tree; that final test-only change was separately verified.

| Retained verification | Result / limit |
| --- | --- |
| Focused Chromium integration |32 passed:15 deletion/UI,13 storage/root-gate,4 original-file reselection. |
| Actual journal module process termination/reopen |4 isolated cases passed; acknowledged completion to termination21–31ms. This is not physical phone/power-loss proof. |
| Mobile contracts |205 passed;3 macOS/Swift checks skipped on Linux, with unchanged-native prior iMac proof carried. |
| Account contracts |274 passed after correcting one stale source assertion; initial273/274 evidence retained. Application code unchanged by that correction. |
| Lint/syntax |Affected3 runtime files linted;13 JS/MJS files plus corrected contract syntax checked. |
| Legal |2 guard tests passed;306/306 source bindings, zero mismatches, activation false. |
| Web build/bundle guard |Build passed;18 Command Panel checks,9,526 freeze checks,69 text assets,7,751,452 bytes, zero forbidden findings. Existing large-chunk warning retained. |
| Backend admission suites |113/113 carried by exact unchanged runtime tree. |
| iMac exact-C2 final review |15/15 WebKit deletion/UI cases,75/75 contracts, original Main reproducer and documented adapted module reproducer passed; seven source hashes verified. |

These tests were not rerun merely to prepare this report. They do not override the later installed R2 scrolling failure. Native Main journal results do not certify website persistence, Channel Hub's synchronous dispatch path or broader Verse durability.

## 7. C7-A R2 server correlations — all requested relays

All event times below are **2026-10-09 UTC**. Account30 is Android; account54 is website @rora; all messages here are thread210. Server evidence used bounded read-only collection and exact retained account/operation queries. Full operation identities were matched privately; only prefixes are published. Cardinality is as of each recorded check, not a count of client HTTP attempts.

| Case | Identity | Acceptance/cancellation and release | Effects and cardinality |
| --- | --- | --- | --- |
| R-PREP,30→54 | `534e3158`, message319 | Created21:42:41.366; receipt41.392521; admitted41.405722; released21:42:45.930897. | One message/receipt, zero tombstones; outbox27 completed21:42:47.013696; inbox1924; recipient unread0→1. Exact check21:44:46.794911. |
| R-ATTEMPT / R-REMOVE | `2698d2b2`, account30 | Cancellation tombstone21:45:10.436486. | One tombstone, zero accepted messages, zero receipts. Exact check21:50:01.780115. No replay. |
| R-REPLY,30→54 | `73c885e3`, message320 | Created/visible21:46:49.927; receipt49.953721. | One message/receipt, zero tombstones; inbox1925. Exact check21:50:01.909792. |
| R-OWN video,30→54 | `58ba8c2f`, message321 | Created21:47:30.321; receipt30.348100; admitted30.366672; released21:47:32.876911. | One message/receipt, zero tombstones; outbox28 completed21:47:33.897435; inbox1927. Exact check21:52:48.317809. |
| Concurrent text,30→54 | `db37a665`, message322 | Created/visible21:47:31.380; receipt31.407327. | One message/receipt, zero tombstones; inbox1926; no media admission required. Exact check21:52:48.295270. |
| Incoming video,54→30 | `ef83ce92`, message323 | Created21:58:58.199; receipt58.225567; admitted58.242426; decision21:59:13.620212; released13.625176. | One message/receipt, zero tombstones; one admission; outbox29 completed21:59:14.160396; inbox1928; FCM delivery183 accepted21:59:20.973193, one attempt. Exact check22:06:22.125603. |

At **21:47:32.504779**, video321 remained checking/invisible with no video inbox event or release outbox, while concurrent text322 was visible with event1926. The later video release produced its single effects. This confirms the admission boundary without blocking unrelated text. Android separately recorded one UI row per message and Checking after refresh; no new held-media byte-access test was performed during this correlation.

For319–322, recipient54 had no attached native installation at the checks; zero native delivery rows are neither a push failure nor native-display proof. For320, dropping the successful client response at21:46:51.615, the one-POST count, original-operation receipt lookup and one UI row are Android evidence, separate from server uniqueness.

Android's published R-REMOVE evidence now adds restart cleanup after the deliberate local deletion abort: truthful feedback remained actionable, then cancelled cleanup completed without replay. Exact deletion-complete-to-kill timing and timeout/late-outcome variants remain unrun physically. Do not turn one tombstone into proof of every local durability boundary.

### Incoming video323 reconciliation, now complete

The retained server record shows one release outbox, one inbox event1928 and one FCM delivery183/attempt, with no outbox error, provider error or uncertain provider outcome. Provider queue time was21:59:14.792162; provider acceptance was21:59:20.973193.

Android's later published and hash-verified evidence supplies the missing presentation stages:

- First native notification observed **21:59:23.519**, updated **21:59:26.496** under the same key. Native inspection at22:04:00.152 records exact payload **event1928**, `n=1`, `quiet=false`, channel `rora_notifications`, Launcher topmost. A same-key update does not establish a second send.
- Owner confirmed website Sent/accepted, one displayed notification and the correct video after one tap. The owner-observation file was filed22:11:03.224535; that filing time is not an exact human-response timestamp.
- Foreground observed22:07:53.821; selected thread210 at22:07:58.702; message323 row at22:07:59.863; video readyState3 at22:08:02.780.
- Playback after a real tap advanced 0→2.422404 seconds, decoded 720×1560, duration 6.481733 seconds, no error. Seek completed at 3.889039 seconds. The media response was HTTP206, `video/mp4`, bytes 32768–346788/346789. Playback check finished22:08:40.964 and media was paused afterward.

**Result: PASS/CLOSED for this incoming-video case.** The source file `message323-correlation.json` remains a historical server-only snapshot that originally lacked native proof; the consolidated correlation receipt and this reconciliation supersede that pending status. No resend, collector restart or provider action was needed. Banner/sound/vibration remain uncertified. Cross-system timestamps retain their clock limits; no precision latency claim is inferred by simply subtracting phone and database clocks.

## 8. Physical case ledger and open client work

This table reconciles Android's published report; it does not claim fresh phone observation by the server today.

| Case | Current scoped status |
| --- | --- |
| R-MIG |Two existing drafts migrated/hydrated with preserved account/session: PASS. Actual pending-action migration: NOT RUN. |
| R-PREP |Instrumented strict preparation checkpoint, force-stop, original identity/snapshot recovery, wrong-photo rejection and original-photo319 accepted once: PASS. |
| R-ATTEMPT |Strict sending checkpoint persisted attempts1; force-stop before message POST; recovered original unknown operation: PASS for that boundary. |
| R-REPLY |Successful-response drop, same-operation reconciliation, one POST/copy/UI row320: PASS. |
| R-REMOVE |Cancellation, aborted/repeated local removal, truthful feedback and restart cleanup: PASS for exercised path. Final-delete/kill, timeout/late-result variants and account boundaries remain open. |
| R-OWN / checking |Video321 plus concurrent text322 and Checking after refresh: PASS. Existing278 displayed Awaiting review; a fresh privileged human transition is not certified. |
| R-COLD |Cold offline recovery automatically about 10.9s after reconnect, session retained, no Retry/sign-out/foreground workaround: PASS. |
| R-BACK |Measured196-row history, anchor22, offset−275, scrollTop3509 restored with delta0: PASS. Dedicated late-media physical matrix remains partial. |
| R-JUMP normal motion |PASS for the measured R2 sample only. |
| R-JUMP reduced motion |FAIL twice on installed R2: bottom initially reached, then337.6px above it after layout settled. Temporary WebView media-query override; OS preference behavior not certified. |
| R-EDIT |PARTIAL / unresolved owner observation, described below. No confirmed new keyboard runtime defect. |
| Incoming photo312 |Closed historical native event1917, operation `7cd04a94`, owner observation, one tap, thread210, decoded736×736 photo. Do not repeat. |
| Incoming video323 |Closed by today's retained-evidence reconciliation. Do not repeat. |
| Inbox swipe/Back |R1 native pass carried, no new inbox runtime change. Loading-state behavior not separately certified. |
| Camera/permissions, accessibility sizing/TalkBack, counterpart calls, destination export |NOT RUN in this R2 window. R1 share-chooser handoff is not proof of saving, locating and opening the exported file. |
| iOS affected physical cases |Not established by the server's fetched install/source-review receipts. Reconcile the iMac report; installation and mocked WebKit PASS are not physical acceptance. |

Preparation force-stop request/return:21:41:12.249–21:41:12.462. Sending checkpoint stop:21:43:48.843–21:43:48.975. Android gated continuation after actual strict transaction completion and measured browser/host clocks; this is instrumented commit-boundary/process-stop proof, not natural ungated timing, hardware power-loss or storage-eviction certification. No arbitrary delay/readback is treated as durability proof.

### Proposed late-layout scroll repair

Receipt status: `ANDROID_REPAIR_SOURCE_READY_FOR_IOS_REVIEW`, source `8d7dac39fa3d1f184936b67b1d6423c270127b42`, frontend tree `0189f23b7545fe5ba32315900edc5c7eac4e9595`. Only runtime file changed relative to C2: `rora-frontend/src/main/messages/hooks/useMessageScroll.js`; other differences are evidence/docs and the associated visual test.

Android's mechanism: the earlier explicit Jump cancels the old anchor, but media load can precede React's final row dimensions. The prior observer no longer holds the latest destination, and reduced motion makes a one-time bottom assignment. The correction retains the latest destination through row growth until user takeover, clears it for older-reading restoration, and avoids treating layout-induced scroll events as a deliberate move to older messages.

Reported focused proof: old runtime fails the delayed-growth reproducer in both motion modes; corrected source has **16 unique Chromium passes** (14 affected plus2 automatic-latest cases),13 contracts, lint and diff checks. No new APK, installation or full baseline rerun. The current fetched iOS branch still carries C2 review/install, not an exact8d7 review. Source proof has not yet become a new combined candidate or physical pass.

Required affected reruns after an agreed successor: open at latest through delayed media; incoming at latest versus older reading; Back/profile/Verse anchor with late media and user takeover; immediate Jump normal/reduced motion with the existing 2-second/2-pixel bound plus later stability; older pagination and edit-mode Jump exclusion. Carry unrelated valid recovery, photo and video results forward.

### R-EDIT observation

The owner saw Save/Cancel hidden after a helper additionally scrolled/refocused the textarea. The initial helper PASS only checked focus, Jump exclusion and horizontal bounds; it did not certify whole-form visibility. Corrected real-autofocus geometry records keyboard cover 358px in 832px viewport, keyboard top 474, chat body bottom 404.29 and buttons 328.48–356.83: visible bounds. PAUSE arrived before owner confirmation. Resume with one normal-path observation; if it reproduces a real app defect, investigate within the coordinated scope before expanding a repair. No keyboard source change has been made for this observation.

## 9. Earlier evidence and latency attribution

A1 and iPhone A7 correlations, including messages307/308, remain completed evidence. Each iPhone sample had one inbox/provider attempt; release-to-outbox intervals0.609/0.410s and release-to-APNs acceptance2.974/2.227s were recorded separately from native banner/quiet-update/tap evidence. Do not repeat historical sends to populate a new report.

The first Android capture on2026-10-09,02:26:34.020–02:36:34.164, had no confirmed accepted send and no native events. It remains inconclusive, not a push failure. Later photo312 and video323 are distinct accepted cases; they do not retroactively turn that empty capture into a pass.

Historical latency attribution, measured from retained Oct8 server metadata:

| Stage / sample | Observed interval and interpretation |
| --- | --- |
| New-video admission→release,7 examples288/290/296/298/300/305/308 |11.616–24.143s. This is not all provider compute. |
| Submission reservation→provider operation |9.713–13.943s for roughly 9.4–11.6MB clips; includes upload/auth/network/persistence. |
| Worker object fetch |0.187–0.484s, overlapping other measured intervals; do not sum overlapping stages. |
| Result→release |0.177–0.197s. |
| Release→outbox drain |0.410–1.356s. |
| Same-owner exact-content reuse,6 examples295/301/302/303/304/309 |3.841–4.431s admission→release; no cross-owner reuse. |
| Warm versus cold claim observations |About1.01–1.06s warm versus2.70–2.97s cold; consistent with roughly1–2s extra in these samples, not a controlled A/B estimate. |

No scheduler regression was demonstrated; earlier inline polling/fast-drain work was already deployed. Keep the bounded 30-second inline poll and existing coverage/restart guards. Worker sleep remains enabled. There is no verified “$1” always-on quote; memory/model residency may cost more. Owner cost/sleep decisions require actual measurements and separate scope. Mixed host/device/database clocks require their retained offset samples; provider acceptance is never phone-display proof.

## 10. Isolated A4, A8/A9 and exact-session dependencies

### A4 completed isolated coverage

Disposable Postgres17.6/PostgREST and actual API handlers, synthetic adult rows and harmless media: **19/19 decision cases and24/24 API cases passed**. Coverage includes checking, timeout/error/incomplete screening, review/refusal/cancellation, human decision winning a stale worker, owner projections, denied recipient/outsider/anonymous held bytes, and exactly-once release effects/cursor behavior.

The corrected baseline was 23/24; its real exhausted-retry owner-state defect produced `cbac8e1b`. Earlier harness assumptions about held rail previews/refused empty shells were corrected and retained as harness history. The isolated exhaustion setting used 3 attempts versus the normal 8; it is not evidence of a production retry-limit change. Internal containers had no published ports, the app gateway was loopback-only, external fetch was blocked, and no production database/provider/email/push/phone was used. Containers/network were removed. This closes isolated coverage, not physical reviewer/session scenarios.

### A8 / human review

Harmless held message278 remains the named case. Before an explicitly cued decision, establish a fresh normal private sign-in to a genuinely authorized reviewer, verify the exact actor/session and current tier/authority through ordinary paths, and confirm authority over278. The historical saved privileged session returned401; preparation did not establish a current privileged session. Do not mint roles, bypass review or auto-clear a hold to obtain a pass. Record actual decision/audit plus recipient observation after a real authorized action.

### A9 fixture preparation, not live completion

Six benign hashed fixtures exist (solid-color PNGs, silent WAV, PDF and text). **20/20 local multipart/class-policy checks** passed:12 DM unsupported WAV/PDF/text refusals across Main/Look Into/Verse DM/Verse chat,4 PNG controls,4 Resource/Hub document parser/policy checks. Resource/Hub PDF/text can be accepted by the parser yet remain human-review held as `unsupported_media_class`; that is distinct from DM refusal. Historical Verse13/13 schema and14/14 API coverage carries within its own scope.

Before any selected A9 live action, the owner must pin the subject, roles, supported writer, effective original content/config/revision and restoration route. Capture sensitive original bytes privately and publish only hashes/presence/coordinates. Current preparation has no completed production upload/release/access/restoration proof.

| Candidate/input | Existing preparation and remaining requirement |
| --- | --- |
| Accounts50/64 |Historical adult phone-less server fixtures; recheck only when a named case is resumed. Main profile/persona slots need exact field/original/writer selection and fresh ordinary sessions. Thread208 is server smoke, not a reason to repeat it. |
| Group209 |Owner30, members28/54, originally blank avatar. Current writer has no clear-avatar restoration path. Select an explicitly disposable adult group with supported cleanup or record a narrow justified deferral; do not mutate209 while promising restoration to blank. |
| Reader/Showcase/Hub candidates |Verse291/persona376,292/377,293/378, owner50;294/persona379 reserve. Historical metadata is invite-only, raw revision3 with empty image fields. It is not a fresh effective canonical snapshot or proof of current phone membership. |
| Board / private observer |No controlled board or exact second authorized private-Verse observer/member is pinned. Owner must select them. |
| Hub / Verse messaging |No writable Hub channel or enabled Look Into/Verse DM/chat context is pinned. Resolve current capability/standing; Look Into work discussion media-disabled behavior can be expected. |
| Restoration |Use canonical versioned writers and normal resource/fixture cleanup. An old raw builder hash is not the effective original. Do not SQL-clear, reassign arbitrary old URLs, clear while an admission may later install, or promise a whole-Verse reset. |

The runbook maps Main/profile/persona/group/board slots, canonical design/config, Reader/Showcase/Hub Resource writers, Hub message/document holds, Main forwarding and Verse/Look Into messaging. It includes owner/viewer/outsider observations, range/access checks, restoration and refusal boundaries. Main post/Create remains retired. Live calls are unscreened and separate; external GIF import retains allowlisted staging. Account78/minor scenarios remain untouched. Broad Verse testing begins only after the Main/media gate, with separate scoped authorization.

### C7-S / W-S exact session

Refresh iPhone account28's private installation identity and match exactly one current live session/binding with the expected revision/protocol/APNs environment. Identify the separate ordinary session for named revocation. October5 fingerprints are historical, not current keys. Ordinary named revoke and separately cued `GO W-S REPLACEMENT` injected session-end are distinct cases. No sign-out-all, privilege fabrication, uncoordinated account switching or production fault injection. Restore the intended28/30 state afterward under the named procedure.

Other carried owner decisions remain open: post-test video service-key rotation, legal disclosure publication, upload-key backup, worker sleep/cost choice, O-WA4 wording/scope, specialist applications and media quality/HEIC limits. No new credential/provider/legal activation action is authorized by this report.

## 11. Stopped observers, cleanup and resume sequence

Server R2 collector: start **2026-10-09 21:36:14.468 UTC**, deadline22:06:14.468, ended **22:06:14.469**,352 successful polls, last success22:06:07.169964. Process absent, no automatic restart/extension. The exact video323 read at22:06:22.125603 was a bounded retained-record correlation after the collector ended, not a restarted collector. Older collectors also have retained completion receipts; no observer is armed now.

Android's published cleanup finished **22:18:39.098 UTC**: test edit cancelled without saving, media paused, app Home/background, same session and two original draft hashes in legacy/durable storage, zero pending actions. Observers/interception/motion override/CDP forward removed; Wi-Fi/data restored; animator setting restored to original absence; no held callback released and no send during cleanup. Native notification capture ended22:00:04.473; tap observer ended22:08:04.065. This is last published physical state, not a phone inspection today. iMac owns its separate cleanup/current-device report.

Recommended coordinator sequence, subject to explicit resume:

1. Accept this report, Android's current ledger and iMac's fresh report; identify the intended next scope. Keep R2 installed while final source/review is settled. Suspend old late-arriving action replies; do not release held callbacks or replay old operations automatically.
2. Resolve the exact8d7 review or corrected successor through the owner. Integrate only agreed client runtime into the existing combined server lineage; preserve both backend fixes, native projects, guard/legal bindings and the applicable server contract-test correction. Do not replace the combined tree with the repair branch based on older C. Fable's desktop/tablet Aesthetic Verse work remains excluded.
3. Publish exact new R/C/revision/combined frontend plus actual runtime comparison and applicable validation once agreement is satisfied. Candidate publication enables phone builds; it is not deployment or a live-window start. Both phones' new install/preflight receipts must match; R2 receipts cannot certify changed code.
4. Run affected physical checks against the compatible existing backend in named owner-coordinated windows. Android/iMac readiness precedes controlled sends. Arm a server collector only for cases needing it, publish UTC start/deadline, and stop on END/PAUSE/deadline/loss of reliable collection; no automatic restart. Carry photo312/video323 and unaffected passes without replay.
5. After required physical acceptance, select a separate website release interval outside measurements. Restore authorized Vercel read access, recheck currency/source/config/guards/rollback and obtain the exact combined release authorization. Current evidence supports main website only plus new phone builds. Keep unchanged API/dispatcher/worker, landing and waitlist deployments intact. Do not advance main under this reporting request.
6. Complete remaining Main/media physical and selected C7-S authority/fixture cases with explicit restoration receipts. Only then consider the broader Verse gate and beta decision. The pre-existing audience-daily failure and other owner decisions need their own prioritization; do not silently include them in the client release.

## 12. Evidence and workspace map

All server paths below are relative to **`/home/iamnaym0ri/projects/rora-c7-closure`** unless explicitly absolute. The server branch is `server/c7-main-media-closure`. This report's later documentation commit does not change tested R2 or main.

| File/directory | What it establishes |
| --- | --- |
| `docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json` |Immutable R2 candidate publication. |
| `docs/mobile/product-readiness/c7-2026-10-08/server-live.json` |Actual R1 release, historical rollback, release/smoke evidence. |
| `docs/mobile/product-readiness/c7-2026-10-08/coordinator-device-handoff.json` |Current installed parity, operational hold and latest reconciliation pointer. |
| `docs/mobile/product-readiness/c7-2026-10-08/server-r2-relay-correlations.json` |All retained relay correlations, now including video323 native reconciliation. |
| `docs/mobile/product-readiness/c7-2026-10-08/server-watch.json` |Stopped bounded observer. |
| `docs/reports/codex-c7-server-coordinator-status-2026-10-10-evidence/` |Fresh read-only currency, source and retained-artifact reconciliation for this report. |
| `docs/reports/codex-c7-server-repair-successor-2026-10-09.md` |Completed R2 integration/report. |
| `docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/candidate-r2-successor/` |Exact-source comparison, iMac review, validation, manifests and installation reconciliation. |
| Same base evidence directory, `release-r1/` |Release, deployment/assets, legal/migration/config checks, browser proof and phone-less smoke. |
| Same base, `c7-a/r2-window-1/` |Server snapshots, exact records319–323/cancellation, final collector closure and original finding relays. |
| Same base, `latency.md`, `a4/`, `a9/runbook.md`, `owner-cue-sheet.md` |Latency attribution, isolated boundary proof, prepared fixture/authority/restoration matrix and remaining cues. |
| `docs/reports/phase8b-main-physical-preflight-session-2026-10-05.md` |Retained exact-session procedure; refresh identities before use. |
| `docs/reports/codex-c7-r2-all-relays-for-android-2026-10-09.md` |Earlier single six-relay packet. Video-native pending/source-unpublished wording is superseded by this report. |
| `docs/reports/codex-c7-server-paused-coordinator-handoff-2026-10-09.md` |Historical stopping-point record; today's report reconciles subsequent published evidence. |

Android source-of-truth publications read for this report: `android/phase8b-device-testing` at7138bfd7 contains `docs/reports/codex-c7-android-coordinator-status-2026-10-10.md` and 55-file `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r2-window-1/`; `android/c7-reconnect-fix` at979b99b1 contains `android-repair-source.json`, `codex-c7-latest-scroll-2026-10-09.md` and the focused source proof. Full publication SHAs are above and in the reconciliation JSON. Published iOS install/report/evidence at7bf9f958 remains the latest fetched iOS source; unshared later work is not inferred.

Preserved local workspaces: original `/home/iamnaym0ri/projects/rora` contains owner/local changes and private environment access; it was not reset/stashed/cleaned. `/home/iamnaym0ri/projects/rora-c7-r2` preserves earlier integration comparison work. Private old collector directory `/tmp/rora-c7-a-r2-20261009T213614Z` is stopped; durable sanitized evidence is committed, so resumption must not depend on temporary files. Credentials, message bodies, private original media and full operation IDs are not included in this handoff.

The owner-facing copy is one Markdown file, `C7-Server-Full-Status-for-Coordinator-2026-10-10.md`, under `/mnt/c/Users/roras/Downloads/roraDev/2026-10-08-codex-c7-server/`. No ZIP or new test fixture is required to relay this report.
