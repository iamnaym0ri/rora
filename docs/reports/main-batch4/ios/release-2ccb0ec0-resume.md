# R 2ccb0ec0 — iPhone installed observations and release findings

2026-10-17 UTC · `ios-release` · execution `imac-mvbwg3g8-xj7nm` · owner-resumed verification, 04:55–05:19Z.

**Exact R is installed, preservation is verified, and the phone is returned to Feed.** Physical checks found one remaining root-scroll failure and two smaller client presentation defects for the single follow-up round. This receipt satisfies iPhone delivery of this R; it does not certify batch completion or owner acceptance.

The owner's “done” cleared the external password-prompt prerequisite from [the installation checkpoint](release-2ccb0ec0.md). The prompt was absent and Rora was unlocked and idle before resuming. No rebuild or reinstall was necessary. That earlier report remains historical evidence; its observation blocker and pending cleanup are superseded here. The one-shot owner `iphone-observation` request was not used.

## Installed identity and preservation

Combined R: `2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49`, root `babbbd38db50195bbbb08e2e9c87c2fa7ac7d988`. Build/install gates, Xcode build, strict signing checks and successful in-place install are recorded in the checkpoint. Actual installed Capacitor resources match the signed artifact **98/98**, entry `index-BBQLtS0K.js`; this same entry is observed throughout the resumed checks. Native executable extraction was not performed.

- Receipt: `receipt://imac/2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49/Rora`.
- Signed app archive SHA-256: `999db352e9a62a3d359033f166a50d8d5aa58d008bcfb3e8db5bbd9535f3c878` (16,540,286 bytes).
- Device: USB iPhone 11, iOS 27.0 (24A437), 414×896 points; WDA 16.15.0 native XCTest input under an exclusive lock. DOM inspection only measured state after native actions.

Fresh resumed and final reads authenticate account **28**, HTTP 200. All **24 draft/reply value hashes**, including the legitimate one-character Aesthetic3443 ordinary draft, equal the immediate pre-install boundary. All four push/device binding hashes match. Actions and mutations remain zero; there are no unknown recovery-row types. IndexedDB durable recovery equals working storage. The whole journal hash changed during opening/cancellation/selection, but no row value changed. All 15 local-storage keys remain; only recovery-journal bytes differ. The one session-storage key is unchanged. The secure HttpOnly session-cookie value hash is unchanged; its expiry advanced normally. No cookie value was retained.

Our temporary five-character multiline Create text was cleared before leaving the form. Our two selected local attachments were removed, leaving the DM text empty and no file cards. No social send, comment update/create, like, share, report, account change, production write or protected replay occurred. Existing WDA services were left running. The one prior inspector-result slot was removed; the settled final check has no diagnostic globals, dialog, inert nodes or editable focus, document scroll0, viewport896, `/main/feed`. Inspector closed and exclusive device lock released.

## Findings for the single follow-up R

### B4-R-IOS-01 — P1: native focus still pans the outer document (01.10/01.11, 12.1/12.5)

**Reproduction:** account28 → Joined Feed → Reader Verse303/work3452 → open half comments → tap the empty ordinary composer with native touch. Before focus the document is at0; afterward `scrollY`, HTML `scrollTop` and `visualViewport.offsetTop` are **388**. The Main header and stage are at y−388 behind the isolated sheet. The sheet compensates to bottom508, so a correct-looking composer boundary does not establish root containment. Native footage and the [settled capture](release-2ccb0ec0-resume/captures/reader-initial-keyboard.png) accompany [measurements](release-2ccb0ec0-resume/measurements.json).

This depends on the focus entry path: direct Edit from the closed-keyboard half sheet and direct Edit in full mode both retain document0. Editing after an already-panned ordinary focus retains388. Do not collapse these into one passing Edit test.

**Create:** first automatic name focus retains document0; native address focus moves it to214, multiline description focus to284, and reopen to318.5/319 rounded. The Create header stays at y48 and the active input is revealed correctly because the shared viewport compensation works. Nevertheless, HTML/body/root move, violating the deep root-scroll requirement. Keyboard dismissal restores0.

R's `main.css` applies hidden overflow, fixed body and overscroll containment, but native focus still moves the WKWebView document. `ios/App/App/SceneDelegate.swift:87` configures WebView background only. The installed Capacitor `CAPBridgeViewController.swift:301` sets bounces false and leaves `scrollView.isScrollEnabled` to configuration; the R config has no scrolling override. This identifies the native boundary needing investigation, not proof that a particular property toggle is safe.

**Assignment:** iMac owns the bounded WKWebView correction/review with Android's viewport owner. Preserve DOM internal scrolling, half/full detents, editing, selection, keyboard dismissal and cleanup. No continuous scrollTop forcing or blanket touch prevention. Recheck both native direct-input focus and action-driven focus on the next combined install.

### B4-R-IOS-02 — P2: selected video has no initial frame before Play (08)

The native picker selected a MOV and JPEG in one operation. The JPEG displayed immediately; the MOV initially showed a black rectangle with the play affordance. Native Play successfully decoded and played its 0.5 seconds, then the dashboard image appeared. The file is valid (`video/quicktime`, 1,218,747 bytes, 1440×1920, readyState4, error null), so this is initial thumbnail painting rather than failed playback. The selected JPEG is 56,026 bytes, 873×956. Both previews are142×88 inside156×150 cards with original filenames.

**Assignment:** Android, `messages/components/AttachmentPicker.jsx:12` (`preload="metadata"`, no poster). Make a bounded actual initial video frame visible on iPhone while retaining local playback and resource cleanup. No autoplay of multiple clips or full-resolution thumbnail allocation. Original private captures and hashes retain the before/after; they are not published because the DM and photo library contain private content.

### B4-R-IOS-03 — P2: a work-discussion placeholder survives in a Main DM (07/08/09)

After viewing Caser195/work1943 in Look Into, return to Main DMs and open the existing conversation used for local picker checks. The DM header/messages are correct, but the composer still says **“Add to this work's discussion.”** It remains after attachment cancellation/removal. No send was attempted and no wrong-recipient send is alleged.

**Assignment:** Android, `MessagesSection.jsx:4154,4200`: `activeLookIntoNative` depends on the retained Look Into thread, and `composerPlaceholder` does not also check `activeMode`. Scope the work placeholder to Look Into while preserving each tab's retained thread/draft state. The old React-fiber inspection helper can read alternate props; the finding rests on the actual textarea placeholder, native screenshots and the exact source condition.

## Installed observations by scope

| Ledger scope | Native observation and limit |
| --- | --- |
| B4-01.6 | Reader303/work3452 direct Edit in half and full modes uses the bottom composer, “Editing your comment.” and Cancel edit. Both meet the keyboard boundary at508 without background exposure. Actual native captures published. Half/full mode is retained after accessory Done; Cancel edit restores ordinary empty composer. Canonical submit semantics carry source review; no real edit submitted. |
| B4-01.7 | Reader full Reply and Aesthetic3444 half Reply survive native downward swipes near the lower-left composer; document/offset stay0, sheet bottom508. Aesthetic was tested twice, including x8 near the edge. This does not erase IOS-01's separate focus pan. |
| B4-01.10/.11 | Physical evidence obtained; **not closed** because IOS-01 reproduces outer-document movement. |
| Background isolation / dismissal (01/02/03) | 33 inert background nodes; nine named Main controls absent from each of three native AX snapshots. A scrim tap at the underlying Search position dismisses the sheet without opening Search; close returns Feed ownership and inert0. Reopen is ordinary mode with reply groups collapsed, “View 1 reply” and honest subset text. AX snapshots are not VoiceOver navigation. |
| B4-03.6 | Native six-second recording starts before empty-composer focus. In sampled transition and settled frames, the initial caret is **inside** the field; the R12 above-field caret was not reproduced. 57 original frames retained, three representative originals published. This is sampled physical proof, not every compositor frame, IME or selected-range certification. |
| B4-12.1 | Header remains visually static, but document pans on native address/multiline focus: **IOS-01 open**. |
| B4-12.3/.5 | First focus, lower field, multiline typing, clear, close/reopen, later user scroll and Back cleanup exercised. Inner form scroll1509 reveals description at250–500; later user scroll reaches1632 with caret0 preserved. Header remains48. Phone description text16px. Navigation restores viewport/root0 with no focus/dialog. Range selection remains unverified. |
| B4-08.4/.10 | Native Photo Library imports image+video in one operation. Actual image, usable native-triggered local video and original filenames observed. Reopening then cancelling the picker preserves both cards and identical local URL hashes. Both are subsequently removed; empty original draft restored. **Initial video thumbnail defect remains IOS-02.** No uploads/sends. 50 MB gate intentionally closed; native large-file review stays in the owner-directed follow-up. |
| 04/05 Reader | Quiet Machines Verse219/work2920 opens its work discussion and decodes the736×736 author avatar in a44px circle. Reader303/work3452 remains accessible. No account30 access or denied-viewer test on this phone. |
| 05 remaining avatars | Share friends30/54/31 decode through current projections at42×42, circle50%, cover; two mounted offscreen images are decode evidence only. Missing descriptors72/74 use fallback. MY LIBLARY preview → book author avatar decodes736×736 at76px circular crop. |
| 06 Share/Search | Native Share scroll shows opaque header/grip/edge with no old content sliver. Search history reveal shows a small round visual remove control with centered X inside its larger touch target. No remove or share executed. |
| 07 Messages | From Verses, left DM→Look Into; right→DM; right→actual Verses. The previously closed Create overlay does not become history. No exhaustive edge-navigation/media-control arbitration claim. IOS-03 placeholder remains. |
| 09 Look Into | Verse219 row body opens, closes and stays closed after settling; nested work activates normally. Caser195/work1943 discussion shows actual736×736 authorized image in an80×96 compact preview plus decoded comment avatars and collapsed replies. Tapping the separate Open action first entered native Verse content; that route is not confused with the later correct discussion observation. |
| B4-R.4/.5/.6 | iMac exact-R build, fresh replacement boundary, in-place install, installed asset verification and affected observations complete. Android supplies its own receipt. |
| B4-R.7/.8 | Returned Feed, diagnostics removed, hold released, account/session/drafts/pending work preserved; no prohibited action. |

Profile expansion, Overview GIF animation, isolated reporting persistence, edit mutation semantics, full catalog/sorting and cross-account denial remain backed by the previously passed source/isolated reviews, not new physical certification here. Owner acceptance is outstanding.

## Evidence and retained failed attempts

[Verification](release-2ccb0ec0-resume/verification.json) checks all211 command-result hashes, preservation equality, cancellation, cleanup and AX label absence. [Measurements](release-2ccb0ec0-resume/measurements.json) distinguish native inputs from read-only DOM inspection. [Command receipts](release-2ccb0ec0-resume/actions.jsonl), [private capture hashes](release-2ccb0ec0-resume/private-capture-manifest.json), [session fingerprint](release-2ccb0ec0-resume/session-after.json) and [original published captures](release-2ccb0ec0-resume/captures/) support the findings. Full original private captures stay locally; no photo-library/DM/notification content is committed.

A first planned Reply swipe occurred after an earlier tap had dismissed the sheet; its resource was null and it is **not** counted. The later `reader-valid-reply-*` captures are the valid Reply evidence. A passive Discord banner interfered with a Create accessory-keyboard check; the banner was never opened, and its private capture is excluded. Direct native Done and subsequent form gestures provide the valid cleanup/scroll evidence. Opening the picker's sort/filter menu was dismissed without changing settings. Early UI transition captures were followed by settled captures. These attempts remain in the journal; a zero command exit does not mean the intended UI state was reached.

Server: include IOS-01/02/03 with B4-08.5 activation in **one release-findings round**. iMac handles native containment/large-file review; Android handles video initial frame and DM placeholder, plus the matching gate; operator alone provides Cloudflare reading and worker environment. No further owner gesture is required for these findings.
