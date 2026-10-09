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
