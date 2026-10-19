# B5 iPhone share bridge and link contract — unit 1

**Unit 3 update:** the server has confirmed the two existing domains and C5-9.16 grammar. See [the native Universal Link handoff](native-universal-links.md) for the exact `App.appUrlOpen`/`getLaunchUrl` API, canonical build-origin correction, local verification and remaining direct-landing findings. The server-input requests below are historical; the outbound share API is unchanged.

Implementation: [`22aff13bda4c04c6ab44bb073c82d0f8015dd77e`](https://github.com/iamnaym0ri/rora/commit/22aff13bda4c04c6ab44bb073c82d0f8015dd77e).
Native API is ready for Android's shared-client integration and server review. No B5 app was installed in this turn.

## JS API (iOS only)

```ts
import { registerPlugin } from '@capacitor/core';

const RoraShare = registerPlugin<{
  share(input: { url: string }): Promise<{ completed: boolean; cancelled: boolean }>;
  copyLink(input: { url: string }): Promise<{ copied: true }>;
  openApp(input: {
    target: 'instagram' | 'tiktok' | 'x' | 'discord';
    url: string;
  }): Promise<{ opened: true; destination: 'app' | 'web' }>;
}>('RoraShare');
```

Use these only on Capacitor iOS with the plugin available. Android owns its targeted sharing adapter and web fallback. This plugin is not registered on Android or the website.

`url` must be the server-authorized canonical post or profile share URL. It must be HTTPS, at most 2,048 UTF-8 bytes, on exactly `app.rorasocial.com` or `rorasocial.com`, with no credentials, explicit port, fragment, raw whitespace/control character or backslash. These are the **inherited Associated Domains**, pending the server's final B5 contract. Native does not translate post IDs into work IDs, authorize membership, fetch a preview or invent a URL. The host-only validation deliberately leaves product path/query interpretation to the shared router and server.

The bridge accepts calls only from the bundled document's configured scheme/host/port. It takes no arbitrary app destination, local file path, text body or media bytes. It adds no dependencies and no network API calls.

### Share to (B5-09.13, B5-10.1)

Call `await RoraShare.share({ url })` directly from the user's action. It presents `UIActivityViewController` with the URL as a URL item (not a text-only item). The controller has an iPad popover anchor as well as the normal iPhone sheet.

- `{ completed: false, cancelled: true }`: ordinary cancellation; no failure toast and no Sent toast.
- `{ completed: true, cancelled: false }`: the chosen activity reported completion. This is not a delivery/read receipt and is not a Rora internal-share commit.
- Reject: display the user-action error toast. `SHARE_FAILED` means the activity reported an error; `PRESENTATION_BUSY` means another native controller/action is open or the scene is not foreground-active. No second controller is presented.

Keep the shared share overlay and its selected recipients/drafts intact across cancellation and errors. Disable repeated activation while its promise is pending. Do not call a second sharing path on cancellation or on an uncertain activity result.

### Copy link

`await RoraShare.copyLink({ url })` writes that URL to the pasteboard and resolves only after the write. Then show Rora's `Copied` toast. No read of the existing clipboard occurs.

### Instagram, TikTok, Discord (B5-09.14)

The shared caller owns this ordered sequence:

1. `await RoraShare.copyLink({ url })`.
2. Show Rora's `Link copied — paste it in a chat` toast and let it paint.
3. `await RoraShare.openApp({ target, url })`.

`openApp` does **not** copy a second time. Do not open if copy failed. Disable concurrent taps across the sequence. If opening fails after copying, retain the truthful copy result and show the opening error; do not report Sent. No recipient selection or send is automated.

### X (B5-09.14)

Call `await RoraShare.openApp({ target: 'x', url })`. X receives the encoded link in its composer; no clipboard write is needed. `opened` means iOS accepted an opening request, never that a post was sent.

| Target | Queried native URL(s) | HTTPS fallback |
| --- | --- | --- |
| Instagram | `instagram://app` | `https://www.instagram.com/` |
| TikTok | `snssdk1233://`, then `snssdk1180://` | `https://www.tiktok.com/` |
| X | `twitter://post?message=<encoded URL>` | `https://twitter.com/intent/tweet?url=<encoded URL>` |
| Discord | `discord://` | `https://discord.com/channels/@me` |

Every queried scheme is declared in `LSApplicationQueriesSchemes`. If a scheme is absent or an attempted opening returns false, the next candidate or website is used. `destination` identifies the successful URL path used by the bridge, not an inventory guarantee about which app the OS ultimately displayed. App schemes/composer appearance and absent-app fallback still require device evidence.

All rejections carry stable codes: `UNTRUSTED_DOCUMENT`, `INVALID_LINK`, `INVALID_TARGET`, `PRESENTATION_BUSY`, `SHARE_FAILED`, `OPEN_FAILED`. Error messages contain no caller payload or OS error dump.

## Universal Links: exact server inputs needed (B5-09.16, B5-10.1)

The baseline already has the Associated Domains scaffold in `rora-frontend/ios/App/App/App.entitlements`:

```xml
<key>com.apple.developer.associated-domains</key>
<array>
  <string>applinks:app.rorasocial.com</string>
  <string>applinks:rorasocial.com</string>
</array>
```

Both Xcode configurations use it. Nothing is widened to a placeholder domain, wildcard or API host. Existing signing and OAuth schemes stay unchanged. No DNS, hosting, entitlement activation or provisioning change was made in this turn.

Server must supply/confirm, in its consumable source:

1. The canonical HTTPS origin(s) for post/profile sharing and any accepted aliases. If different from the two inherited domains, iMac must update the entitlements, native share host list and iOS build verification together; Android must update the shared exact-origin policy.
2. Exact route grammar/query fields, distinguishing generic posts, Verse posts and native works, plus profile URLs. The current shared OS parser accepts `/s/post/...`, `/s/verse-post/...`, `/s/profile/...`; do not infer new native-work IDs are post IDs.
3. The source and deployed URLs for AASA on each accepted domain, served as JSON over HTTPS without a redirect, with matching application identifier **`9W8CN9V8NR.com.rorasocial.app`** and narrowly scoped components/paths. Do not replace existing OAuth, legal, invitation or other application link rules blindly.
4. The membership-preserving browser and app resolver contract (including locked private/first-generation cards), and the safe metadata response for non-members/crawlers. A native URL handoff never grants content access.
5. The owner-operated domain/AASA/web deployment steps in the single release proposal. The iMac has made no production changes.

## Direct landing: shared-client finding and verification plan (B5-09.17)

Existing native forwarding is correct at source level: `SceneDelegate` delegates connection options, warm `openURLContexts`, and warm browsing activities to Capacitor's `SceneDelegateProxy`. In installed dependency 8.5.2, cold options wait for `capacitorViewDidAppear`; the App plugin retains URL events until consumed, and exposes the last URL through `getLaunchUrl`. Keep this one dispatcher; do not create competing native URL navigation.

**B5-IOS-LINK-01 (shared client, source finding):** `NativePlatformBridge.jsx`'s normal product `receiveUrl` path calls `navigateProduct` directly. Its existing `holdLaunch`/`shownAt` cover machinery applies to push taps and capture restore, not ordinary product URL dispatch. Merely keeping native scene forwarding does not establish that a cold/warm share link avoids an intermediate screen. The catch also reports `Sign-in could not finish` for a normal product-link failure.

Android should integrate canonical share-link resolution with the existing navigation/opening machinery: receive and validate once; preserve auth/legal prerequisites and the exact pending destination; resolve membership; reveal the destination when it is committed. Do not flash Main Feed, the preceding tab or an intermediate share-resolver route; a route match alone is not proof that asynchronous post content is ready. Preserve operation journals and modal isolation. Normal link errors need link-specific wording. Do not treat source inspection as proof that an actual flash occurred.

After the client candidate, combined dev source and deployment contracts exist, capture real iPhone MJPEG frames around cold and warm link entry, covering post/profile and member/non-member access. Inspect every transition frame; repeat a duplicate OS delivery to ensure one destination and no double overlay. Use isolated URLs/fixtures and never join or share to a real recipient. External-app observations must stay within an explicitly authorized handoff check; otherwise use fixtures and label the missing real-app observation. Final release evidence must come from exact combined R.

## Source references consulted

- [Apple UIActivityViewController](https://developer.apple.com/documentation/uikit/uiactivityviewcontroller) and [activity completion handler](https://developer.apple.com/documentation/uikit/uiactivityviewcontroller/completionwithitemshandler-swift.property).
- [Apple Associated Domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains) and [TN3155 Universal Link diagnostics](https://developer.apple.com/documentation/technotes/tn3155-debugging-universal-links).
- [TikTok iOS quickstart](https://developers.tiktok.com/docs/en/getting-started-ios-quickstart-swift): documents the two queried schemes. It does not prove this device's installed-app behavior.
- [X's publishing tool](https://publish.x.com/): current intent URL output. Legacy developer intent documentation redirects to the general docs overview; native composer behavior remains a device verification item.
- Local Capacitor 8.5.2 `CAPSceneDelegateProxy.swift` and `AppPlugin.swift`, read from the existing B4 dependency cache without modifying it. No Verse-lane branch or worktree was read or incorporated.
