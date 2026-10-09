# C7-A R2 read-only server watch

SERVER_WATCH_READY, as of 2026-10-09T21:37:10.744575+00:00. Owner explicitly cued START C7-A R2. One 30-minute collector started at **2026-10-09T21:36:14.468Z**, with hard UTC deadline **2026-10-09T22:06:14.468Z**. It stops on PAUSE/END, deadline or loss of reliable collection; there is no automatic restart or extension.

Pinned R `1605270d40847ee95a9d9c869b7c0fa3496cd683`, C `caf423b2f4fd4d6ab202467500c793b26f311a9c`, frontend `21f1ab9f43597c8418f3456e8425e307145f4cd1`, revision2 remain current. Both current installation receipts match; their bytes and supporting evidence are unchanged from completed full reconciliation. API health is healthy at compatible production R1 `b4642c052118e47f296f9373b494e0deb673d1ae`. Main remains R1. No production configuration/deployment or account action was performed. Automatic deployment protections carry forward unchanged. Fable's separate branch is excluded.

Fresh account/participant/current-binding checks passed for accounts30/54 and thread210. iPhone account28 remains outside active observation except binding metadata. The observer captures both message directions for fresh cases, original-operation acceptance/cardinality, fresh cancellation tombstones, admission/hold/release, outbox, inbox/unread and provider outcomes. Tombstones have no thread column: match a fresh operation prefix from the owner before attributing a cancellation to a case. Native presentation requires Android evidence; provider acceptance alone is not display proof.

Verification: syntax passed; complete repeatable-read READ ONLY snapshot succeeded; no other C7-A database collector; live process confirmed after 9 polls, latest successful poll `2026-10-09T21:37:08.159728+00:00`. Polling is5s idle and1s for90s after a new message, with20-message/20-tombstone caps, SQL/query timeouts, changed snapshots only, and a hard monotonic30-minute process deadline. The retained R1 observer is unchanged; the R2 evidence-only variant adds both directions and cancellation metadata, preserving the compatible backend SHA separately from phone source R.

Owner relay should provide case ID, fresh operation prefix/message ID if accepted, and UTC action/capture boundaries. Photo312 and historical operations remain carried without replay. No independent sends, moderation, fault injection or phone action occurred. Readiness is not acceptance; correlate actual fresh cases as identifiers arrive.

Control: `docs/mobile/product-readiness/c7-2026-10-08/server-watch.json`. Evidence: `docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/c7-a/r2-window-1`. Private live output: `/tmp/rora-c7-a-r2-20261009T213614Z`; PID929830; stop file `/tmp/rora-c7-a-r2-20261009T213614Z/STOP`. That private status records final stop even after this publication; do not interpret this dated readiness receipt as an extension beyond its deadline.

## R-PREP message319 / operation534e3158

ACCEPTANCE_CARDINALITY_PASS at `2026-10-09T21:44:46.794911+00:00`. An exact full-operation-ID read for account30 matches one accepted message319 in thread210, one receipt whose request fingerprint matches the message, and zero tombstones. Created `2026-10-09T21:42:41.366+00:00`; receipt `2026-10-09T21:42:41.392521+00:00`; admitted `2026-10-09T21:42:41.405722+00:00`; released/visible `2026-10-09T21:42:45.930897+00:00`. These match the owner-relayed Android response timestamps. The gated preparation recovery and force-stop21:41:12.249–21:41:12.462 UTC remain Android's physical evidence.

One admission released without a hold reason; one first-delivery outbox27 completed `2026-10-09T21:42:47.013696+00:00` in one attempt without error, with deliver/reopen-seats/signal-unread effect names. One inbox event1924 targets319 for account54. The admission-linked moderation job77 completed; secondary job78 was skipped, not a second delivery. Recipient54 has no attached active native installation; no provider-delivery row is recorded. No native notification success or failure is claimed for this outgoing case.

The JSON preserves baseline/after inbox and unread metadata, exact server rows, snapshot evidence and limitations. No fixture was sent or replayed, no production state changed, and the existing collector deadline remains `2026-10-09T22:06:14.468Z`.

Case handoff: `docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/c7-a/r2-window-1/message319-correlation.json`.

## R-ATTEMPT/R-REMOVE operation2698d2b2

CANCELLATION_WITH_NO_ACCEPTANCE_CONFIRMED at `2026-10-09T21:50:01.780115+00:00`. Exact full account30/main_message operation has **one cancellation tombstone at `2026-10-09T21:45:10.436486+00:00`**, **zero accepted messages** and **zero receipts**. The bounded collector first observed it `2026-10-09T21:45:10.779773+00:00` and retained the same cancellation timestamp in subsequent changed snapshots. This matches the owner's approximate21:45:11 cue. Persisted attempts=1 is not an accepted message. No message POST, local deletion abort and repeated truthful feedback remain Android observations; server records do not certify local deletion durability. Thread210 attribution comes from the relayed case because tombstones have no thread column.

Case handoff: `docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/c7-a/r2-window-1/operation2698d2b2-correlation.json`.

## R-REPLY message320 / operation73c885e3

ACCEPTANCE_CARDINALITY_PASS at `2026-10-09T21:50:01.909792+00:00`. Exact full operation matches **one message320**, **one matching receipt**, **zero tombstones**, thread210/account30→54. Created/visible `2026-10-09T21:46:49.927+00:00`; receipt `2026-10-09T21:46:49.953721+00:00`; request fingerprints match. One inbox event1925 targets320. No media admission/outbox row is recorded for this message. Client-only response drop at21:46:51.615, successful original-ID receipt lookup, one send request and one UI row are owner-relayed Android evidence; server independently confirms retained acceptance/cardinality. No resend.

Case handoff: `docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/c7-a/r2-window-1/message320-correlation.json`. Collector deadline remains `2026-10-09T22:06:14.468Z`; no restart, production mutation or independent send.

## R-OWN video321 and concurrent text322

CARDINALITY_ADMISSION_PASS. Owner prefixes58ba8c2f/message321 anddb37a665/message322 each resolved uniquely to a private full operation ID for account30/thread210. Exact counts at21:52:48 UTC found one accepted message, one fingerprint-matching receipt and zero tombstones for each. Video321 created21:47:30.321; receipt21:47:30.348100; admitted21:47:30.366672; released/visible21:47:32.876911. Text322 created/visible21:47:31.380; receipt21:47:31.407327.

At the saved21:47:32.504779 snapshot, video321 was checking with visible_at null, no video inbox event and no release outbox; concurrent text322 was already visible with event1926. After release, one video outbox28 completed21:47:33.897435 in one attempt without error, and one inbox event1927 was present. This independently correlates admission ordering and concurrent text acceptance. Android owns the one-row-per-message and Checking-after-refresh UI evidence. This outgoing video does not close the separate incoming-video case. No replay/send or production action.

Case handoff: `docs/reports/codex-c7-server-main-media-closure-2026-10-08-evidence/c7-a/r2-window-1/message321-322-correlation.json`.

## Owner-relayed R-JUMP reduced-motion finding

Android pr-12/R2 unchanged: normal motion PASS reported; temporary WebView reduced-motion override FAIL reported, bottom reached then337.6px above bottom after layout settling. Android OS preference behavior remains uncertified. Android owns failure preservation and source-track isolation; unaffected cases continue within the existing window. No replacement installed/deployed. The owner has received the coordinator relay; physical R-JUMP reduced-motion remains open. Named raw artifact `r2-window-1/jump-reduced-webview.json` is not yet present on the fetched Android publication; server evidence is the owner relay only. See `r2-window-1/jump-reduced-motion-owner-relay.json` and the consolidated relay handoff report.


## 6. Incoming video — operationef83ce92 / message323 / inbox event1928

**Server acceptance, release and provider delivery correlated.** Exact retained-record check: **22:06:22.125603 UTC**, 2026-10-09. Website account54 → Android account30, thread210.

| Identifier or stage | Result / UTC |
| --- | --- |
| Message | **323** |
| Operation prefix | **ef83ce92**; unique message/account/thread mapping, full operation counted privately |
| Inbox event | **1928** |
| Message created | **21:58:58.199** |
| Acceptance receipt | **21:58:58.225567** |
| Media admitted | **21:58:58.242426** |
| Admission decided | 21:59:13.620212 |
| Released / visible | **21:59:13.625176** |
| First-delivery outbox29 completed | 21:59:14.160396 |
| FCM delivery183 accepted | **21:59:20.973193** |
| Android notification first observed, owner relay | **21:59:23.519** |
| Android update under the same key, owner relay | **21:59:26.496** |

Verified **one accepted message, one fingerprint-matching receipt, zero cancellation tombstones, one first-delivery outbox, one inbox event and one provider delivery/attempt**. The outbox completed without error; FCM acceptance has a provider receipt, no error code and no uncertain outcome. Saved evidence first captured the video checking/invisible before release.

Android should match **event1928/message323** against the native notification key/payload. The supplied timestamps follow provider acceptance, but exact native identity/presentation remains Android evidence. The same-key update does not establish a second server send; one delivery/attempt is recorded. Owner tap, correct-thread navigation and video playback are not certified by this server correlation. **No repeat send.**

The collector stopped automatically at **22:06:14.469 UTC**, its original deadline, after352 successful polls; its process is absent and no restart occurred. The subsequent exact lookup was the owner-requested one-shot read of retained records, not an extension.

