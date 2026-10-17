# MAIN-B4 final report: combined R2 `4bc50183`

**Status:** R2 is deployed and installed on both phones, and both installs are independently reconciled. **Batch 4 is not complete.** Section 1's top-priority iPhone root-scroll requirement (B4-R-IOS-01) is still a confirmed defect. One release-findings round is open for it and for one unverified iPhone 50 MB proof. Nothing in this report claims owner acceptance.

Written by the server (`server-verify`, execution `server-mvc3gqmd-9858n`) on 2026-10-17, read-only. This file is a documentation commit after R2; the phones were built from R2 itself. It supersedes the report written for R `2ccb0ec0`.

## Owner summary (natural recheck)

**Installed and passing on both phones:**
- comment editing in the normal composer, with a clean reset on close;
- "View N replies", collapsed;
- avatars (Reader authors, circular Share friends, the Verse book author);
- the opaque Share header and the round Search remove control;
- the new DM and Look Into swipe order with real back-history;
- image and video previews with multi-select, **50 MB uploads switched on**, and videos showing their first frame before Play;
- the Look Into toggle and work preview, and the DM placeholder fixed;
- Joined and Owned ordering;
- the complete Verse Library (63 Verses; Public, Invite-only and First generation shelves);
- Create's inner scrolling;
- Overview media;
- the Profile comment card;
- a working Report dialog;
- account 30 now sees My Library's works.

**Still open:**
1. **iPhone:** tapping into an empty comment box (Reader) or a Create field still shifts the whole app behind the sheet. Edit, Reply swipes and the sheet's keyboard edge are fine. The iPhone's own keyboard handling is moving the page even with outer scrolling disabled. The iMac owns the fix, tested on the phone first.
2. **iPhone:** selecting an exact 50 MB file has not been tried on the phone yet; the largest tried was 13.9 MB. Android passed it.

## Sources, reviews and production

| Item | Exact reference | Review / verification |
| --- | --- | --- |
| **R2** | `4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35` on `server/main-batch4-r`, root `d67faed6`. Parents: `23085ed8` (R plus the earlier report), S, C and I. | Assembly checks ([`assembly-r2/assemble.py`](server/assembly-r2/assemble.py)); combined-source #276 |
| S, server | `564c78ca`. Backend `d28820a9`, equal to R's runtime apart from one test fixture. | iMac PASS #270 (and #224, #222, #201, #182 earlier); server-complete #273 |
| C, client | `e18aadd4`, frontend `src` | iMac PASS #263; republished #274 |
| I, iOS | `742fe44d` (`SceneDelegate.swift` Main scroll lock) | server ios-review PASS #254; ios-complete #249 |
| Legal | 342 bindings, `activationAllowed=false`; only the 4 inherited readiness items | assembly and checkLegalRelease |
| **Production API** | Railway **`19ff295a-51cc-42d3-bd3e-dcb0db29c360`** at R2. Rollback: `cf3a490d` (R `2ccb0ec0`), then B `14d2f11b`; never `79b56524`. | deploy-verified #279 ([receipt](server/evidence/deploy-verified-r2-4bc50183.txt)); operator receipt `release-application-r2.md` |
| **Worker (50 MB)** | `adorable-analysis` deployment `2cce0a2c`. `RORA_SCAN_MAX_INLINE_BYTES=50000000`, `RORA_VIDEO_INLINE_MAX_BYTES=50000000`, 2/2 slots. Limit raised by the owner to 5 GB: headroom 2.54–2.73 GiB against a requirement of 2.46. | #279 (variables, deployment, limit and 30-day history read directly). P2 provider PASS and the P4 Envoy 120 s timeout are attributed to the operator receipt. |
| Earlier release (R) | Prelude, B, schema bundle and first-generation data, applied 2026-10-17 04:12–04:20Z | #235; R report history in [`release-proposal.md`](server/release-proposal.md) |
| Reader 303/228 (directive 16) | Works 3449–3452 and 2932–2934 changed from `private` to `followers` (members only) by the operator | receipt `3eddb28a`; server READ ONLY checks at 06:05, 06:21 and 06:58Z |

## Install receipts for R2, reconciled independently

| Check | Android #283 | iPhone #285 (completes #282) |
| --- | --- | --- |
| Bound to R2 | `sourceSha` R2; frontend tree `77332770` is R2's. Clean detached checkout; `check_go` build and install both GO. | Build receipt `R: 4bc50183`; build and install gates GO; clean detached checkout. Bundle IDs, signing and Capacitor config equal to the installed R. |
| Artifact | APK **`f73bda837b86864bab74016656e4059c4bd6f3d7276dea2cf5fff08d022ab486`** equals the relay artifact; the pulled copy is identical; signer `2883ac87` unchanged. | Archive **`a4cf3ca53d6df33130f686899096227b194c034382816f75bef77654f3a86d1b`** equals the relay artifact. |
| Build identity | 159/159 assets; running `index-D2i4N1GG.js` (`8d4d8b32…`) matches the APK. | 98/98 installed web resources match the signed artifact; entry `index-B6SM81l3.js`; same bundle and PID 71817 across the retry. |
| Preservation | Account 30 HTTP 200, session fingerprint equal. Journal byte-identical across the install (14 drafts, 0 actions); its starting hash `8b440fa2…` is exactly R's post-observation hash. Afterwards all 14 originals are unchanged, plus one explained cleared Reader reply flag. | Account 28 HTTP 200; all 24 draft hashes and 4 push hashes equal before and after; session-cookie hash equal; durable equals working; 0 actions or mutations. |
| Cleanup | Synthetic 50 MB file removed; phone returned to the launcher; nothing sent. | Temporary text and selections cleared; debugger detached; returned to Feed; nothing sent. |

All six receipt pins match raw Git bytes:
- Android report `56568283…`, receipt JSON `11559597…`, ledger `f6f02ce1…`;
- iPhone report `7eb1b752…`, verification `0d2a4218…`, native measurements `153b38f8…`.

## Outcomes by section

Owner acceptance is **not claimed for any section**. Evidence sources: **A** = Android R2 #283, **i** = iPhone R2 #285, **R** = earlier R installs (#239, #240), **P** = production verification.

| § | Installed and observed | Open or limited |
| --- | --- | --- |
| 1 Comment isolation and root | **A:** direct composer tap, Reply and lower-left swipes keep root 0; the sheet meets the keyboard; 34 inert; close restores focus. **i:** half and full Edit at 508 with no gap; Reply swipe root 0; scrim tap doesn't open Search; isolation restored. | **B4-R-IOS-01 OPEN (P1):** on iPhone, focusing the empty Reader composer pans the document 388 even with `isScrollEnabled=false` and inset behaviour `never` (native contentOffset 0 → 388, adjusted bottom inset 388). VoiceOver and IME unverified. |
| 2 Unified edit | **A/R, i:** "Editing your comment" / "Cancel edit"; Cancel restores; close resets. | No real edit submitted; update semantics rest on source and isolated tests. |
| 3 Replies and caret | **A, i:** "View 1 reply" collapsed with honest subset text. **03.6:** the iPhone caret is inside the field in all sampled R2 captures. | Error/"Try again" state not induced on a device. |
| 4 Reader access | **A:** account 30 sees all **four My Library works** in Joined Feed and the Reader archive; discussion loads; likes readable. **R/i:** Quiet Machines 219 and Reader 303 for account 28. **P:** 303 and 228 members-only (directive 16). | 228 not entered on a device (account 28 is the member; operator access check attributed). |
| 5 Avatars | **A, i, R:** Reader author, Share friends (42 px circles) and book author all decode. | Denied-byte cases are covered by isolated tests only. |
| 6 Share and Search | **A, R(i):** opaque Share header, no sliver; round X. | Four-row capacity limited by having two friends. |
| 7 Messages | **A, R(i):** swipe order and real history. **IOS-03 fixed:** A and i both show "start yapping" in the DM. | Exhaustive arbitration not tested. |
| 8 Attachments, 50 MB | **A:** an exact **50,000,000-byte** synthetic video selected; first frame painted before Play; played; removed without sending. **IOS-02 fixed:** A and i first frames before Play. **i:** 3 files in one picker operation, including 13.9 MB (above the old 12 MiB cap). **P:** gate open; worker 50 MB values set. | **Exact 50 MB iPhone selection UNVERIFIED** (finding 2). No real 50 MB send, by design. Provider acceptance is attributed (operator P2 PASS). |
| 9 Look Into | **A:** toggle opens, closes and stays closed. **R(i):** Caser work preview. | — |
| 10 Ordering | **A:** Joined order unchanged and correct. | Favourite-chronology fixture absent (unit tests). |
| 11 Library | **A:** all six unlisted IDs, the shelves, and Preview rather than Join for first generation. **P:** 63 / 14 / 49 / 13, and 139 catalog-only. | 139's tagline search can't be separated from its name (regression test covers it). |
| 12 Create | **A:** root 0, inner scroll, lower field revealed. **i:** first focus and field switching root 0; inner reveal works. | **B4-R-IOS-01 OPEN:** on iPhone a direct native tap into address or multiline pans 214–285 after Done. |
| 13 Overview | **A:** media decodes; black when absent. | No configured-GIF fixture. |
| 14 Profile comments | **R:** compact card and expand verified on account 28's publication. | Not repeated in R2; three-row cap not shown. |
| 15 Report | **A, R:** post and comment dialogs; Submit disabled without a reason. **P:** report index live. | No real report, by design. |
| P Performance | **A:** exact 50 MB preview and navigation without a lockup. | Not profiling. Worker memory margin at 2/2 is about 0.1–0.3 GiB: watch it. |
| R Release | Two releases verified (#235, #279). Installs bound to R2 with preservation. No prohibited action by agents. | Owner acceptance outstanding. |

## Release findings: one fix round (published as `release-findings` on R2)

| ID | Priority | Finding | Owner role |
| --- | --- | --- | --- |
| **B4-R-IOS-01** | **P1** | WKWebView's own keyboard/focus viewport handling moves the document on a direct native focus: Reader 388, Create 214–285. This happens although `isScrollEnabled=false` and `contentInsetAdjustmentBehavior=never` are already set (native contentOffset 0 → 388, adjusted bottom inset 0 → 388). No Capacitor Keyboard plugin is registered. | **imac:** a Main-scoped native correction that neutralizes WKWebView's internal keyboard inset and scroll-into-view adjustment, preserving DOM inner scrolling, selection, IME, detents and cleanup. It must be **tested on the device before ios-source** (directive 19). **android:** only if a shared change is proven needed. |
| **B4-08.5-iOS** | P2 (verification) | Exact 50,000,000-byte selection is unproven on iPhone (largest sampled 13,873,644 bytes). | **imac:** at the next install, select a known local synthetic exactly-N file (and N+1 for rejection) without sending, and record preview and memory responsiveness. |

## Disclosures

- **Production changes were made by owner-granted interactive operator sessions, never the relay:**
  - grant 1: R release;
  - grant 2: Reader 303/228 SQL;
  - grant 3: R2, which also covered the one real Google Video Intelligence request with a synthetic clip, the owner's worker memory raise to 5 GB, and the Envoy `/storage/v1/` timeout change from 30 s to 120 s on `rora-data-vps`.

  The server verified each read-only. The Envoy file was not independently readable, because the SSH host key isn't trusted for this account and was not bypassed.
- **Test session (R round):** the operator minted one 5-minute session for test account 78 at 04:20:10Z. It expired and was pruned.
- **Not run by the server:** the client production build; both assembly gates denied it. Both phones built successfully.
- **Carried limits:**
  - containment read errors fail open and are logged;
  - the middleware-order coverage mismatch;
  - the four inherited legal-readiness items (activation stays off);
  - images reaching the worker without the API decoder keep the pixel-only guard; the follow-up is a one-line worker axis guard.
