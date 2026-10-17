# MAIN-B4 final report: combined R `2ccb0ec0`

**Status:** R is deployed and installed on both phones, and both installs are independently reconciled. **Batch 4 is not complete.** The owner's 04:05Z decision keeps 50 MB activation inside B4. One release-findings round is now open. It also carries three iPhone install findings and one server test fixture. Nothing in this report claims owner acceptance.

Written by the server (`server-verify`, execution `server-mvbyavpo-uifvp`) on 2026-10-17. All checks were read-only. This file is a documentation commit after R; the phones were built from R itself.

## Owner summary (natural recheck)

**Implemented, reviewed and now on both phones:**
- comment editing in the normal composer ("Editing your comment" / "Cancel edit"), with a clean reset on close;
- "View N replies", with replies collapsed;
- the remaining avatars (Reader authors, Share friends as circles, Verse book author);
- an opaque Share header and a round Search remove control;
- the new DM and Look Into swipe order, with real back-history;
- image and video previews, with multi-select;
- the Look Into toggle and work preview;
- Joined and Owned ordering;
- the complete Verse Library, with Public, Invite-only and First generation shelves;
- Create's inner scrolling;
- Overview banner and hero media;
- the Profile comment card with its expand view;
- a working Report dialog.

The backend release is live: schema, data and the first-generation invite-only change.

**Still open, in one fix round:**
1. 50 MB uploads are built but switched off. They need capacity proof, your Cloudflare reading and the worker settings.
2. **iPhone:** tapping into an empty comment box, or a Create field, still shifts the whole app behind the sheet. The sheet itself now meets the keyboard and blocks the background, but the root-scroll part is not fixed.
3. **iPhone:** a selected video shows black until you press Play.
4. **iPhone:** after visiting a work discussion, a Main DM can keep the "Add to this work's discussion" placeholder.
5. A server test fixture (test-only).

**Your decision, not a defect:** account 30 joined My Library (303) but sees zero works, because all four works (3449–3452) are your private works. Membership alone does not open private works. Make them visible if you want members to read them.

## Sources, reviews and deployment

| Item | Exact reference | Independent review / verification |
| --- | --- | --- |
| R | `2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49` on `server/main-batch4-r`. Root `babbbd38db50195bbbb08e2e9c87c2fa7ac7d988`. Parents S, C and I. | Assembly checks (`server/assembly/assemble.py`); combined-source #230 |
| S, backend | `fef172f4`, backend tree `5f091d88700b779d3de1f59ff5b3c1933723692c` | iMac PASS #182, #201, #222, #224; server-complete #227 |
| C, shared client | `d529d1e9`, frontend tree `ef514eecbdea969de83bf3615abca0577cf84006` | iMac full PASS #216 (fe5ec06f), delta PASS #218 |
| I, iOS | `d98701fe` (evidence only, no native runtime change) | ios-complete #169; server ios-review PASS #173 |
| B, compatibility | `69ff67d5` on `server/main-batch4-b`. Root `1c65dbba`. | iMac PASS #222 (patch); rollback target |
| Legal | 342 bindings verified on R; `activationAllowed=false`; only the 4 inherited readiness items | assembly and checkLegalRelease |
| Production | Railway API `cf3a490d-cb83-4ae2-95a8-761a803ce75d` SUCCESS at R. Previous: B `14d2f11b-728b-415e-85f6-82f38ec1d06f`. Earlier: `4d2327da`. | deploy-verified #235 ([receipt](server/evidence/deploy-verified-r-2ccb0ec0.txt)). The operator applied the release ([application receipt](server/evidence/release-application-2ccb0ec0.md)). |

## Install receipts, reconciled independently

| Check | Android (#239) | iPhone (#240, completing #238) |
| --- | --- | --- |
| Bound to R | `sourceSha` = R. Frontend tree `ef514eec` = R's. Built from a clean detached R checkout, after `check_go` android-build and android-install. | R and root `babbbd38` recorded in source verification. Built from a detached checkout at exactly R, after `check_go` ios-build and ios-install. |
| Artifact | `app-debug.apk` sha256 **`0ffefa8175b5db7ba5793a412e89034df51958ccbc116a10010ede643bdef0f8`** = relay artifact. The pulled installed APK is identical. Signer `2883ac87…` is unchanged from the prior install. | Signed `Rora-2ccb0ec0.app.zip` sha256 **`999db352e9a62a3d359033f166a50d8d5aa58d008bcfb3e8db5bbd9535f3c878`** = relay artifact. Development signing is unchanged from R12. |
| Build identity | 159/159 packaged assets match the synced build. The running entry `index-CFhIDzU8.js` (`45b3673c…`) matches the APK. | 98/98 installed web resources match the signed artifact; entry `index-BBQLtS0K.js`. The native executable was not extracted. |
| Preservation | Account 30 and its session fingerprint are unchanged. The journal is byte-identical across the install (13 drafts, 0 actions). After observations there are 14 rows: 12 originals unchanged, one reply target cleared by an explicit close (as required by B4-02.9), and one new empty `main:66` row. Recent searches unchanged. | Account 28 HTTP 200. The session-cookie hash is equal. All 24 draft/reply value hashes and the 4 push-binding hashes are equal; durable storage equals working storage; 0 actions or mutations. All 15 local keys kept. Temporary Create text and attachments were removed. |
| Cleanup and prohibitions | Returned to the launcher; forwards removed. No uninstall, data clear, logout, account switch or send. | Returned to Feed; diagnostics removed; lock released. No social, report or production write. |

All pins verified against raw Git bytes:
- Android install report `ad1aca40…`, install JSON `eb81d681…`, ledger `71c845cd…`;
- iPhone resume report `3c1ac861…`, verification `a9f17276…`, delivery receipt `84541a73…`.

The two platforms' JS entry names differ. Each platform builds R with its own machine environment and release profile, and each verified its own installed assets against its own build. Cross-platform bundle byte identity is not claimed.

## Outcomes by section

Owner acceptance is **not claimed for any section**.

| § | Implemented and reviewed | Installed and observed | Unverified, blocked or follow-up |
| --- | --- | --- | --- |
| 1 iPhone comment isolation and root scroll | C shared containment, inert background and sheet sizing. iMac PASS #216. | **Android:** edit/reply sheet meets the keyboard; root 0; 38 inert; close restores focus. **iPhone:** direct Edit in half and full meets the keyboard at 508 with no gap (01.6); Reply swipes keep root 0 (01.7); 33 inert; a scrim tap doesn't hit Search; close restores Feed. | **B4-R-IOS-01, P1:** a native tap into the empty Reader 303 composer pans the document to 388 (01.10/01.11 not closed). VoiceOver navigation and IME/selection are unverified. |
| 2 Unified edit composer | C, with the C-2.1 canonical edit endpoint. Reviewed. | **Both:** "Editing your comment" / "Cancel edit"; Cancel restores the comment; close and reopen returns to ordinary mode. Android also covered the Profile entry. | No real edit was submitted. Update-not-create semantics, persistence of the edited tag, and pending/failure behaviour rest on source and isolated tests. |
| 3 Comment presentation | C, plus C-3.1 and C-3.2 continuation. Reviewed. | **iPhone:** "View 1 reply", collapsed, honest subset text. **Android:** honest unknown-completeness text with a separate Refresh. **03.6:** the iPhone caret is inside the field in a sampled 57-frame recording; the R12 defect was not reproduced. | The centred error state with "Try again" was not induced on a device (source only). The caret proof is sampled, not exhaustive. |
| 4 Reader identity and access | Server C-4.1 to C-4.3: exact IDs, no name matching, Joined admission and continuation, truthful denials. Reviewed #182 and later. | **iPhone:** Quiet Machines 219 / work 2920 opens; 303 / 3452 is accessible to account 28. **Android:** account 30 enters 303 and sees zero works instead of a false "work not found". | Verse 228 (three works) holds account 50's private works, so the denial is correct and was not entered. **Owner-pending:** 303's works 3449–3452 are private (see the summary). |
| 5 Avatars | Server C-5.1 to C-5.3 per identity model. Client decode fallback. Reviewed. | **Both:** Reader author, Share friends (42×42 circle, cover) and preview book author all decode. iPhone: missing descriptors 72/74 use the fallback. | Denied and unavailable bytes are covered by isolated fixtures only. |
| 6 Share and Search | C. Reviewed. | **Both:** opaque header with no sliver; round, centred X with a larger touch target. | Four-row capacity is limited by having only two real friends. |
| 7 Messages swipes and history | C. Reviewed. | **Both:** left goes DM to Look Into, right goes back, right again goes to the previous real page. Overlays don't enter history (Android: Verse preview; iPhone: Create). | **B4-R-IOS-03, P2:** a Main DM keeps the work-discussion placeholder. Media-row and edge arbitration not exhaustively tested. |
| 8 Attachments | Server C-8.1 to C-8.2d: 50,000,000 bytes per file, staged routes, live Hub schema. Client previews, multiselect and the gated large transport. Reviewed. | **Both:** one picker operation selects an image and a video; local previews and playback work; cancel keeps the selection; removal works. | **50 MB activation:** the gate is closed in R. **B4-R-IOS-02, P2:** the MOV preview is black until Play. Document cards were not re-tested physically. |
| 9 Look Into | C, plus server C-9.1. Reviewed. | **Both:** the row toggles open and closed and stays closed. **iPhone:** Caser 195 / work 1943 shows its actual image in an 80×96 preview above the discussion. | Android has no work-discussion fixture. |
| 10 Ordering | Server C-10.1, with the favourite-timestamp RPC live. Client full-collection order. Reviewed. | **Android:** Joined shows the default first, then the rest alphabetically; Owned is 0. | Favourite chronology and tie-breaks rest on unit tests; there is no populated device fixture. |
| 11 Verse Library | Server C-11.1 plus the owner decision. Live: **63 entries, First generation 13, Public 14, Invite-only 49, all six formerly unlisted**; 139 serves catalog fields only. Reviewed #224. | **Android:** all shelves, the six IDs, separate Quiet Machines 219 and 228, and First generation with Preview and no Join. | Search exclusion of 139's tagline can't be separated in production (its tagline is inside its name). A regression test covers it. |
| 12 Create | C. Reviewed. | **Android:** root 0; only the inner form scrolls; lower textarea revealed; 16px text. **iPhone:** header static; inputs revealed; inner scroll and cleanup work. | **B4-R-IOS-01:** on iPhone, native focus pans the document 214 to 319 (12.1/12.5 not closed). Range selection unverified. |
| 13 Overview banner | Server C-13.1: banner GIF, then hero, then black, never another Verse's template. Reviewed. | **Android:** MY LIBLARY and Rora verse media decode. Aesthetics and Artwork have no configured banner or hero, so they render black, as C-13.1 specifies. | No configured GIF in the device fixtures, so animation and reduced motion are not physically shown. |
| 14 Profile comments | C, using the shared sheet and store. Reviewed. | **Android** (account 28 publication): 2 compact rows, centred native title, expand opens the full shared sheet, close restores scroll 523/773 and focus. | The three-row cap is not shown (only two comments). Not re-certified on iPhone. |
| 15 Report Post | Server C-15.1 identity and persistence; the unique index is live in production. Client recipe entry and truthful receipt. Reviewed. | **Android:** comment and post Report dialogs open with options; Submit is disabled without a reason; dismissed without submitting. | Persistence, duplicates and admin arrival are covered by isolated tests only. No real report was made, by design. |
| P Performance | Bounded checks. | **Android:** no lockup; 1,839 DOM elements; requests about 0.5–0.9 s; the cold Feed load is slower. | Not a profiling result. No specific regression was isolated. |
| R Release | One proposal; B and R applied in order; deploy-verified. | Both installs bound to R, with preservation. No prohibited action. | 50 MB activation round; final owner acceptance. |

## Release findings: one fix round (published as `release-findings` on R)

| ID | Priority | Finding | Owner role |
| --- | --- | --- | --- |
| **B4-08.5-ACT** | required by owner decision | Turn on 50 MB inside B4. | **server:** capacity proof for the scan provider, memory and timeouts, plus the exact worker values (`RORA_SCAN_MAX_INLINE_BYTES=50000000`, `RORA_VIDEO_INLINE_MAX_BYTES=50000000`) and the Cloudflare requirement of a 51,048,576-byte request body. **owner:** supplies the Cloudflare reading and sets the worker environment. **android:** opens `MESSAGE_ATTACHMENT_RELEASE` with matching limits and receipt binding. **imac:** native picker and large-file review. |
| **B4-R-IOS-01** | P1 | Native focus pans the outer WKWebView document: Reader composer 388, Create 214–319. | **imac:** bounded WKWebView/native correction. **android:** shared viewport side if needed. |
| **B4-R-IOS-02** | P2 | The selected video preview stays black until Play. | **android** (`AttachmentPicker.jsx`): bounded initial frame; no autoplay, no full-resolution thumbnails. |
| **B4-R-IOS-03** | P2 | The Look Into work placeholder persists in a Main DM. | **android** (`MessagesSection.jsx`): scope the placeholder by `activeMode`. |
| **B4-S-T1** | test-only | The persona fixture in `mainBatch4JoinedFeed.test.mjs` omits `purged_at`, so 7 of 18 tests fail. Runtime is correct, and the suite passes 18/18 once the field is added. | **server** |

Bookkeeping, not a defect: some server-led rows in the live ledger are stale (for example 11.5, 15.4, R.2 and R.3 still show "open"). Android can update them from this report.

## Disclosures

- **Production application** was done by the owner-granted interactive operator session on rora-Server, not by the relay. The server verified it independently: Railway history, `/health`, a read-only database check and a probe with R's own code.
- **Test session:** to probe `/verses/discover`, that operator session minted **one session row for test account 78 (`testing`) with a 5-minute TTL at 04:20:10Z**, and did not delete it. A read-only check in this turn found no session row in that expiry window and no expired rows at all, so it has expired and been pruned. No other session, membership or content was created.
- The server's assembly could not run the client production build because the relay gate denied it. Both platforms built R successfully at install.
- Carried limits:
  - containment read errors fail open and are logged;
  - the strict middleware-order coverage mismatch;
  - the four inherited legal-readiness items (activation stays off);
  - Cloudflare read-token access.
