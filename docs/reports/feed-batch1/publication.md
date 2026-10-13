# Feed Batch 1 — corrected complete client publication

2026-10-13. Branch: `android/feed-repair-batch1`. Worktree: `C:/rw/feed1`.

| Identity | Exact value |
| --- | --- |
| Corrected complete client C | `6f92e43e3b5f703d8e726baa83a579eb84454ae2` |
| Frontend tree at C | `9c9689710c1edf2d2449b132795d74adc63ee2ba` |
| Full repository tree at C | `4b87fd33650c21198a7359f31d8b73c90ef20911` |
| Previous reviewed C, superseded | `6587ccc7b5c9f57a5b42ebe08a163e9ec0d0604b` |
| Consumed iMac review publication | `519836cc943964c0804a4860855202d79019fe12` |
| Final reconciled server B | `ad5159af8b7157ff8a38319a364ca6b833403191` |
| Implementation base R7 | `6da463d5717148160dd05c243ae3f38c6b3d2b39` |

This receipt follows C in a documentation-only commit. Its frontend tree and all executable/build-source blobs must equal C. Use C as the complete proposed client for exact-source recheck; the following receipt is not a different client or combined R. Earlier `publication.md` content at C is the historical first-proposal receipt; this document supersedes it.

IR-FB1-01/02/03 are fixed in proposed source, including adjacent Share portal focus and retained Back ownership, plus Inbox focus after visible entry. Complete earlier Feed Batch 1 repairs are retained. Final B compatibility is explicit, including existing native Reader bookmark removal through Main Saved and truthful failure behavior. No backend source is merged or deployed by this publication.

Evidence: `review-corrections/report.md`, adjacent logs/probes, original `brief.md` and updated `ledger.md`/`coordinator-handoff.md`. All three supplied negatives reproduce before the correction; the supplied review set passes 11/11 in Chromium with the documented Friends entry-animation setup wait and unchanged assertions. Final Inbox focus edit has its own passing supplied regression/lifecycle checks. Concurrent like/save/comment ordering and no-blind-toggle probes pass; focused Node checks pass 11/11. Full required frontend build/prebuild/postbuild passes (69 text assets; zero forbidden findings). Four pre-existing Feed lint findings remain explicit.

Runtime/test delta from reviewed C: FeedSection; packetReconciliation helper/tests; useModalFocus; MobileOverlayPrimitives; ShareSheetModal; MainInboxOverlay. Only FeedSection's source binding changes in `shared/legal/release.json`. No CSS/native/dependency/signing/environment/deployment change. Detailed file mapping is in the correction report. The build was run after the final executable/source-binding changes.

Disposition: ready for iMac **exact-source recheck**, then server assembly and the required operator-owned API/database rollout. Matching corrected review, combined R and device coverage are pending. Neither phone has been polled, built for, replaced or cleared. Both remain R7 (Android pr-18/account30; iPhone account28). Owner retry: none now. Preserve the separately deployed website W/Aesthetic tree.

Local review browser and owned Vite process have stopped. Untracked `.playwright-cli` artifacts remain excluded; no cleanup deletion was retried.
