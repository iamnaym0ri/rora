# B5 iOS Universal Link handoff and local verification

Native input: `ac2836c3eeed7a5e6d98f613fbce1193e0e28f12` (includes native implementation `7484193f`). Server contract/AASA: `795734ee6c9afeff18cdf2a17d5d047f02f23996`, C5-9.16. Published client inspected: `5a4dbd2638fd40d2e137ff8fe6aad5a7cef504de`. Both remote input commits were fetched explicitly. This publication changes documentation and verification fixtures only; native code is unchanged. During this turn Android published share unit `a56aa2b731940e661e4c4cf476b1eb234f1bbb5d` (#348). The initial audit below remains bound to the earlier client; the delta and development-device receipt supersede its current-state conclusions.

The native association and URL delivery pieces already meet the supplied contract. Android can integrate now with **Capacitor App's `appUrlOpen` event**, and its one-time `getLaunchUrl()` bootstrap. Direct rendered landing is still incomplete in the inspected client. No live Universal Link, cold/warm frame, or new device observation is claimed here.

## Native contract — ready for Android

```ts
import { App } from '@capacitor/app';

// Integrate into the existing NativePlatformBridge listener, not a second router.
const listener = await App.addListener('appUrlOpen', ({ url }) => {
  receiveUrl(url);
});
// Run this bootstrap once per web document. It is a snapshot, not a new tap.
const launch = await App.getLaunchUrl(); // { url: string } | undefined
if (launch?.url) receiveUrl(launch.url);
// Existing component cleanup: await listener.remove();
```

This is the transport API, not a complete routing implementation. `receiveUrl` must share validation, duplicate handling and route readiness between both inputs. Keep OAuth's separate branch and session/legal prerequisites. The event may also contain `iosSourceApplication` and `iosOpenInPlace`; neither grants authority. There is no new `RoraShare` event or custom `rora:*` URL event to register.

Local installed dependency sources establish the following (Capacitor iOS **8.5.2**, App plugin **8.1.1**):

- `SceneDelegate.scene(willConnectTo:options:)` forwards all connection options to `SceneDelegateProxy`. The proxy waits for the first `capacitorViewDidAppear`, removes that observer, and forwards URL contexts and browsing activities after plugins load.
- Warm `scene(openURLContexts:)` and `scene(continue:)` use the same proxy. Browsing activities require `NSUserActivityTypeBrowsingWeb` and `webpageURL`.
- Both native URL paths update `ApplicationDelegateProxy.shared.lastURL`. The App plugin emits **`appUrlOpen` with `{ url: <absolute URL> }`**, using `retainUntilConsumed: true`. `CAPPlugin` drains retained events when the listener is attached.
- `getLaunchUrl()` reads that last URL; it does **not** consume/clear it. It may be absent before cold scene delivery, or duplicate the retained event. It can also return the last warm URL. Do not call it again on every authentication remount or resume.
- Keep one dispatcher. Do not navigate the WKWebView to the HTTPS page or add native membership resolution. Native forwarding changes no cookie, account, journal, post ID or permissions.

## Origins, identity and routes

| Item | Exact value |
| --- | --- |
| Canonical share origin / build `VITE_MOBILE_SITE_ORIGIN` | `https://rorasocial.com` |
| Accepted alias / build `RORA_LINK_HOST` | `app.rorasocial.com` (HTTPS for links) |
| Bundled WebView document | `capacitor://app.rorasocial.com` — keep this for the existing API cookie behavior |
| Associated Domains | `applinks:rorasocial.com`, `applinks:app.rorasocial.com` |
| Application identifier | `9W8CN9V8NR.com.rorasocial.app` |
| AASA source | `rora-frontend/public/.well-known/apple-app-site-association` at server source above |
| AASA SHA-256 | `ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2` |

Both Debug and Release already use `App/App.entitlements`. The previously installed dev artifact's signed entitlements were read locally this turn and contain the exact two domains and application identifier. This is artifact evidence, not a fresh phone inspection or proof of Apple's association cache. No entitlement, provisioning, signing, API host or environment change is needed.

| Incoming path, either host | Authorized destination |
| --- | --- |
| `/s/verse-post/<postId>[/<slug>]` | Resolve `GET /rora/main/feed/posts/:postId/packet`; member → Main centered post overlay; joinable → Join/Cancel/Preview; locked → invite-only/Close; unavailable → post-specific error |
| `/s/post/<postId>[/<slug>]` | `/main/feed?post=<id>`, under existing Main visibility rules |
| `/s/profile/<username>[/<slug>]` | `/profile/<username>`; server also accepts numeric user IDs and resolves them to profile identity |

Post IDs are strings matching `^[1-9][0-9]{0,18}$`, specifically `rora_posts.id`. Preserve all digits; do not round a 19-digit ID through JavaScript `Number`. The slug is cosmetic. Existing board/tracker and non-share link behavior stays intact.

The native transport forwards a URL; membership always comes from the authenticated resolver. A locked response contains no content to cache or render. Do not use an anonymous resolver's failure as evidence that a member's post is missing. A link open itself never joins, likes, shares or sends.

The server AASA places the `/s/*` + query `rora_web=1` **exclusion before** its `/s/*` inclusion. Keep the web copy in the browser, including when explicitly opening it from inside the app. The current shared parser strips unknown query fields, so check this escape before generic normalization; do not turn it into an app link by dropping the flag. The local audit verifies the supplied component ordering with fixtures; it does not emulate iOS association caches.

## Findings for Android and the next iPhone build

**B5-IOS-LINK-01 — still open at client `5a4dbd26`.** `NativePlatformBridge.jsx:159–195` accepts an ordinary product URL and immediately calls `navigateProduct`. The existing hold/readiness machinery serves push taps and capture restoration, not this path. Failure uses sign-in wording. `shownAt` matches pathname only and resolves after 1.5 seconds regardless; `holdLaunch` expires after six seconds. Reusing those timers unchanged cannot prove the exact post overlay has rendered. These are source findings, not observed frame flashes.

Android's direct-landing implementation needs to:

1. Validate both exact origins and the destination; consume launch/event duplicates through one document-lifetime owner, including an auth remount. Retain a pending destination in memory across session resolution without persisting OAuth material. The current per-effect three-second guard only coalesces near-simultaneous deliveries; a new guard accepts the old snapshot again.
2. Hold an opaque opening surface before committing an intermediate route. A cold start must not reveal its default Profile/Feed first. A warm tap must not reveal the previous tab while the packet resolves. Preserve the existing capture/push presentation owners rather than letting their completion release a product link's hold.
3. Resolve access, then commit the destination directly. Readiness must identify the post ID/profile and the final overlay/access state, not just a `/main/feed` pathname. Ignore stale completions after another destination or account change. A timeout/error should settle on a link-specific error surface, not uncover an unrelated page.
4. Reveal after that destination has painted. Give unavailable links appropriate wording. Duplicate delivery opens one overlay; a later intentional tap can open the same link again.

The native launch cover is a startup cover, released by `RoraDevice.startScreenShown` or its 2.5-second fallback. It is **not** a packet-ready acknowledgement and supplies no warm-link cover. The shared client must own product readiness. If physical transition frames show a pre-JS exposure despite that implementation, iMac will add the narrow native presentation support needed; no such device evidence exists yet.

**B5-IOS-LINK-02 — direct-router integration trap, reproduced.** Passing `/main/feed?post=42` through existing `dispatchProductDestination` navigates to `/main/feed`, because `urlPolicy.js` drops `post`. Preserve a validated post query if the new direct router uses this helper. The old `ShareLandingPage` uses `navigate` directly, so this report does not claim that its current route already traverses this losing path. Fixture output records the exact call/result.

**B5-IOS-LINK-03 — previous development build origin selection, reproduced.** Unit 2's recorded build used `VITE_MOBILE_SITE_ORIGIN=https://app.rorasocial.com` and `RORA_LINK_HOST=app.rorasocial.com`. The resulting two-origin parser refuses `https://rorasocial.com/s/post/42`. The checked-in `ios/rora-build.sh` already uses the correct canonical/alias pair. All subsequent dev/release builds must use those values; the bundled WebView hostname remains `app.rorasocial.com`, preserving signing/session behavior. Do not use dev archive `a24bb8a1…` for canonical-link acceptance evidence. No rebuild/install is performed merely to change this setting while the shared link unit is still pending.

## Local verification and limits

- [Reproducible read-only audit](unit-3-links/audit.mjs), [result](unit-3-links/audit.json): **38 checks pass**, covering exact input-source hashes, both hosts, three route families with cosmetic slugs, 19-digit identity preservation, browser-copy exclusion, forbidden origins, same-destination duplicate deliveries in both orders, native forwarding/retention wiring, entitlement bindings and unchanged B4 KVO body. It also captures LINK-01/02/03 and per-instance snapshot replay behavior.
- Existing [native boundaries](unit-3-links/boundaries.log): **12/12**. Focused [cold/warm/alias/iOS-origin tests](unit-3-links/delivery.log): **4/4**. Relevant implementation and test files are byte-identical between this native branch and inspected client `5a4dbd26`.
- The initial broader test invocation gave **21 pass, one environment failure**: the unrelated camera test imports `@capacitor/core`, which is absent from this managed source checkout. [Original log](unit-3-links/initial-tests.log). No product failure was hidden and no dependency installation was needed for the scoped link checks.
- The initial link audit needed no build or phone input; native signature/domain evidence was read from the existing successful `93dfad89` artifact. The later share-unit development build/install and device observations are recorded separately. No native source changed, and no production mutation or real social action occurred.

Reproduce from repository root (Node 22; substitute the local dependency-cache path):

```sh
node docs/reports/main-batch5/ios/unit-3-links/audit.mjs "$PWD" \
  5a4dbd2638fd40d2e137ff8fe6aad5a7cef504de \
  795734ee6c9afeff18cdf2a17d5d047f02f23996 \
  "$PWD/.b5-builds/dev-065b-6476/rora-frontend/node_modules"
```

## Share-unit delta received during this turn

Exact client `a56aa2b731940e661e4c4cf476b1eb234f1bbb5d` now adds a `shareOpening` cover for `/s/verse-post` and `/s/profile`. `rora:share-destination-ready` releases it after the matching post ID/profile paints; ordinary failures get link-specific wording. This partially addresses LINK-01. The `App.appUrlOpen` native contract is unchanged.

Remaining source boundaries: `/s/post` still uses pathname/timed readiness and the old ShareLandingPage post routing; profile resolver failures on ShareLandingPage do not emit a ready signal; the bootstrap/duplicate guard remains per effect; `rora_web=1` and `post` are still stripped by the generic parser. These are scoped source findings for the ongoing client work, not a complete candidate review or physical cold/warm proof. LINK-02/03 still apply. The installed development assembly uses the corrected origin pair.

The shared attachment admission still has `maxFiles: 3` in `mainAttachmentActions.js` and `attachmentTypes.js`. The new five-item owner decision is not implemented at this source. The physical test mounts the exact published `AttachmentPicker` with five synthetic previews; that can establish component drag behavior, not admission of five files through the actual picker.

See the [unit-3 device report](unit-3-device-report.md) and [receipt](unit-3-device/receipt.json) for the exact assembly, archive, preservation and physical observations. No new native code or permission change is included.

## Remaining device and release work

W1 must deploy the exact combined website/AASA on **both** hosts. Server verifies HTTPS JSON without redirects and the expected application identifier; only then can iPhone live association/cold/warm delivery be claimed. DNS/hosting/deploy remain owner steps in the release proposal.

After the new shared share/link unit is published, build it with this native contribution using the correct origin pair and the usual `check_go` gates/fresh preservation. Observe actual Joined-feed images and playing/paused videos, drag-reorder **five** mixed attachment previews without sending (50 MB per file unchanged), and swipe back in `VerseGenerateFlow`. Prior two-item isolated reorder is feasibility evidence only. Capture cold/warm link transitions frame by frame after W1, including member, public non-member, locked, unavailable, duplicate and delayed resolution cases via isolated fixtures; never create a real join/share to test. Local source tests cannot certify physical gestures or a flash-free opening.

The initial audit used media/sections source `5a4dbd26` (#340). Share unit `a56aa2b7` arrived during this turn and was combined with native `ac2836c3` for the authorized device checks below. Previous dev archive `a24bb8a1…` was replaced in place; use the new device receipt rather than the old archive for subsequent preservation checks.

| Requirement | This publication | Still outstanding |
| --- | --- | --- |
| B5-09.16 | Native domains/delivery verified locally against server grammar | Shared resolver, owner W1, live Universal Link |
| B5-09.17 | Exact event/bootstrap contract and reproduced integration findings | Client readiness implementation; physical cold/warm frames |
| B5-10.1 | Profile route covered by same native event/host checks | Complete shared profile overlay and device behavior |
| B5-R.1 | Evidence bound to exact native/client/server source inputs | Independent review of candidate/this publication |
| B5-R.6 | Own reports only; no borrowed source commits or entry-point edits | Continued coexistence checks at assembly |

Not an `ios-complete` declaration. Final combined-R installation and owner acceptance remain outstanding.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none.
