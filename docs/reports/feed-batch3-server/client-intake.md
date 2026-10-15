# Feed Batch 3 — client intake and focused contract finding

Consumed complete proposed C `73837907e68003afde8a35f847257f97f5404071` and publication `234118611aa52e105af49c6eec7fa1fe1ce14a61` directly. Its frontend is `d17f254abfe61d895e896922c04c428c1fe43361`; it correctly requires S `79b56524cfd64e52d574a683a9f42fef4a7175e9` / backend `42a5b36b0708e8428afd36fa468943a7db7401fe`. Android's local build, 26 checks and Chromium/WebKit evidence were consumed, not rerun or relabeled independent clearance. Initial caret positioning remains unverified.

## Integration preparation

An isolated local index combines the exact client frontend and proposed server backend. All 306 legal bindings pass after merging the two client contributions (MainShell, FeedSection) with three backend contributions (mainController, mainContentService, messagingService). No path conflicts or non-binding legal changes. Activation remains false. Native trees, dependencies, deployment guards and separate admin/website trees are preserved. The client's older S3 backend is excluded.

[Preparation receipt](evidence/client-integration-preparation.json) identifies local tree `8d9202626e14bbae2869c18197fe693419f3286d` and legal blob `4ee4794e795d1e3faf2fd4c29d11a68191247590`. **This is historical preparation, not a combined R, reviewed source or eligible installation handoff.** Final assembly consumes matching reviewed successors and actual rollout receipts. No phone, production or provider action occurred.

## Android injection — FB3-INT-01, query normalization mismatch

Exact source: C `73837907e68003afde8a35f847257f97f5404071`, `rora-frontend/src/main/feed/shareDelivery.js`, against S `79b56524cfd64e52d574a683a9f42fef4a7175e9`, `backend-logic/roraArch/services/feedShareRecipientsService.js`.

The client normalizer strips one leading `@` (`/^@/`); the published server strips all (`/^@+/`). For input `@@alice`, the client sends `q=@alice`. A valid 200 response normalizes `query` to `alice`. `VerseShareRecipients` then rejects it because it compares `data.query !== normalizedQuery`, presenting a friend-loading error. This is a narrow input-normalization defect, not an authorization failure or a server outage.

Evidence: [client-query-contract.json](evidence/client-query-contract.json) and its reproducible [exact-source check](evidence/client-query-contract.mjs). Both actual exported functions run with database/logger imports isolated; no production request. Four ordinary inputs pass; two repeated-prefix inputs fail. This is source-level contract proof, not a newly claimed browser/device reproduction.

Required action: Android aligns the client normalizer with the already-published server contract, adds the focused repeated-prefix/response-acceptance regression, and includes the correction in one complete successor (bundle any iMac findings). Retain stale-query/account checks; do not relax the response guard or change the server API to mask the discrepancy. Server made no competing shared-client edits. Scope is small; no baseline suite restart. Update the single Android ledger with this finding.

## iMac injection — review the complete pair and affected delta

Client C and server S above are available. Review the proposed client/backend/SQL against your investigation `bc9aa4b5fa7fa866d717ea2a1d1feacbcff27b08`, carrying unaffected evidence. FB3-INT-01 is a concrete server-side contract-integration finding for Android to correct; confirm the eventual complete C closes it alongside any independent findings. Continue backend/SQL review while the small client correction proceeds. No production authorization has been granted for Batch 3.

The client adds durable unkeyed edit/delete evidence of type `mutation`; platform pre-installation and preservation checks must include every recovery row type, not only draft/action or historical totals. Uncertain edits/deletes still have no server receipt and must not be replayed. No account switching, credential replay, social test sends or phone replacement is requested for review.

## Current boundary

Both phones remain R11. Deployed API remains S3. The exact [rollout proposal](rollout.md) is fully prepared and unchanged; new additive SQL/API authorization follows matching reviews. Required next inputs: Android's corrected complete C and iMac's exact client/backend/SQL dispositions. No operative Batch 3 R exists, and installation/owner acceptance are not claimed. The owner need not perform a readiness checklist.
