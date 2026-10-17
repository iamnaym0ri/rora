# MAIN-B4 iPhone unit 7 — preview creator and Reader persona avatars

**Reproduced on installed R12; no runtime fix claimed.** My Library's preview → book/info creator avatar is broken. Quiet Machines Verse219/work2920's persona avatar is broken in both Look Into and Joined Feed comments. My Library Verse303/work3452 remains a working comparison on the same phone: its blob images decode at736×736. The failed surfaces all receive the same historical descriptor, but their identity authorities remain different.

Task `imac-continue-after-source`, execution `imac-mvatuoq9-37l4h`, input message#108 / `1aaa7af7-0a92-4e46-9963-91d0341e2595`. Exact input `c1f9a6739b7436079e99464bb8ba0a0a420e2b5d` was fetched; all four supplied artifact hashes match. Starting source `e8facf171824596d1afdacbaf8f5ede6fd89b545` was clean on `ios/main-batch4`. This unit authors only iMac evidence/reports and its index checkpoint. Frontend, native iOS and backend trees remain R12.

## Device and method

- iPhone11, iOS27.0(24A437), USB, UDID `00008030-000C4D5C346B402E`; existing WebDriverAgent16.15.0 runner. Device binding carries from the prior capability receipt. Fresh app-state4 and native captures show Rora foregrounded; no build, runner restart or install.
- Installed R12 `8de78a8b100e91055ed02401c9864bdb53af21c2`; asset entry `capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js`. Earlier full installed-artifact binding carries from receipt3a1c2cb6; this is not a fresh executable byte rehash.
- Native taps/swipes/captures ran through `iphone hold --owner imac-managed`. JavaScript only inspected canonical props, geometry, image decoding and preservation, or issued the two bounded safe GETs below using the existing session. No JavaScript navigation, focus, clicks or product-state edits.
- [Command receipts](unit-7-avatars/actions.jsonl), [sanitized evidence](unit-7-avatars/evidence.json), [verifier](unit-7-avatars/verify-evidence.py), [verification results](unit-7-avatars/verification.json). Sixteen unmodified PNGs remain private because surrounding UI includes owner content. Their hashes establish provenance; published verification does **not** independently reproduce the pixels or raw HTTP responses.

## Native observations and exact identity

| Surface | Native path and response binding | Observed result |
| --- | --- | --- |
| Preview creator | Feed → Verse Hub → Owned → My Library overflow → **Preview verse** → book. Route `/main/my-liblary/preview`; credentialed GET `/verses/preview/my-liblary` returned200, Verse303, creator Main user28, authenticated owner/member. No Enter/Join action. | Book sheet shows a broken76×76pt image. DOM `complete=true`, natural0×0, `decode()` rejected. API author picture equals the mounted historical source. |
| Look Into Reader persona | Messages → Look Into → Quiet Machines group → “The Scheduler Is Lying to You.” Target `v:219`, recipe`reader`, work2920, surface`work_discussion`, `canMarkRead=false`. GET `/verses/219/reader/works/2920/discussion?limit=20` returned200, comment151, subaccount315, no replies/next cursor. | One44×44pt author image is visibly broken; natural0×0 and decode rejection. `selfSubaccountId=315`: this is account28's persona in a Reader Verse beyond My Library, **not another person's persona**. |
| Joined Feed Reader persona | Native Feed scrolling reached the same work2920, then its comment button. Resource `219:reader:2920`, canonical native discussion endpoint; packet slug`quiet-machines-6n89b`. Feed inventory separately contains four works for219 and three for228. | The same comment is readable, with broken40×40pt avatar. `ProtectedImage` is mounted, but `data-media-state=ready` despite natural0×0 and decode rejection. No reply/edit/delete/send control activated. |
| Working comparison | Return Feed, open My Library work3452 comments; resource `303:reader:3452`. | Native screenshot shows the expected avatar. Six mounted image nodes use one blob source and decode736×736; two are inside collapsed replies and other rows extend offscreen. This is **not six visible rows** or proof of all authors. |

The failed descriptor is on historical host `tsghhaohnxlbdsrawsbc.supabase.co`. Its SHA256 is `d6ad7ae69b030e60c6aff23ea5f586850b26e53e16e8a7f5110acdaf6545408e`. That matches **both** the Main creator28 descriptor in server source99b30458 and the native persona315 descriptor in server source2fb0be78. Matching image bytes/descriptors do not make those identities interchangeable: the creator link is the existing Main profile navigation; Reader discussion author315 comes from the exact Verse persona projection.

Prior server evidence identifies original object `0f525528-38e1-43f4-964e-196c8173af16`, with permitted gateway200,60474-byte JPEG, decode736×736. Those checks are **attributed server evidence**, not repeated phone byte checks here. This turn neither mints a signed URL nor rewrites the hostname. The current broken response does not establish that the object is absent. Corrected response delivery and actual installed rendering remain release checks.

## Source diagnosis and integration request

All runtime source hashes below are bound to R12 in evidence.

| Path | Baseline behavior | Shared-owner follow-up |
| --- | --- | --- |
| `verseArch/verseModel.js:4102`, `verseService.js:544` | Preview author is the Main creator; raw `profile_picture` becomes `avatarUrl`. | Consume reviewed server C-5.3/99b30458 permitted creator projection, keeping viewer privacy/blocks and preview admission. No Verse-persona substitution for this existing creator card. |
| `pages/VersePreviewPage.jsx:469` | Plain lazy `<img>` for a nonempty author URL; initial fallback only when URL is absent. | Protected delivery plus actual decode/error fallback, preserving Main creator navigation. |
| `verseArch/recipes/readerRuntimeService.js:140` | Validated string avatar returned without the R12 canonical media resolver. | Reviewed C-5.1/2fb0be78 projects recognized original media identity. Keep exact-Verse persona and lifecycle/access checks. |
| `blocks/features/reader/ReaderView.jsx:75`, `main/feed/MainCommentsSheet.jsx` | Shared Feed uses the native Reader row and `ProtectedImage`; correct native endpoint already selected. | Retain this adapter. Fix descriptor delivery and error handling rather than changing native resource identity. |
| `main/messages/lib/lookIntoCommunication.js:55,138`, `components/LookIntoNativeConversation.jsx:253` | Maps native author avatar to `senderPfp`; then renders plain `<img>`. | Include Look Into in protected native-avatar delivery and fallback checks. A server projection alone does not certify this plain-image native path. |
| `platform/useProtectedMedia.js:23–55`, `components/media/ProtectedImage.jsx:35` | Non-gated source immediately reports ready; raw image decode failure does not update hook failure state. | Handle actual image error/decode as well as fetch errors, with the correct avatar fallback and account-bound cleanup. Reuse existing media rules, no fixture patches. |

These observations support the already reviewed backend corrections; they do not establish those candidates are deployed. No WKWebView-native adaptation is indicated by the failures in this unit.

## Preservation, cleanup and retained imperfections

Fresh boundaries10:43:06–10:51:05 UTC: account28 `/me`200; **all24 draft/reply values unchanged**, entire recovery journal and push/installation/binding hashes unchanged; durable IndexedDB matches working storage at both boundaries; actions0/mutations0/unknown types0. Existing nonempty draft preserved. No text entered, account switch, session change, installation, or social submit. Native navigation never entered a Verse/work detail this unit. Local pending-work counts are not a complete network or database-write audit.

Returned to loaded Main Feed. Final visual height896, offset0/root scroll0, no editable focus/dialog/inert residue or settled inspector result keys. [Exclusive lock released](unit-7-avatars/lock-release.json).

The action log retains normal exploratory limits:

- Initial Owned capture caught loading; later DOM and captures show the loaded cards.
- A requested inspection used a nonexistent `unit-1-native/geometry.js`. The driver stopped before launching Web Inspector and released its first lock. The next exclusive hold succeeded; `ui-snapshot.js` supplied the intended inspection. This failed local preparation is outside the68 completed command receipts, not a successful probe.
- One center Feed swipe did not move the list. A “Can't reach Rora” notice was visible; its originating read was not instrumented. A margin swipe reached work2920. No mutation control was intentionally activated or replayed. Canonical discussion reads then succeeded.
- The comments probe's `.rd-comment` row selector matched no elements; `rows=0` is not used as a comment count. Image nodes, canonical props, and actual screenshots carry the findings.

## Verification and ledger contribution

- Existing `readerCanonicalRuntimeContract.mjs`: **16/16 PASS**, [output](unit-7-avatars/reader-contract.txt). This is isolated authority/identity/source-contract verification, not a live mutation test.
- Local verifier: **PASS**,68 complete command receipts,24 inspections,16 private PNG hashes,24 preserved draft values,4 input pins, unchanged runtime trees.
- Published verifier: **PASS** for sanitized summary/source/provenance consistency. Uses exact Git blobs, so another role's current backend branch may differ. Private pixel and raw-response reproduction remains outside its claim.

| Ledger IDs | This unit supplies | Still open |
| --- | --- | --- |
| B4-05.1 | Native missing-avatar reproduction outside My Library, Verse219/persona315, in Feed and Look Into. | Corrected installed response/rendering; authors belonging to other people. |
| B4-05.3 | Native preview → book creator28 failure, exact Verse303/slug and response. | Protected creator delivery, null/error fallback, installed correction. |
| B4-05.4 | Main creator28 versus Verse persona315 traced separately; duplicate Verse219/228 not conflated. | Remaining identities/access matrix and final candidate review. |
| B4-05.6 | Three actual decode failures and successful My Library blob comparison. | Corrected gateway decode on phone; denied/unavailable fixtures; protected friend31; comprehensive avatar coverage. |

Android owns the live ledger; consume this report without closing those checks. Server should independently review this exact evidence publication. Earlier review notices#75/#88/#98/#110 remain for their assigned correction tasks; this publication does not resolve them or assert their PASS. Initial caret/IME/accessibility, corrected builds, candidate reviews and final combined-R delivery remain open. **No `ios-complete` declaration.**
