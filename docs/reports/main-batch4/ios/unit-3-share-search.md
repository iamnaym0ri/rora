# MAIN-B4 iPhone unit 3 — Share edge, friend avatars and Search shape

2026-10-16, 08:58–09:07 UTC. Task `imac-continue-after-source`, execution `imac-mvaqfrpa-icceh`; input #68 / `c8dda817-8ae5-4acf-a79c-c9b3fb00d424`. Fetched exact `2e6d1d4646036e1a7e240c33176f8623a385a93c` from origin; all three supplied artifact hashes match. Worktree started clean on `ios/main-batch4`.

**Native input reproduced the Share sliver and Search oval. Share friend avatars are blocked earlier by a null API projection.** These are installed-R12 findings, with no runtime fix, new installation, candidate clearance or owner acceptance. Android owns the shared layout corrections; server owns the profile projection.

## Device, method and preservation

Used the owner-authorized `rora-iphone` skill, WebDriverAgent16.15.0 and exclusive `iphone hold --owner imac-managed` on the USB iPhone11, iOS27.0 (24A437), 414×896 points. All taps, swipes and keyboard dismissal were native XCTest input. JavaScript performed only read-only inspection and one explicit recipient GET; it did not navigate, focus, scroll or dispatch input.

The foreground/unlocked app still loads `index-CJbl8o7d.js`, matching the carried R12 receipt chain in [unit1](unit-1-native.md). Installed source is R12 `8de78a8b100e91055ed02401c9864bdb53af21c2`; no fresh native-byte rehash is claimed. Before/after `/rora/main/me` returned200/account28. Both recovery stores held24 draft/reply records, zero action/mutation/unknown records, with durable matching working storage. **Every draft value, the whole journal hash and all inspected push binding hashes stayed equal.** All four stored search-history records also retained their exact hash; three belong to the displayed Search mode.

No text was typed. No recipient, external-share, copy-link, history-delete, Clear all, or history-result control was activated. Recipient rows send immediately, so Share scrolling stayed at x8, outside their x28–386 bounds. Opening the normal Share UI can perform its existing canonical-link preparation; this is not a claim of zero HTTP POSTs. No share delivery or other social action was submitted, and no recovery action appeared.

Native Done dismissed Search's keyboard, then native Close returned Feed. Final document scrollY0/visual offset0, visual height896, zero dialogs/inert nodes, no editable focus. The exclusive lock was released and independently read as `holder:null`. No persistent diagnostic listener, app setting change, build, install or deployment remains.

## Share header seam: reproduced

Native Feed swipes reached the Aesthetic `work3444` card. The exact visible `Share post` control was at x153.96875/y428.71875, size56.03125×38; tap(182,448) opened Share. Its packet reports recipe `aesthetics`; no Verse ID is supplied in that packet field, so none is invented here.

At rest, card y134.40625–896, top border1pt, corner radius22pt. Its black sticky chrome starts y135.40625, ends226.40625, and has z-index4. Native margin swipes moved card scrollTop **0→716→902→431**, with the chrome's bounds unchanged and document scroll0. The last position puts the work image behind the upper edge.

The unmodified [settled native capture](unit-3-share-search/captures/share-edge-settled-native.png) shows a colored line immediately above the grip area. Comparing it with the [initial capture](unit-3-share-search/captures/share-open-native.png) in central pixel columns60–767:

- Of physical pixel rows268–274, **only row271 changes**:708 changed pixels, maximum channel delta172.
- Row271 carries image colors, including pink from the work image. Rows272–274 remain unchanged black.
- The [immediate scroll capture](unit-3-share-search/captures/share-edge-midscroll-native.png) and later settled capture have identical row271 pixels. This is not merely an opening-animation frame.

The evidence localizes the failure to the fractional top edge of the sticky layer inside a bordered scroll container. It does not establish WebKit's internal compositing mechanism. Source: `rora-frontend/src/main/feed/feedBatch.css:161` keeps chrome sticky inside the scrolling card; `main.css:26430` and `:31664` provide the card border/overflow and phone geometry. The existing black background and z-index cover the main header but do not cover this edge at the sampled pixel alignment.

Android should make the entire header/edge coverage opaque throughout scrolling and transitions, preferably with ownership of the scroll region that avoids this exposed boundary. Recheck fractional bounds and the image-under-header case on this iPhone; preserve the safe-area, dismissal handle and inner recipient scrolling. No WKWebView setting change is justified by this evidence alone.

## Share friend avatars: null projection and rounded squares

The own-account GET `/rora/main/feed/share/recipients?q=&limit=20` returned200, `Cache-Control: private, no-store`, five friends in order **30,72,74,54,31**, `hasMore:false`, and `profilePicture:null` for all five. The mounted picker receives these same identities and null descriptors. It renders five initial-letter placeholders and **no avatar img nodes**; actual avatar decode is therefore unavailable, rather than a failed protected-byte fetch in this sample.

There is direct baseline source evidence: `backend-logic/roraArch/services/feedShareRecipientsService.js:48–50` explicitly returns `profilePicture: null` for every row. `VerseShareRecipients.jsx:42–45` consumes that projection; `shareDelivery.js:5–11` preserves its fields; `ShareRecipientPicker.jsx` renders `ProtectedImage` only when `friend.profilePicture` is present. A frontend resolver cannot recover a descriptor that never arrives.

Server should project each actual friend's permitted **Main profile** identity using existing profile/media resolution and authorization, retaining ranking, cursors and query semantics. Stored descriptors, canonical resolution, authorized decoded bytes and isolated unavailable/denied behavior remain to be verified after correction. This report does not infer that each fixture has a configured picture or substitute a Verse persona.

Each visible placeholder measures42×42pt with radius14pt, matching the shared rule at `main.css:27350–27359`, which also applies to images and already sets `object-fit:cover`. The [native recipient capture](unit-3-share-search/captures/share-friends-native.png) confirms rounded squares. Android should make both images and fallback shapes circular and keep their size/crop stable.

Regression evidence: five rows loaded, four visible inside a304.5pt bounding box/clientHeight305, content scrollHeight383. Measured row height68.578125 plus10pt gaps gives304.3125pt for four rows. This verifies the existing four-row layout for this fixture; it does not certify recipient search/ranking algorithms, fifth-row scrolling, other counts or send behavior.

## Search recent remove control: reproduced

Native Search opening focuses an empty field and opens the keyboard. Native swipe(280,237)→(120,237) reveals the first existing history row's remove control; reverse swipe hides it. The row translates−76pt. The [native capture](unit-3-share-search/captures/search-revealed-native.png) shows the oval.

Measured remove bounds: x317/y217, **76×40pt**, radius50%. Its16×16 icon is at347/229: both centers are exactly **(355,237)**. Thus the shape fails while the sampled X centering already passes. The translated content ends at325, overlapping the left8pt of the remove control.

Root source conflict: `main.css:4746` (`.main-recent-searches.is-mobile .main-recent-search-delete`) sets width76 with greater specificity than the40pt width in `feed/feedBatch.css:12–17`; the latter supplies height40 and radius50%. This is not evidence of flex stretching in the measured case. Keep the established reveal gesture and its touch area, give the visible circle equal dimensions, and preserve centered icon placement with a comfortable independent hit target. The native observed direction is **left to reveal, right to hide**, matching `RecentSearches.jsx`; no direction change is requested by this finding.

## Ledger contribution and remaining work

| Requirement | Installed-R12 evidence / status |
| --- | --- |
| B4-05.2/05.4 | Five exact friend IDs, null API and component descriptors; hardcoded backend projection located. Open server correction, preserving permitted Main identity. |
| B4-05.5 |42×42/radius14 placeholders reproduced. Open shared correction. Actual image crop remains unverified. |
| B4-05.6 | No image nodes/bytes because descriptor is null. Authorized decoding and isolated denied/unavailable cases remain open. |
| B4-06.1/06.2 | One-pixel Share seam reproduced with native scroll, stable geometry and persistent image-colored pixels. Open shared correction and transition recheck. |
| B4-06.3 | Five loaded/four visible recipient baseline observed. Android, search/ranking, other counts and send protections not cleared. |
| B4-06.4/06.5 | Native reveal/hide, oval76×40, centered X and exact CSS conflict recorded. History preserved; no delete test. Both-renderer candidate checks pending. |

This is consumable `ios-source`, not `ios-complete`. Remaining iMac work includes Messages/history gestures, local attachment picker, Look Into/work preview and other avatar surfaces, then candidate-native rechecks and native adaptation decisions. Units1/2, the initial caret limits, independent source reviews, combined-R delivery and owner acceptance remain separate obligations.

## Evidence and checks

- [Sanitized evidence and capture hashes](unit-3-share-search/evidence.json), [41 native/inspection command receipts](unit-3-share-search/actions.jsonl), [read-only geometry probe](unit-3-share-search/surface-snapshot.js), [bounded recipient GET](unit-3-share-search/recipients-read.js).
- [Local packaging/verifier](unit-3-share-search/verify-evidence.py), reused [preservation probe](unit-1-native/preservation.js) and [native driver](unit-1-native/drive.py). Raw receipts remain ignored locally; published snapshots omit draft values, query text, credentials and signed URL queries.
- Verifier PASS:41 receipt hashes,11 geometry samples,24 draft values and four history records preserved, five unmodified native captures. Three inspector reads timed out; each had a successful bounded repeat. Native operations succeeded. The timeouts are retained and are not classified as app failures.
- Run with the existing tooling Python: `~/.cache/rora-ios-tooling/venv/bin/python docs/reports/main-batch4/ios/unit-3-share-search/verify-evidence.py`. Reviewers without local raw receipts can use `--published` to verify committed capture hashes and reproduce the pixel comparison.
- Python/JavaScript syntax checks, published-evidence verification and `git diff --check` pass. Frontend, iOS-native and backend runtime trees remain unchanged from input2e6d1d46. No migration or legal-binding change is required for these reports.
