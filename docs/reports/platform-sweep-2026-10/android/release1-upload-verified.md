# Release 1 Android receipt — benign upload verified

Execution `android-mvu1ji44-5ubvz`, owner retry a2, 29–30 October 2026 UTC. Bound to release-source #1188 and deploy-verified #1226: **R `662e3cf2f48468b657189c424bf9c95a12ab5f41`**. Owner terms #1145 and this turn's coordinator note authorize one benign upload and reversal. This supersedes the Android release blocker #1235 for successful upload proof; the earlier failed operation remains cancelled and must never be replayed.

**Android upload and reversal verified on the unchanged installed client.** One ordinary native Send stored the generated image and created message339; its image loaded and persisted after native Back/reopen. Known-content health reached ready, 100% successful scans and zero holds. The test message was then unsent with HTTP200 and was absent after reopening. No new installation, build, store action, deployment or environment change occurred.

## Exact artifact and start-of-turn checks

Fetched exact R from origin; remote `prod-pin` still equals R. The installed APK before/after and retained `C:/rw/verse-s2-out/s2-s2-ux2r.apk` all hash to **`46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b`**. Artifact `s2-s2-ux2r.apk`, source `ccee4b3f`, package `com.rorasocial.app`, version1.0.0/build2. R, `ca86a9e1` and `ccee4b3f` share frontend tree `d41216028d5c9331694ea911e73a62e1c191ccd7`. No build/install check_go was needed because neither action occurred.

The prior attempt's board receipt and cancellation were checked before any new upload. Fresh account30 journal at23:57:51.347Z equals the prior final journal `2955bba2…`; five drafts, zero actions/mutations, empty thread2 composer. Current owner counterparty28/thread2 was verified by read-only inspection. Initial launcher/no keyboard/no keyguard/no lock/no forward and standing availability established the safe starting point. An exclusive own lock was held23:57:36.102Z–00:02:01.741Z.

The working tree contained unfinished Round2 signup-gate changes from a separate task. Those product files, tests, report and evidence remain uncommitted and untouched by this release receipt. Only this release's documentation/evidence, social ledger and context are committed. Three deployment guards remain false; `activationAllowed=false`. No legal binding or product edit. Skills: rora-android-phone and its README. MAIN UI TOUCHED: none.

## Physical and live evidence

All times UTC; 23:xx is29October and00:xx is30October. Phone/client and server timestamps are reported as observed; no clock-equality assumption.

| Event | Result |
|---|---|
|23:57:59.524 before health|HTTP200/status ok/R. knownContent holding/not_checked, scans0, both holds0, no success/error yet. This retry did not diagnose or change the prior provider401 configuration.|
|23:59:39.725–40.621 one native Send|Account30→28 in existing DMthread2. Caption `[sweep-test] Android release 1 retry benign shapes 20261029.`. Reviewed512px generated colours/shapes/text PNG,7107bytes, SHA256 `6f4ee8532b4de46f775d2dc807413fc65d0e24d5729472d7e287ba6a70e17164`. No people or sexual imagery.|
|Upload/operation|`733c1dce-9e70-41d1-9c82-0f06b7bd287d`, slot0. Status-first absent, then exactly one upload POST returned201/stored; one send-staged POST returned201 with **message339**, sender30, thread2. No manual or automatic second upload observed.|
|Initial asynchronous review|Send response carried soft_hidden/under_review_notice/checking. Later ordinary sender UI showed the image loaded, no pending/failed row or review notice. This transition is recorded, not omitted.|
|23:59:53.194 after-upload health|knownContent **ready**, scans1, successRate1, latency204ms, not_ready0/matcher_error0, lastSuccess23:59:43.804Z, no lastError.|
|00:00:09 native reopen;00:00:23.907 inspection|Tagged image/message persisted, image loaded, pendingfalse/failedfalse. Screenshot after-send.png and native action log. Sender-side proof; not a separate counterparty-device read.|
|00:01:03.630–04.197 reversal|Native Unsend for everyone→Confirm; **DELETE /rora/main/messages/339 returned200**, messageId339. No other message modified.|
|00:01:23 reopen;00:01:24.085 inspection|Tagged test text absent, failed rows0, composer empty, attachments0. Reopened-absent screenshot.|
|00:01:25.564 final health|R unchanged, ready, scans2/successRate1/both holds0/no errors. Counters are global; the second scan is not attributed to Android.|

## Preservation and cleanup

Fresh before/after account30 reads prove all four original full-row hashes unchanged, all row keys retained, five total drafts and zero actions/mutations. Session, push-install and CSRF cookie hashes and push storage are unchanged. Only the pre-existing empty `draft:message:main:2` bookkeeping envelope refreshed; whole-journal equality is not claimed. Final durable journal and recovery mirror both `324e4d1d3315b157f006efafc5e7cd0dfa10f05f857464a910254de59bed7e89`.

Removed only `/sdcard/Download/sweep-release1-retry-android-20261029.png` after verifying its fixture hash; absence proved. HOME restored; final status00:02:03.362Z shows launcher/no keyboard/no forwards/no lock and unchanged installed version/update time. No account switch, logout, network or accessibility change. Ordinary activity, cancellation/unsend audit and notification history are intentionally preserved.

## Disposition and limits

- PS-3.11, PS-3.12 and PS-U.04 remain **in_progress at batch scope**, with the Android unchanged-artifact/upload/reversal component verified. Server combines this receipt with the iPhone receipt and its production evidence. Related001/003/005/006/013/709–714 are for canonical-owner reconciliation, not unilaterally closed here.
- Earlier failed operation `5d6d1532-5d68-4f86-bc34-35f5664b096d` was cancelled by #1235. Reconciliation of restricted temporary storage from its provider401 remains with the server; successful new upload does not prove old storage erased. This does not block the new Android successful-upload receipt.
- No mock block-path test on the phone, separate peer-device proof, new store-signed installation, owner acceptance or whole-release completion claim. Previous source reviews carry; this is delta physical/live evidence only.
- Verification: `node docs/reports/platform-sweep-2026-10/android/evidence/release1-retry/verify.mjs` checks actual receipts, one Send/upload, publication, reopen, HTTP200 unsend, cleanup, artifact/tree identity, original-row/cookie preservation, health and retained guards. It is an evidence check, not a simulated product test.

Evidence codes: **P2** native A16 touches/keyboard/screenshots; **I** installed bytes and fetched source tree inspection; **C** passive response/health receipts; **D** documented assertions; **O** owner retry/terms and coordinator authority, never owner acceptance.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release1-upload-verified.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release1-retry/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/social-ledger.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
