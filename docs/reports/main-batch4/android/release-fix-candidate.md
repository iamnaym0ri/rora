# MAIN-B4 client release-fix candidate (FR1)

2026-10-17. Task `android-fix-release`, execution `android-mvbyguk2-uqt1d`, triggered by #242 / `cf711940-b3ab-408f-8d78-737ab1906e96`. Implementation **127c6e24049ed0c190e6f13fc4f9654fbec62e26** (full pin in verification), on `android/main-batch4`, from clean `8caffa4dd5a6d03bfa1de3fe99bba147faa3cf53`. The following documentation commit is the published candidate. Source work, not a new installed or owner-accepted release.

## Changes and source authorization

- **B4-R-IOS-02:** `AttachmentPicker` seeks a paused, unstarted video to `min(0.001, duration/2)` after finite metadata loads. This requests its opening frame without Play, a canvas thumbnail, another object URL or a change of selection ownership. Explicit Play, inline controls, one-playing-video behavior, failure copy and cleanup remain. Chromium's actual synthetic MOV and MP4 paint pixels before Play; iPhone verification remains required.
- **B4-R-IOS-03:** `MessagesSection` only uses a native Look Into placeholder when `activeMode === "lookInto"`. Retaining the work destination for tab restoration no longer leaks its text into a Main DM. Conversation/draft state is retained.
- **B4-08.5-ACT:** `MESSAGE_ATTACHMENT_RELEASE.enabled` is **true** in this candidate. Receipt `MAIN-B4:cf711940-b3ab-408f-8d78-737ab1906e96:B4-08.5-ACT` binds to the owner's04:05Z source-activation instruction and findings #242. This is **not** an operator/capacity receipt. Default consumers select the previously reviewed staged transport and decimal threshold. Tests use the actual enabled source; explicit rollback fixtures still exercise a closed gate.

| Limit | Candidate |
| --- | --- |
| Per file, all supported surfaces | inclusive **50,000,000 bytes**; reject50,000,001 before hashing/preview work |
| Main/native Look Into DM count |3, unchanged; selected aggregate150,000,000 bytes |
| Look Into Channel Hub count |1, unchanged; selected aggregate50,000,000 bytes |
| Per-file staged multipart body |51,048,576 bytes |
| Upload timeout |240,000ms; status/read30,000ms |
| MIME/type support | unchanged: DM images/videos; Hub images/PDF/text |

Server authorization and processing admission remain mandatory. Stage503 prevents commit and never selects a legacy fallback; durable uncertainty remains for status-first recovery. This source does not override server settings. Saved native/Hub/Main receipts remain readable during rollback, including404/uncertain cases covered by retained tests.

**Release condition:** server supplies matching provider/memory/timeout capacity proof; owner supplies the Cloudflare body-limit reading (at least51,048,576 bytes) and applies `RORA_SCAN_MAX_INLINE_BYTES=50000000` and `RORA_VIDEO_INLINE_MAX_BYTES=50000000`. Agents did not change these. This candidate ships in the next reviewed combined R after operator/deployment receipts. Installed R2ccb0ec0 still has the gate closed.

## Inputs and ledger reconciliation

Fetched exact `23085ed82d303c1170f96badc84897a99d9be308`, `b4a8cbb0bd911c63fd84c7e064bc0f737d1e941e` and R`2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49` from origin. Both supplied artifacts match raw Git SHA256: [final report](https://github.com/iamnaym0ri/rora/blob/23085ed82d303c1170f96badc84897a99d9be308/docs/reports/main-batch4/final-report.md) `af9dbfa0…` and [deployment verification](https://github.com/iamnaym0ri/rora/blob/b4a8cbb0bd911c63fd84c7e064bc0f737d1e941e/docs/reports/main-batch4/server/evidence/deploy-verified-r-2ccb0ec0.txt) `dbd4e582…`. Full pins in [verification](release-fix-verification.json).

Refreshed29 ledger rows, including stale server-led04.1/.5/.6,05.4,10.3/.5,11.5/.8,13.2,15.4,R.1/.2/.3/.9. Source reviews, deployed RPC/schema/catalog/report-index evidence and reconciled install observations remain distinct. All112 IDs remain; owner acceptance stays unset. Historical reports are unchanged.

**Owner05:30Z supersedes the old private-work non-defect conclusion:** joined account30/My Library303 sees zero works3449–3452. This is an open server access/projection defect under the member-content rule. Client follows server authority; it grants no access and rewrites no rows. Exact per-work setting fields/values must reach the owner before any owner-applied rewrite. Distinct219/228 identities remain explicit.

**B4-R-IOS-01 stays open:** #240/#242 empty Reader composer focus pans the document388; Create pans214–319. Direct Edit keyboard boundary and lower-left reply swipes pass separately. FR1 changes no viewport/native files and does not preempt iMac. Latest integrated iOS source isd98701fe; its forthcoming native delta needs integration/review before assembly.

## Focused verification

- [57 Node checks](release-fix-tests.txt): default threshold/counts/aggregates, MIME rejection, actual release selection, durable submissions, sequential stages, lost responses, status-first recovery, rollback and server capacity refusals.
- [42 Hub checks in5 existing files](release-fix-hub-tests.txt): pass. [Initial failure](release-fix-hub-before.txt) was the old10MiB expectation after activation; updated to accept50,000,000 and reject50,000,001. No runtime relaxation beyond the requested threshold.
- [Four runtime files ESLint](release-fix-lint.json): zero errors/warnings; existing suppressions retained.
- [Chromium preview](release-fix-preview.chromium.json): actual160x120 MOV/MP4, nonblack sampled pixels, paused0.001s before Play, playback, single playing clip, cancel preservation,3/3 URL cleanup, zero sends. Existing synthetic `embed-worker/proofs/fixtures/real-encoder/mov_default.mov` and `mp4_faststart.mp4`; no owner media.
- [Chromium placeholder](release-fix-placeholder.chromium.json) and [WebKit journeys](release-fix-final.webkit.json): mounted work→Main→work→Main; Main hint correct both times, separate drafts retained. Work reads only; fixture presence/read calls intercepted. No production requests.
- [Chromium staged flow](release-fix-native.chromium.json) and [WebKit staged flow](release-fix-native.webkit.json): actual enabled gate, **no source override**; two files→one mocked commit→lost response→navigation→status-only reconciliation, unrelated draft preserved. No duplicate send or legacy route.
- Windows WebKit advertises a codec but rejects the local video fixtures (carried U6 limit). [Initial failure](release-fix-preview-first.webkit.json) retained; final probe records fallback/cleanup, **not first-frame success**. iPhone MOV/large-file proof remains required. Initial CLI multiline argument parsing failed ([output](release-fix-preview.chromium.txt)); the existing Node runner then executed the scenarios successfully. No new harness.
-309 legal bindings match; only the attachment-release binding refreshed. `activationAllowed=false` and every other legal field/binding preserved. Backend/native/infra/dependencies unchanged. No build/install/deploy/phone action or real social/report mutation.

Reproduction reuses `prepare-attachments-probe.py`, `prepare-list-position.mjs`, existing API helpers and `run-comments-browser.mjs`. [Preview scenario](release-fix-preview.cjs) uses the existing composer fixture; [placeholder scenario](release-fix-placeholder.cjs) uses the injected `mockAuthenticatedApi` helper from U11/U12. U16's native journey was reused with the obsolete gate override removed. Local Vite proxies were disabled, browser routes blocked nonfixture traffic. The named browser/two Vite sessions stopped; this turn's diagnostics removed.

## Handoff

Publish one client-candidate for exact iMac review. Remaining dependencies: IOS-01 native contribution and MOV/large-file review; server member-content correction and capacity proof; owner env/Cloudflare; new combined R, deployment verification and both in-place installs. B4-S-T1 stays server-owned. No owner acceptance or batch completion claimed.
