# MAIN-B5 unit 3: native links and published client on iPhone

Native links are documented in [the event/association contract](native-universal-links.md). This report records the development install and physical checks triggered by Android's share publication #348. It is **not** final combined-R delivery or a complete client review.

## Installed source and preservation

- Exact native input: `ac2836c3eeed7a5e6d98f613fbce1193e0e28f12`, including Profile scroll fix `7484193f`.
- Exact fetched client input: `a56aa2b731940e661e4c4cf476b1eb234f1bbb5d`.
- Own isolated development merge: `a027d491dc6aeca749eb250842b5ecbf8d563144`. Only the reports index needed merge resolution; both role sections were retained. No shared source was authored. Native tree `6c7be40ee44919b8ca6ec4d12883579ff8276e11` is unchanged from the previous dev build.
- Debug archive SHA-256: **`d3d4214ffa0a479325d68f6ce8c329bc5ccaf7d5a404416887ef546c976654f3`**. Local archive: `/Users/josh/Projects/rora-main-b4/.b5-builds/unit3-evidence/Rora-B5-dev-a027d491.app.zip`.
- Installed in place at approximately 01:45Z on 18 October; new container **`47C36653-20CF-4CB4-AAA7-49024975B618`** replaces expected dev container `269D7713…`. Bundle `com.rorasocial.app`, version 1.0.0(1). Existing development certificate matches R3; no signing/profile/account change.
- Corrected the **development build invocation** to `VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com`, retaining `RORA_LINK_HOST=app.rorasocial.com` and the existing bundled cookie origin. This matches the checked-in iOS build helper and fixes LINK-03 for this artifact. No production environment was changed.

`check_go` allowed the app build, isolated component fixture build, and installation. Fresh native capture showed idle Main Feed without a modal/keyboard before install; CoreDevice was unlocked, WDA ready and the exclusive lock free. Standing phone terms applied.

Before build, immediately before install, after install and finally at **01:59:23Z**: account **28**, **32 drafts + three failed actions**, all **35 rows byte-equivalent by their stored hashes**, unchanged working/durable journal `d250a52e…`, unchanged push state. Session cookie value hash was preserved. No failed action was retried or dismissed. No real message, post, comment, share, like, join, report, upload or notification was created.

[Receipt](unit-3-device/receipt.json), [before install](unit-3-device/preinstall.json), [after install](unit-3-device/after-install.json), [final](unit-3-device/final.json), [install result](unit-3-device/install.json). All **159 installed web assets** matched the built manifest; entry is `index-DB2LGxg2.js`. The asset read finished successfully although its initial Inspector command timed out; its retained result was read separately and is [recorded](unit-3-device/installed-assets.json). No install was repeated.

Xcode build, codesign and domain checks passed. The isolated development checkout stayed clean. Both existing native boundary/integration files now run **22/22** with the development checkout's installed dependencies; the earlier source-checkout dependency failure is preserved in the link audit. No new native implementation required another legal source binding.

## B5-04: actual feed image passes; video has a native presentation conflict

Device: iPhone 11, iOS 27.0, portrait, physical XCTest input through WebDriverAgent. Geometry sampling is separately labelled Web Inspector observation.

On the actual Aesthetic Joined-feed image, two fingers spread from 76 to 280 points while the center moved upward 40 points. The **published `useFeedMediaZoom`** lifted and dimmed the image and returned it to the same position. Width went **376 → 1385.263 → 376 points (3.684×)**. All sampled page scales were **1**, native outer `scrollY` **0**, and feed scroll **641** throughout. No route change or tap-through was observed. The return animation is visible in the [native image frames contact sheet](unit-3-device/image-contact.png). No top-left page-zoom regression appeared in this portrait image case.

No video existed in the inspected Joined-feed DOM. A local synthetic H.264 clip from the repository's encoder fixture was therefore mounted under an existing **actual Joined-post wrapper**, in `.main-recipe-media`, while the installed product's own zoom hook handled the real pinch. This is physical evidence for the actual product handler with isolated media, not a real feed-video rendering or all-Verse-family certification. It does not upload or alter a post.

**B5-IOS-ZOOM-01 — correction required in shared media handling.** With native video controls enabled, DOM measurements showed the expected 3.684× zoom/return and continuing playback, but the native frame recording exposed **iOS entering full-screen video** during the gesture. Subsequent readback confirmed `webkitPresentationMode: "fullscreen"`, `webkitDisplayingFullscreen: true`. The next pinch affected that native presentation instead of the DOM media. This is a failure even though page-scale and DOM-width assertions looked correct. See [video frame contact sheet](unit-3-device/video-contact.png), [native screenshot](unit-3-device/video-fullscreen.png) and [presentation state](unit-3-device/video-fullscreen-state.json).

Controlled experiment, **not a source fix**: restore the synthetic video to inline presentation, set `controls=false` before the gesture, and repeat through the same installed zoom hook. It remained **inline**, still playing, with width **376 → 1385.263 → 376**, page scale 1, outer 0 and feed 641. Pausing that same inline clip and repeating also retained its exact timestamp **2.4447640423563506 s** throughout. [Numerical results](unit-3-device/gesture-summary.json).

Android should prevent the native-controls pinch recognizer from competing with the feed zoom, preserving/restoring controls and play/pause state as needed, then publish a candidate for physical retest. Disabling controls in advance is proven here; toggling them at touch-start is a hypothesis until retested. Do not claim that this experiment fixes the shipped hook. Native B4 KVO and the Profile extension are unchanged; neither moved the page during these gestures.

## B5-11.3: five-preview component reorder passes; admission still three

The exact published `AttachmentPicker`, `useAttachmentDrag` and `reorderAttachments` were bundled into an isolated temporary React root in the installed WebView. Four synthetic images and one local video were passed as props. No composer, account/recovery store, upload manager or send path was mounted. The existing app stylesheet rendered the previews; filenames were absent. The fixture wrapper was constrained to the phone's 382-point padded content width before the successful checks. The published component source was not modified.

Native **XCTest `pressForDuration:thenDragToCoordinate:`**, holding 0.4 seconds, produced:

1. Initial: `image1, image2, video, image3, image4`.
2. Image1 dragged onto image2: `image2, image1, video, image3, image4`.
3. Video dragged into the second position: `image2, video, image1, image3, image4`.
4. Native horizontal scroll exposed the fifth item. Dragging it onto the fourth produced `image2, video, image1, image4, image3`.

All five identities survived. The fifth item's final location and the video preview are captured [after reorder](unit-3-device/drag-five-after.png). [Native input helper](unit-3-device/native-press-drag.py) and the before/after JSON files record the exact coordinates and trusted touch events.

Two initial W3C action sequences requested 330/900 ms pauses but WebKit delivered touch-move events just 6/12 ms after touch-start; no drag activated. The dedicated XCTest command established a **396 ms stationary hold** and the component worked. Those early attempts are retained as input-method limitations, not a client failure.

The actual selection contracts at this client still say **three attachments** (`mainAttachmentActions.js`, `attachmentTypes.js`). This component check does **not** establish the owner's new five-file admission requirement, grouped send, pending upload, or all native Look Into paths. Android/server must finish those changes; 50 MB per file stays unchanged. No real attachments entered an owner draft.

## B5-13.1: actual Create Verse swipe-back passes

Native taps selected Library, then Create in the real Verse Hub, which mounts `VerseGenerateFlow`. The first field auto-focused, stayed empty, keyboard-visible viewport height was 508, and native outer offset stayed 0.

- Native header swipe **(125,80) → (355,80), 500 ms** dismissed Create and returned to the **same Library tab**. No text entered, no assembly invoked. [Before](unit-3-device/creator-before.png), [after](unit-3-device/creator-after.png), [state](unit-3-device/creator-after.json).
- Reopened Create and repeated B4's former failing edge gesture **(6,430) → (353,432), 500 ms**. It also returned to Library. The attempted keyboard-dismiss helper found no accessory bar; it did not press any keyboard key. Therefore no separate keyboard-closed claim is made for this second run. [Edge result](unit-3-device/creator-edge-after.json).

## Cleanup, scope and remaining evidence

All fixture roots, blob URLs, interval probes and task globals were removed. No media remained in the zoom layer or fullscreen. Phone returned to **Main Feed**, focus BODY, no dialog. The runner remains available; no shared service was restarted. [Cleanup](unit-3-device/final-cleanup.json).

Native frame recordings contain 220 frames across image, video, initial drag and Create checks. Raw recordings and sampling traces remain in `.b5-builds/unit3-evidence`; committed manifests bind their hashes. This sampling is approximately 9–10 fps, **not** a 60 fps performance certification. The video conflict is established by native frames plus presentation mode, not inferred from DOM alone.

| Requirement | Result at this source | Limits |
| --- | --- | --- |
| B5-04.1 | Page scale 1 and outer 0 during observed image/video handler checks | Portrait scopes above; not every Rora surface |
| B5-04.2 | Actual Joined Aesthetic image physically observed lifting/dimming/returning with fixed feed scroll | Other Verse media renderers pending |
| B5-04.3 | **Correction required: native video fullscreen conflict** | Controls-disabled experiment passes; shipped source unchanged |
| B5-04.4 | B4 hold cooperates with actual image zoom | Full cross-family/video behavior pending |
| B5-11.3 | Published component physically reorders five synthetic previews, including video/fifth item | Actual picker admits three at this commit; full composer/native lanes pending |
| B5-13.1 | Real Create header and edge swipes return to prior Library | No text/assembly; other entry origins not exercised |
| B5-15.7 | Prior physical Profile evidence retained; native scope unchanged | No new Profile keyboard observation here |
| B5-17.1 / P.1 | Video conflict found; image/drag/Create observed | Full motion/performance certification pending |
| B5-09.16 / 09.17 / 10.1 | Contract and local/native-source checks complete; corrected origin in dev artifact | Owner W1, final shared router and real cold/warm frames pending |
| B5-R.1 | Evidence bound to exact inputs | Not a complete client review; server reviews native sources |
| B5-R.4 / R.5 | In-place development install, complete fresh preservation, no real actions | Same final combined R on both phones still outstanding |
| B5-R.6 | No new native/shared/Verse entry-point edits; source parents are B5 only | Continue coexistence checks at release |

**Not ios-complete.** Next: Android corrects ZOOM-01 and the remaining link cases/attachment admission; iMac checks the significant candidate, then final combined-R delivery follows the deployment gate.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none.
