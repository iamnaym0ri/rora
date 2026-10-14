# Feed Batch 2 — C01 corrected complete client

Branch: `android/feed-repair-batch2`.
Complete successor C: `b0db2dc52b442981a767d97688109616a813fa5e`.
Previous reviewed C: `1ac209133238dac02adb3dce6e8ed616e35263f9`.
Exact trees, changed-file inventories, source dependencies and evidence hashes: `publication.json`.

## iMac exact delta recheck

Review successor C against `273eb62d3e6c6b76edad668d0063c35de0b7ec41` / IR-FB2-C01. Only MainCommentsSheet, commentDelivery policy and its focused test change in client source. The shared journal/hooks and accepted UI/font/avatar/keyboard/detent/focus infrastructure are unchanged. Android retains shared ownership. Carry the prior accepted evidence; no baseline restart or intermediate installation.

Cancel now allows two bounded read-only receipt checks and another bounded batch on a later sheet visit, while retaining the durable no-resend marker. Matched canonical resolution merges one row and releases Send. A journal-classified definite noncommit releases locally after Cancel, retaining the draft/reply. Access loss, expiry, unknown status and wrong work/text/parent cannot release unresolved evidence. No text-only match, comment-cancel endpoint, rollback claim or new-ID resend. A connected correction keeps newer composer text and reply target together during acknowledgment.

The supplied regression is preserved under `review-c01/supplied/`; its original two failures are in `review-c01/before.txt`. The extended `probes/cancel-resolution.cjs` passes nine scenarios through Cancel, reload, resolution and a subsequent legitimate distinct submission. Two delayed-response lifecycle cases pass for closed resources and reset sessions. Retained delivery/recovery probes pass same-ID/exact-payload retry, IME, canonical deduplication, native persona refresh and newer-draft ancestry.20 selected unit checks, changed-file lint and production build pass. Details and limits: `review-c01/report.md`. No new live/device evidence is claimed.

The existing isolated fixture workflow is unchanged: `python docs/reports/feed-batch2/prepare-probes.py`; start Vite from rora-frontend on4198 with `--config output/playwright/feed-batch2/vite.config.mjs --host 127.0.0.1 --port 4198 --strictPort`; then run the PowerShell `docs/reports/feed-batch2/run-probe.ps1 -Name <probe>`. CJS probes remain portable. Unit command is in the correction report.

## Server dependency / assembly

Required corrected S3: `d075861bf4a0d3281db2665fad7e68f73e6e1e84`.
Backend tree: `9c70636bf7c0d085f64228a4f7fd88644d1546a1`.
Consumed reconciliation: `c2ffff8bd8221ce95fdc37ff3132f82939c28c4d`.

Published contracts and exact S2→S3 production delta were checked: moderation moves before fallible persona projection with its replay guard intact; request/response, fonts/persona/avatar, canonical recovery postId and operation contracts remain unchanged. S2 is rejected and superseded. C keeps the R9 backend lineage; server assembles S3 separately. No migration, environment change or deployment was performed here.

Match both successor reviews before assembly. Preserve the complete C frontend, S3 backend and both prior legal binding contributions. S3 remains a proposed deployment dependency; successful authorized API rollout receipts and exact combined R must precede device builds/installations. The old C+S3 preparation is historical, not a current candidate. Preserve website W/Aesthetic.

Both phones remain installed R9; Android pr-20/account30 untouched. No owner retry now. Eventual installation requires a safe stopping point and fresh signing/session/account/draft/pending inspection under existing authority. Carry physical keyboard/gesture/accessibility and current authorized-media-byte limitations, Verse-native notification/Overview/pagination gaps and protected evidence.
