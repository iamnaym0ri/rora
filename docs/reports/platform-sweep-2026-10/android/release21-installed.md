# Release 2.1 Android artifact and benign-image receipt

**Installed artifact reused and observed successfully for R2.1 78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd.** No rebuild or reinstall was needed. One fresh benign image in existing DM thread 2 (account 30 to account 28) released automatically as message **343**, then was unsent and proved absent after reopening. Account 30, session and legitimate drafts were preserved.

Task android-release, execution android-mvx458lh-701nx, release-source **#1608**, deploy-verified **#1617**, phone terms **#1395**. This is the Android receipt only: no store-signing, recipient-device observation, whole-batch completion or owner acceptance is claimed.

## Source and installed artifact (C / I)

Fetched origin/server/platform-sweep-r and read exact R2.1. All four supplied release artifacts match their published SHA256 hashes: proposal, assembly checks, disposable-Postgres proofs and store forms. Evidence: evidence/release21/source-and-apk.json.

Git comparison against installed release 2 (85b10e22ccc7936024b58d116487b95e304f324a) proves **all 2,536 files under rora-frontend outside ios/** are identical. The only frontend delta is the iOS privacy manifest. The proposal carries reviewed client cfb9e32d and permits artifact reuse. The release-2.2 checkpoint391f0d4f is separate and not installed or represented as R2.1.

| Item | Evidence |
|---|---|
| APK | rora-85b10e22-debug.apk, 18,520,833 bytes |
| SHA256 | **8d3d03f77077ba010ac409fd3c755d40b0c7b7d8f25a0d8f4c9ab33732fe757c** |
| Fresh installed bytes | Pulled base.apk to output/release21/installed.apk; hash equals the previous release artifact and receipt |
| Package | com.rorasocial.app,1.0.0/build2; last update still2026-10-31 16:55:33 local |
| Signing | Carried by exact APK identity: development certificate SHA2562883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556 from release2-installed.md |
| Build/install | Neither performed; no check_go build/install request needed for artifact reuse |
| Receipt URI | receipt://android/78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd/rora-85b10e22-debug.apk |

No product, binding, dependency or native source changed. Three Vercel guards remain false and activationAllowed=false. Twelve inherited untracked entries remain untouched. No broad suite or old flow repeated.

## Preservation and safety (I / P2)

Fresh status2026-11-01T00:50:42Z and screenshot showed Samsung Home, awake/unlocked, no keyboard/holder/forward, no Dialer or call UI. Launcher intent brought Rora forward. Own lock00:51:00.964Z; fresh preservation00:51:09.453Z: account30, five drafts, zero actions/mutations. All five row hashes and journal matched the previous completed receipt exactly.

Final preservation00:54:53.550Z: account30/all five keys remain, four substantive rows byte-hash identical. Only the pre-existing empty draft:message:main:2 bookkeeping envelope refreshed (empty text/reply, zero files, no GIF hint). Zero actions/mutations; durable journal and mirror agree at e7257169fdd6036c6c8ad88f923db5ce5c39f75e811d47de75c1f6cf0719d6de. All session, push and CSRF cookie hashes and non-recovery push storage hashes unchanged. Full journal equality across the social action is not claimed.

No uninstall, clearing, logout, account switch, phone network/accessibility change, call, report, follow or user email. Normal activity/read/notification history remains.

One final Feed tap was refused because the dock was covered; no tap injected. The helper left its own9222forward, so the first final-preservation attempt refused. After fresh Home status and second own lock, only that owned forward was removed; launcher intent and final preservation succeeded. Lock intervals00:51:00.964–00:54:40.861Z and00:54:47.484–00:55:04.877Z. Final00:55:05.829Z: Home, no keyboard/lock/forward. No social action repeated.

## One upload and reversal (P2 / O)

Fresh mounted state proved thread2, account30, participants28/30, counterpart28, empty composer/no attachments. Generated512px PNG sweep-release21-android-20261101.png:7,002bytes, teal rectangle/orange circle/test text only. Visually inspected; SHA256 **46c90693925026211b5458b32507064e8fcde9e2b457a0b29a6728ddbedd369d**. No people or existing media used.

Native keyboard insertion reordered one character; actual caption was **[sweep-test] R21 Android enign shapes 20261101.b**. The exact value was read and guarded before the single Send. Required prefix retained; no edit or second send.

| UTC,1November2026 | Event |
|---|---|
|00:52:48.758|Native picker selected only generated file; bounded observation found no upload mutation during attach |
|00:53:10.869|One native Send intent, freshly checked target/caption |
|00:53:12.330|Status-first200/absent |
|00:53:14.605|Oneupload201/stored; upload/operation **f742748b-591a-42af-948c-c260e091d782**,slot0 |
|00:53:16.028|Onesend-staged201, **message343**,sender30,thread2 |
|00:53:17.249 /00:53:19.437282|Server created / **released automatically** timestamps (host/server clocks kept distinct) |
|00:53:56.039|After nativeBack/reopen:343visible/full,released,pendingfalse,failedfalse,image loaded,no scanlabel |
|00:54:22.650|One nativeConfirm Unsend for everyone, scoped to owned tagged343 |
|00:54:23.767|DELETE /rora/main/messages/343 **200**,messageId343 |
|00:54:31.091|NativeBack/reopen: no tagged row/state, emptycomposer,0attachments |
|00:55:03.113|Exact generated Downloads file hash matched; only that file removed;absence proved |

Initial send response carried checking/soft-hidden metadata; final sender UI had no scan label. Release is established by server projection, not merely the local preview. The attachment retained a local preview URL; no cold remote-byte rendering or separate recipient-phone display is asserted. No retry/duplicate upload, forced scanner failure, production-administration action or email. Successful Unsend does not assert deletion of audit or legally retained storage.

## Verification and disposition

**PASS:** node docs/reports/platform-sweep-2026-10/android/evidence/release21/verify.mjs checks source/artifact identity, fresh preservation, exactly one upload/send, automaticrelease, one DELETE, reopenedabsence, generated-file and lock/forward cleanup. The first evidence assertion counted passive GET refreshes as mutations; corrected to require exactly one non-GET(DELETE), retaining all request evidence. No product change resulted.

**Implemented/reviewed:** clientcfb9e32d passes#1579/#1580 carry; upstream serverR2.1#1601/#1606,native#1600. **Installed/observed:** reused development APK and this focused live R2.1 upload/reversal. **Owner accepted:** not claimed. **Unverified:** recipient display, Play signing/install, SIWA sign-in/deletion, wider legal/store/seal gates. No global finding promotion from this smoke.

PS-3.11/PS-3.26 remain **in_progress** with this Android evidence. No new release-blocking defect found. Server reconciles the iMac receipt. Release2.2 contracts#1610/#1615 are context only; no implementation/incorporation in this task. Skills: **rora-android-phone**, including README. MAIN UI TOUCHED: none. D(disposable database): none this turn. Screenshots remain local under output/release21 (surrounding owner content); hashes in verification.json. Sanitized receipt metadata and generated fixture committed.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release21-installed.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release21/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/social-ledger.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
