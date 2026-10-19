# MAIN-B5 — client review rebound to 1a594295

2026-10-18. Task `imac-review-client`, execution `imac-mve3prgd-yn1k9`.

**CHANGES REQUIRED on exact client `1a59429521054851a3043757ffb03b820c2cae72`.** Native input remains `ec19d603937fae926b34d98ffd03e721540610bd`; server binding is `9eea9318f00346b9be91948c2ade088aab3550ae`. This rebind carries relay #379's verdict, findings, passes and limits unchanged. No native prerequisite or new finding.

## Equivalence verification

Fetched all three exact client/native inputs from origin. The diff from `b6cead55ae90db6b59eefaf05d1de4214f18f26b` has ten changed paths, all under `docs/`. Full frontend tree `0939a3f23e2ec53d170ea7b3cf518a988d99bae5` is identical, as are frontend source, inherited iOS, shared and backend trees. The separate native assembly input is unchanged. All three supplied artifact SHA256 values match. Remote branch tips matched candidate `1a594295` and the clean iMac evidence HEAD `3ed38f0c` at inspection.

The old and new published Android build receipts both record APK SHA256 `48d88bfeb482baa7397f4dcfe9be7c18cc5952704082c36f047c72ddf4390a2d`, 159 matching assets and the same signer. This turn compares the published receipts; it does not independently hash an APK binary. [Machine-readable equivalence](equivalence.json).

## Findings carried unchanged

| Finding | Owner / IDs | Disposition |
| --- | --- | --- |
| C1 / ZOOM-01, P1 | Shared client (android); B5-04.3, B5-04.4, B5-17.1, B5-P.1 | Open. `useFeedMediaZoom.js:45–55` removes controls at first contact, including ordinary native-control taps. A paused native pinch lost release events and stranded the enlarged/dimmed video; the next visible Play tap remained paused with controls disabled. Fix touch ownership/restoration while preserving normal play/pause/scrub/fullscreen. Retest paused/playing/control-area pinch and ordinary controls physically. |
| C2 / LINK-02, P1 | Shared client (android); B5-09.16, B5-09.17 | Open. `ProfileSection.jsx:1717–1731` and `3010–3044` search aggregate `profile_verse_library_v1` Verse IDs for a Main-post ID. Valid published post 72 resolves HTTP 200 but the installed candidate reports unavailable. Consume the existing authorized `/rora/main/profile/:id/posts` typed contract; test actual library plus separate Main posts, colliding IDs, paging and denied/missing posts. |

The [original review](../client-b6cead55/review.md) contains unchanged reproduction steps, file evidence, required regressions and fixture limits. Its [device receipt](../client-b6cead55/retry-2/receipt.json) binds observations to the actual installed `b6cead55` + `ec19d603` development assembly. Video was a local synthetic clip inside the installed product wrapper; the exact internal WebKit recognizer remains an inference. Native outer hold remained zero.

## Passes and limits carried unchanged

- Actual Joined-feed image pinch passes; five native-picked image/video previews and image/video/fifth-item drag reorder pass in the exact isolated composer.
- Exact in-app Profile landing and Profile keyboard placement pass (7.5-point gap, white border, outer scroll zero). Earlier Create swipe evidence carries because its source is unchanged.
- Playing-video pinch and a paused repeat starting with controls disabled passed; these do not close C1.
- Five-cell pending attachment grid is layout-only. No live grouped send/upload/retry or worker-capacity result is claimed.
- Verse-post link reached its dialog but successful member content remains unverified pending the deployed packet endpoint. External cold/warm Universal Links remain the owner's post-W1 check. Known discussion-edit receipt gaps remain partial; all-Verse/global smoothness coverage is not claimed.
- The prior 34 focused independent tests and historical preservation evidence carry unchanged. Account 28, all 35 recovery rows, durable journal, session/push and cleanup were verified in that prior device turn. They are not freshly inspected this turn.

No build, install, test rerun, phone interaction, production action or application edit occurred in this short rebind. The installed build remains described by the prior receipt; final combined-R delivery is pending. Android should correct C1/C2, update the ledger and publish one corrected candidate for bounded re-review.

VERSE-LANE FILES TOUCHED: none; only iMac review documentation and index.
VERSE-LANE CONTACT: none.
