# Capture index — before (pristine R2) vs after (this branch)

Fixtures, viewports, mock data and navigation steps are identical on both sides; only the source tree differs. `before` = baseline worktree at R2 `1605270d`; `after` = `fable/aesthetic-desktop-tablet-parity`. Phone rows are the protected-phone guard: they must be pixel-identical (see `phone-guard-diff/summary.json`).

**Closure note (2026-10-10).** These pairs were captured at the reviewed head `65f696f5`.

- **Desktop and tablet.** All 88 desktop and tablet "after" images are reproduced pixel-for-pixel by the closure source `1c37a9ed`, in Chromium and in Firefox (`large-screen-preservation/summary.json`).
- **Phone landscape.** The `phone-landscape-844x390--feed` "after" images show the leak the coordinator review found (ledger L-31). They are kept as evidence of that original difference. At the closure source, a phone held in landscape is pixel-identical to the "before" images: see `phone-landscape-preservation.md` and `phone-guard-diff-closure-<browser>/summary.json`.

| Viewport | Surface | Browser | before | after |
|---|---|---|---|---|
| desktop-1440x900 | feed | chromium | [png](captures/desktop-1440x900--feed/before-chromium.png) | [png](captures/desktop-1440x900--feed/after-chromium.png) |
| desktop-1440x900 | feed | firefox | [png](captures/desktop-1440x900--feed/before-firefox.png) | [png](captures/desktop-1440x900--feed/after-firefox.png) |
| desktop-1280x800 | feed | chromium | [png](captures/desktop-1280x800--feed/before-chromium.png) | [png](captures/desktop-1280x800--feed/after-chromium.png) |
| desktop-1280x800 | feed | firefox | [png](captures/desktop-1280x800--feed/before-firefox.png) | [png](captures/desktop-1280x800--feed/after-firefox.png) |
| desktop-1920x1080 | feed | chromium | [png](captures/desktop-1920x1080--feed/before-chromium.png) | [png](captures/desktop-1920x1080--feed/after-chromium.png) |
| desktop-1920x1080 | feed | firefox | [png](captures/desktop-1920x1080--feed/before-firefox.png) | [png](captures/desktop-1920x1080--feed/after-firefox.png) |
| edge-desktop-1100x800 | feed | chromium | [png](captures/edge-desktop-1100x800--feed/before-chromium.png) | [png](captures/edge-desktop-1100x800--feed/after-chromium.png) |
| edge-desktop-1100x800 | feed | firefox | [png](captures/edge-desktop-1100x800--feed/before-firefox.png) | [png](captures/edge-desktop-1100x800--feed/after-firefox.png) |
| desktop-1440x900 | feed-search | chromium | [png](captures/desktop-1440x900--feed-search/before-chromium.png) | [png](captures/desktop-1440x900--feed-search/after-chromium.png) |
| desktop-1440x900 | feed-search | firefox | [png](captures/desktop-1440x900--feed-search/before-firefox.png) | [png](captures/desktop-1440x900--feed-search/after-firefox.png) |
| desktop-1440x900 | feed-filter | chromium | [png](captures/desktop-1440x900--feed-filter/before-chromium.png) | [png](captures/desktop-1440x900--feed-filter/after-chromium.png) |
| desktop-1440x900 | feed-filter | firefox | [png](captures/desktop-1440x900--feed-filter/before-firefox.png) | [png](captures/desktop-1440x900--feed-filter/after-firefox.png) |
| desktop-1440x900 | feed-hide-mode | chromium | [png](captures/desktop-1440x900--feed-hide-mode/before-chromium.png) | [png](captures/desktop-1440x900--feed-hide-mode/after-chromium.png) |
| desktop-1440x900 | feed-hide-mode | firefox | [png](captures/desktop-1440x900--feed-hide-mode/before-firefox.png) | [png](captures/desktop-1440x900--feed-hide-mode/after-firefox.png) |
| desktop-1440x900 | feed-keyboard-focus | chromium | [png](captures/desktop-1440x900--feed-keyboard-focus/before-chromium.png) | [png](captures/desktop-1440x900--feed-keyboard-focus/after-chromium.png) |
| desktop-1440x900 | feed-keyboard-focus | firefox | [png](captures/desktop-1440x900--feed-keyboard-focus/before-firefox.png) | [png](captures/desktop-1440x900--feed-keyboard-focus/after-firefox.png) |
| desktop-1440x900 | explore | chromium | [png](captures/desktop-1440x900--explore/before-chromium.png) | [png](captures/desktop-1440x900--explore/after-chromium.png) |
| desktop-1440x900 | explore | firefox | [png](captures/desktop-1440x900--explore/before-firefox.png) | [png](captures/desktop-1440x900--explore/after-firefox.png) |
| desktop-1440x900 | post-focus | chromium | [png](captures/desktop-1440x900--post-focus/before-chromium.png) | [png](captures/desktop-1440x900--post-focus/after-chromium.png) |
| desktop-1440x900 | post-focus | firefox | [png](captures/desktop-1440x900--post-focus/before-firefox.png) | [png](captures/desktop-1440x900--post-focus/after-firefox.png) |
| desktop-1280x800 | post-focus | chromium | [png](captures/desktop-1280x800--post-focus/before-chromium.png) | [png](captures/desktop-1280x800--post-focus/after-chromium.png) |
| desktop-1280x800 | post-focus | firefox | [png](captures/desktop-1280x800--post-focus/before-firefox.png) | [png](captures/desktop-1280x800--post-focus/after-firefox.png) |
| desktop-1920x1080 | post-focus | chromium | [png](captures/desktop-1920x1080--post-focus/before-chromium.png) | [png](captures/desktop-1920x1080--post-focus/after-chromium.png) |
| desktop-1920x1080 | post-focus | firefox | [png](captures/desktop-1920x1080--post-focus/before-firefox.png) | [png](captures/desktop-1920x1080--post-focus/after-firefox.png) |
| desktop-1440x900 | profile | chromium | [png](captures/desktop-1440x900--profile/before-chromium.png) | [png](captures/desktop-1440x900--profile/after-chromium.png) |
| desktop-1440x900 | profile | firefox | [png](captures/desktop-1440x900--profile/before-firefox.png) | [png](captures/desktop-1440x900--profile/after-firefox.png) |
| desktop-1440x900 | profile-expanded | chromium | [png](captures/desktop-1440x900--profile-expanded/before-chromium.png) | [png](captures/desktop-1440x900--profile-expanded/after-chromium.png) |
| desktop-1440x900 | profile-expanded | firefox | [png](captures/desktop-1440x900--profile-expanded/before-firefox.png) | [png](captures/desktop-1440x900--profile-expanded/after-firefox.png) |
| desktop-1440x900 | tracker-overlay | chromium | [png](captures/desktop-1440x900--tracker-overlay/before-chromium.png) | [png](captures/desktop-1440x900--tracker-overlay/after-chromium.png) |
| desktop-1440x900 | tracker-overlay | firefox | [png](captures/desktop-1440x900--tracker-overlay/before-firefox.png) | [png](captures/desktop-1440x900--tracker-overlay/after-firefox.png) |
| desktop-1440x900 | composer-overlay | chromium | [png](captures/desktop-1440x900--composer-overlay/before-chromium.png) | [png](captures/desktop-1440x900--composer-overlay/after-chromium.png) |
| desktop-1440x900 | composer-overlay | firefox | [png](captures/desktop-1440x900--composer-overlay/before-firefox.png) | [png](captures/desktop-1440x900--composer-overlay/after-firefox.png) |
| desktop-1440x900 | activity-popover | chromium | [png](captures/desktop-1440x900--activity-popover/before-chromium.png) | [png](captures/desktop-1440x900--activity-popover/after-chromium.png) |
| desktop-1440x900 | activity-popover | firefox | [png](captures/desktop-1440x900--activity-popover/before-firefox.png) | [png](captures/desktop-1440x900--activity-popover/after-firefox.png) |
| desktop-1440x900 | user-overlay | chromium | [png](captures/desktop-1440x900--user-overlay/before-chromium.png) | [png](captures/desktop-1440x900--user-overlay/after-chromium.png) |
| desktop-1440x900 | user-overlay | firefox | [png](captures/desktop-1440x900--user-overlay/before-firefox.png) | [png](captures/desktop-1440x900--user-overlay/after-firefox.png) |
| desktop-1440x900 | chat-room | chromium | [png](captures/desktop-1440x900--chat-room/before-chromium.png) | [png](captures/desktop-1440x900--chat-room/after-chromium.png) |
| desktop-1440x900 | chat-room | firefox | [png](captures/desktop-1440x900--chat-room/before-firefox.png) | [png](captures/desktop-1440x900--chat-room/after-firefox.png) |
| desktop-1440x900 | private-messages | chromium | [png](captures/desktop-1440x900--private-messages/before-chromium.png) | [png](captures/desktop-1440x900--private-messages/after-chromium.png) |
| desktop-1440x900 | private-messages | firefox | [png](captures/desktop-1440x900--private-messages/before-firefox.png) | [png](captures/desktop-1440x900--private-messages/after-firefox.png) |
| desktop-1440x900 | messages-route | chromium | [png](captures/desktop-1440x900--messages-route/before-chromium.png) | [png](captures/desktop-1440x900--messages-route/after-chromium.png) |
| desktop-1440x900 | messages-route | firefox | [png](captures/desktop-1440x900--messages-route/before-firefox.png) | [png](captures/desktop-1440x900--messages-route/after-firefox.png) |
| desktop-1440x900 | settings | chromium | [png](captures/desktop-1440x900--settings/before-chromium.png) | [png](captures/desktop-1440x900--settings/after-chromium.png) |
| desktop-1440x900 | settings | firefox | [png](captures/desktop-1440x900--settings/before-firefox.png) | [png](captures/desktop-1440x900--settings/after-firefox.png) |
| desktop-1440x900 | settings-privacy | chromium | [png](captures/desktop-1440x900--settings-privacy/before-chromium.png) | [png](captures/desktop-1440x900--settings-privacy/after-chromium.png) |
| desktop-1440x900 | settings-privacy | firefox | [png](captures/desktop-1440x900--settings-privacy/before-firefox.png) | [png](captures/desktop-1440x900--settings-privacy/after-firefox.png) |
| tablet-820x1180 | feed | chromium | [png](captures/tablet-820x1180--feed/before-chromium.png) | [png](captures/tablet-820x1180--feed/after-chromium.png) |
| tablet-820x1180 | feed | firefox | [png](captures/tablet-820x1180--feed/before-firefox.png) | [png](captures/tablet-820x1180--feed/after-firefox.png) |
| tablet-768x1024 | feed | chromium | [png](captures/tablet-768x1024--feed/before-chromium.png) | [png](captures/tablet-768x1024--feed/after-chromium.png) |
| tablet-768x1024 | feed | firefox | [png](captures/tablet-768x1024--feed/before-firefox.png) | [png](captures/tablet-768x1024--feed/after-firefox.png) |
| tablet-1024x768 | feed | chromium | [png](captures/tablet-1024x768--feed/before-chromium.png) | [png](captures/tablet-1024x768--feed/after-chromium.png) |
| tablet-1024x768 | feed | firefox | [png](captures/tablet-1024x768--feed/before-firefox.png) | [png](captures/tablet-1024x768--feed/after-firefox.png) |
| tablet-1180x820 | feed | chromium | [png](captures/tablet-1180x820--feed/before-chromium.png) | [png](captures/tablet-1180x820--feed/after-chromium.png) |
| tablet-1180x820 | feed | firefox | [png](captures/tablet-1180x820--feed/before-firefox.png) | [png](captures/tablet-1180x820--feed/after-firefox.png) |
| tablet-touch-1366x1024 | feed | chromium | [png](captures/tablet-touch-1366x1024--feed/before-chromium.png) | [png](captures/tablet-touch-1366x1024--feed/after-chromium.png) |
| tablet-touch-1366x1024 | feed | firefox | [png](captures/tablet-touch-1366x1024--feed/before-firefox.png) | [png](captures/tablet-touch-1366x1024--feed/after-firefox.png) |
| edge-tablet-600x960 | feed | chromium | [png](captures/edge-tablet-600x960--feed/before-chromium.png) | [png](captures/edge-tablet-600x960--feed/after-chromium.png) |
| edge-tablet-600x960 | feed | firefox | [png](captures/edge-tablet-600x960--feed/before-firefox.png) | [png](captures/edge-tablet-600x960--feed/after-firefox.png) |
| edge-tablet-1099x800 | feed | chromium | [png](captures/edge-tablet-1099x800--feed/before-chromium.png) | [png](captures/edge-tablet-1099x800--feed/after-chromium.png) |
| edge-tablet-1099x800 | feed | firefox | [png](captures/edge-tablet-1099x800--feed/before-firefox.png) | [png](captures/edge-tablet-1099x800--feed/after-firefox.png) |
| tablet-820x1180 | explore | chromium | [png](captures/tablet-820x1180--explore/before-chromium.png) | [png](captures/tablet-820x1180--explore/after-chromium.png) |
| tablet-820x1180 | explore | firefox | [png](captures/tablet-820x1180--explore/before-firefox.png) | [png](captures/tablet-820x1180--explore/after-firefox.png) |
| tablet-820x1180 | messages | chromium | [png](captures/tablet-820x1180--messages/before-chromium.png) | [png](captures/tablet-820x1180--messages/after-chromium.png) |
| tablet-820x1180 | messages | firefox | [png](captures/tablet-820x1180--messages/before-firefox.png) | [png](captures/tablet-820x1180--messages/after-firefox.png) |
| tablet-820x1180 | messages-room | chromium | [png](captures/tablet-820x1180--messages-room/before-chromium.png) | [png](captures/tablet-820x1180--messages-room/after-chromium.png) |
| tablet-820x1180 | messages-room | firefox | [png](captures/tablet-820x1180--messages-room/before-firefox.png) | [png](captures/tablet-820x1180--messages-room/after-firefox.png) |
| tablet-820x1180 | board | chromium | [png](captures/tablet-820x1180--board/before-chromium.png) | [png](captures/tablet-820x1180--board/after-chromium.png) |
| tablet-820x1180 | board | firefox | [png](captures/tablet-820x1180--board/before-firefox.png) | [png](captures/tablet-820x1180--board/after-firefox.png) |
| tablet-820x1180 | profile | chromium | [png](captures/tablet-820x1180--profile/before-chromium.png) | [png](captures/tablet-820x1180--profile/after-chromium.png) |
| tablet-820x1180 | profile | firefox | [png](captures/tablet-820x1180--profile/before-firefox.png) | [png](captures/tablet-820x1180--profile/after-firefox.png) |
| tablet-820x1180 | post-focus | chromium | [png](captures/tablet-820x1180--post-focus/before-chromium.png) | [png](captures/tablet-820x1180--post-focus/after-chromium.png) |
| tablet-820x1180 | post-focus | firefox | [png](captures/tablet-820x1180--post-focus/before-firefox.png) | [png](captures/tablet-820x1180--post-focus/after-firefox.png) |
| tablet-820x1180 | tracker-rail-open | chromium | [png](captures/tablet-820x1180--tracker-rail-open/before-chromium.png) | [png](captures/tablet-820x1180--tracker-rail-open/after-chromium.png) |
| tablet-820x1180 | tracker-rail-open | firefox | [png](captures/tablet-820x1180--tracker-rail-open/before-firefox.png) | [png](captures/tablet-820x1180--tracker-rail-open/after-firefox.png) |
| tablet-820x1180 | tracker-overlay | chromium | [png](captures/tablet-820x1180--tracker-overlay/before-chromium.png) | [png](captures/tablet-820x1180--tracker-overlay/after-chromium.png) |
| tablet-820x1180 | tracker-overlay | firefox | [png](captures/tablet-820x1180--tracker-overlay/before-firefox.png) | [png](captures/tablet-820x1180--tracker-overlay/after-firefox.png) |
| tablet-820x1180 | composer-overlay | chromium | [png](captures/tablet-820x1180--composer-overlay/before-chromium.png) | [png](captures/tablet-820x1180--composer-overlay/after-chromium.png) |
| tablet-820x1180 | composer-overlay | firefox | [png](captures/tablet-820x1180--composer-overlay/before-firefox.png) | [png](captures/tablet-820x1180--composer-overlay/after-firefox.png) |
| tablet-820x1180 | activity-popover | chromium | [png](captures/tablet-820x1180--activity-popover/before-chromium.png) | [png](captures/tablet-820x1180--activity-popover/after-chromium.png) |
| tablet-820x1180 | activity-popover | firefox | [png](captures/tablet-820x1180--activity-popover/before-firefox.png) | [png](captures/tablet-820x1180--activity-popover/after-firefox.png) |
| tablet-820x1180 | settings | chromium | [png](captures/tablet-820x1180--settings/before-chromium.png) | [png](captures/tablet-820x1180--settings/after-chromium.png) |
| tablet-820x1180 | settings | firefox | [png](captures/tablet-820x1180--settings/before-firefox.png) | [png](captures/tablet-820x1180--settings/after-firefox.png) |
| tablet-1180x820 | post-focus | chromium | [png](captures/tablet-1180x820--post-focus/before-chromium.png) | [png](captures/tablet-1180x820--post-focus/after-chromium.png) |
| tablet-1180x820 | post-focus | firefox | [png](captures/tablet-1180x820--post-focus/before-firefox.png) | [png](captures/tablet-1180x820--post-focus/after-firefox.png) |
| tablet-1180x820 | profile | chromium | [png](captures/tablet-1180x820--profile/before-chromium.png) | [png](captures/tablet-1180x820--profile/after-chromium.png) |
| tablet-1180x820 | profile | firefox | [png](captures/tablet-1180x820--profile/before-firefox.png) | [png](captures/tablet-1180x820--profile/after-firefox.png) |
| tablet-1024x768 | messages | chromium | [png](captures/tablet-1024x768--messages/before-chromium.png) | [png](captures/tablet-1024x768--messages/after-chromium.png) |
| tablet-1024x768 | messages | firefox | [png](captures/tablet-1024x768--messages/before-firefox.png) | [png](captures/tablet-1024x768--messages/after-firefox.png) |
| phone-390x844 | feed | chromium | [png](captures/phone-390x844--feed/before-chromium.png) | [png](captures/phone-390x844--feed/after-chromium.png) |
| phone-390x844 | feed | firefox | [png](captures/phone-390x844--feed/before-firefox.png) | [png](captures/phone-390x844--feed/after-firefox.png) |
| phone-360x800 | feed | chromium | [png](captures/phone-360x800--feed/before-chromium.png) | [png](captures/phone-360x800--feed/after-chromium.png) |
| phone-360x800 | feed | firefox | [png](captures/phone-360x800--feed/before-firefox.png) | [png](captures/phone-360x800--feed/after-firefox.png) |
| phone-430x932 | feed | chromium | [png](captures/phone-430x932--feed/before-chromium.png) | [png](captures/phone-430x932--feed/after-chromium.png) |
| phone-430x932 | feed | firefox | [png](captures/phone-430x932--feed/before-firefox.png) | [png](captures/phone-430x932--feed/after-firefox.png) |
| phone-390x844 | post-focus | chromium | [png](captures/phone-390x844--post-focus/before-chromium.png) | [png](captures/phone-390x844--post-focus/after-chromium.png) |
| phone-390x844 | post-focus | firefox | [png](captures/phone-390x844--post-focus/before-firefox.png) | [png](captures/phone-390x844--post-focus/after-firefox.png) |
| phone-390x844 | explore | chromium | [png](captures/phone-390x844--explore/before-chromium.png) | [png](captures/phone-390x844--explore/after-chromium.png) |
| phone-390x844 | explore | firefox | [png](captures/phone-390x844--explore/before-firefox.png) | [png](captures/phone-390x844--explore/after-firefox.png) |
| phone-390x844 | compose | chromium | [png](captures/phone-390x844--compose/before-chromium.png) | [png](captures/phone-390x844--compose/after-chromium.png) |
| phone-390x844 | compose | firefox | [png](captures/phone-390x844--compose/before-firefox.png) | [png](captures/phone-390x844--compose/after-firefox.png) |
| phone-390x844 | messages | chromium | [png](captures/phone-390x844--messages/before-chromium.png) | [png](captures/phone-390x844--messages/after-chromium.png) |
| phone-390x844 | messages | firefox | [png](captures/phone-390x844--messages/before-firefox.png) | [png](captures/phone-390x844--messages/after-firefox.png) |
| phone-390x844 | profile | chromium | [png](captures/phone-390x844--profile/before-chromium.png) | [png](captures/phone-390x844--profile/after-chromium.png) |
| phone-390x844 | profile | firefox | [png](captures/phone-390x844--profile/before-firefox.png) | [png](captures/phone-390x844--profile/after-firefox.png) |
| phone-390x844 | boards | chromium | [png](captures/phone-390x844--boards/before-chromium.png) | [png](captures/phone-390x844--boards/after-chromium.png) |
| phone-390x844 | boards | firefox | [png](captures/phone-390x844--boards/before-firefox.png) | [png](captures/phone-390x844--boards/after-firefox.png) |
| phone-390x844 | tracker | chromium | [png](captures/phone-390x844--tracker/before-chromium.png) | [png](captures/phone-390x844--tracker/after-chromium.png) |
| phone-390x844 | tracker | firefox | [png](captures/phone-390x844--tracker/before-firefox.png) | [png](captures/phone-390x844--tracker/after-firefox.png) |
| phone-390x844 | settings | chromium | [png](captures/phone-390x844--settings/before-chromium.png) | [png](captures/phone-390x844--settings/after-chromium.png) |
| phone-390x844 | settings | firefox | [png](captures/phone-390x844--settings/before-firefox.png) | [png](captures/phone-390x844--settings/after-firefox.png) |
| phone-390x844 | activity | chromium | [png](captures/phone-390x844--activity/before-chromium.png) | [png](captures/phone-390x844--activity/after-chromium.png) |
| phone-390x844 | activity | firefox | [png](captures/phone-390x844--activity/before-firefox.png) | [png](captures/phone-390x844--activity/after-firefox.png) |
| edge-phone-599x900 | feed | chromium | [png](captures/edge-phone-599x900--feed/before-chromium.png) | [png](captures/edge-phone-599x900--feed/after-chromium.png) |
| edge-phone-599x900 | feed | firefox | [png](captures/edge-phone-599x900--feed/before-firefox.png) | [png](captures/edge-phone-599x900--feed/after-firefox.png) |
| phone-landscape-844x390 | feed | chromium | [png](captures/phone-landscape-844x390--feed/before-chromium.png) | [png](captures/phone-landscape-844x390--feed/after-chromium.png) |
| phone-landscape-844x390 | feed | firefox | [png](captures/phone-landscape-844x390--feed/before-firefox.png) | [png](captures/phone-landscape-844x390--feed/after-firefox.png) |

## Step notes recorded by the capture matrix (after)

### chromium: 19 entries with notes
- desktop-1280x800 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- desktop-1440x900 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- desktop-1440x900 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1440x900 / feed-keyboard-focus: 6 tabs from load
- desktop-1920x1080 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- desktop-1920x1080 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1920x1080 / feed-keyboard-focus: 6 tabs from load
- edge-desktop-1100x800 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- edge-desktop-1100x800 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- edge-desktop-1100x800 / feed-keyboard-focus: 6 tabs from load
- tablet-768x1024 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- tablet-820x1180 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- tablet-1024x768 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- tablet-1180x820 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- tablet-touch-1366x1024 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- edge-tablet-600x960 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- edge-tablet-1099x800 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- desktop-1280x800 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1280x800 / feed-keyboard-focus: 6 tabs from load
### firefox: 19 entries with notes
- desktop-1280x800 / explore:  console: Each child in a list should have a unique "key" prop.
- desktop-1440x900 / explore:  console: Each child in a list should have a unique "key" prop.
- desktop-1440x900 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1440x900 / feed-keyboard-focus: 6 tabs from load
- desktop-1920x1080 / explore:  console: Each child in a list should have a unique "key" prop.
- desktop-1920x1080 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1920x1080 / feed-keyboard-focus: 6 tabs from load
- edge-desktop-1100x800 / explore:  console: Each child in a list should have a unique "key" prop.
- edge-desktop-1100x800 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- edge-desktop-1100x800 / feed-keyboard-focus: 6 tabs from load
- desktop-1280x800 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1280x800 / feed-keyboard-focus: 6 tabs from load
- tablet-768x1024 / explore:  console: Each child in a list should have a unique "key" prop.
- tablet-820x1180 / explore:  console: Each child in a list should have a unique "key" prop.
- tablet-1024x768 / explore:  console: Each child in a list should have a unique "key" prop.
- tablet-1180x820 / explore:  console: Each child in a list should have a unique "key" prop.
- tablet-touch-1366x1024 / explore:  console: Each child in a list should have a unique "key" prop.
- edge-tablet-600x960 / explore:  console: Each child in a list should have a unique "key" prop.
- edge-tablet-1099x800 / explore:  console: Each child in a list should have a unique "key" prop.

## Step notes recorded by the capture matrix (before)

### chromium: 48 entries with notes
- desktop-1280x800 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- desktop-1280x800 / profile:  pageerror: u.startsWith is not a function
- desktop-1280x800 / profile-expanded: profileExpanded: locator.click: Timeout 4000ms exceeded.
- desktop-1280x800 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1280x800 / feed-keyboard-focus: 6 tabs from load
- desktop-1440x900 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- desktop-1440x900 / profile:  pageerror: u.startsWith is not a function
- desktop-1440x900 / profile-expanded: profileExpanded: locator.click: Timeout 4000ms exceeded.
- desktop-1440x900 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1440x900 / feed-keyboard-focus: 6 tabs from load
- desktop-1920x1080 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- desktop-1920x1080 / profile:  pageerror: u.startsWith is not a function
- desktop-1920x1080 / profile-expanded: profileExpanded: locator.click: Timeout 4000ms exceeded.
- desktop-1920x1080 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1920x1080 / feed-keyboard-focus: 6 tabs from load
- edge-desktop-1100x800 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- edge-desktop-1100x800 / profile:  pageerror: u.startsWith is not a function
- edge-desktop-1100x800 / profile-expanded: profileExpanded: locator.click: Timeout 4000ms exceeded.
- edge-desktop-1100x800 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- edge-desktop-1100x800 / feed-keyboard-focus: 6 tabs from load
- tablet-768x1024 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- tablet-768x1024 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- tablet-768x1024 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- tablet-768x1024 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- tablet-820x1180 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- tablet-820x1180 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- tablet-820x1180 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- tablet-820x1180 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- tablet-1024x768 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- tablet-1024x768 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- tablet-1024x768 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- tablet-1024x768 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- tablet-1180x820 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- tablet-1180x820 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- tablet-1180x820 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- tablet-1180x820 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- tablet-touch-1366x1024 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- tablet-touch-1366x1024 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- tablet-touch-1366x1024 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- tablet-touch-1366x1024 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- edge-tablet-600x960 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- edge-tablet-600x960 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- edge-tablet-600x960 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- edge-tablet-600x960 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- edge-tablet-1099x800 / explore:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.
- edge-tablet-1099x800 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- edge-tablet-1099x800 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- edge-tablet-1099x800 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
### firefox: 48 entries with notes
- desktop-1280x800 / explore:  console: Each child in a list should have a unique "key" prop.
- desktop-1280x800 / profile:  pageerror: u.startsWith is not a function
- desktop-1280x800 / profile-expanded: profileExpanded: locator.click: Timeout 4000ms exceeded.
- desktop-1280x800 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1280x800 / feed-keyboard-focus: 6 tabs from load
- desktop-1440x900 / explore:  console: Each child in a list should have a unique "key" prop.
- desktop-1440x900 / profile:  pageerror: u.startsWith is not a function
- desktop-1440x900 / profile-expanded: profileExpanded: locator.click: Timeout 4000ms exceeded.
- desktop-1440x900 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1440x900 / feed-keyboard-focus: 6 tabs from load
- desktop-1920x1080 / explore:  console: Each child in a list should have a unique "key" prop.
- desktop-1920x1080 / profile:  pageerror: u.startsWith is not a function
- desktop-1920x1080 / profile-expanded: profileExpanded: locator.click: Timeout 4000ms exceeded.
- desktop-1920x1080 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- desktop-1920x1080 / feed-keyboard-focus: 6 tabs from load
- edge-desktop-1100x800 / explore:  console: Each child in a list should have a unique "key" prop.
- edge-desktop-1100x800 / profile:  pageerror: u.startsWith is not a function
- edge-desktop-1100x800 / profile-expanded: profileExpanded: locator.click: Timeout 4000ms exceeded.
- edge-desktop-1100x800 / chat-room-entered: roomEnter: locator.click: Timeout 3000ms exceeded.
- edge-desktop-1100x800 / feed-keyboard-focus: 6 tabs from load
- tablet-768x1024 / explore:  console: Each child in a list should have a unique "key" prop.
- tablet-768x1024 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- tablet-768x1024 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- tablet-768x1024 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- tablet-820x1180 / explore:  console: Each child in a list should have a unique "key" prop.
- tablet-820x1180 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- tablet-820x1180 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- tablet-820x1180 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- tablet-1024x768 / explore:  console: Each child in a list should have a unique "key" prop.
- tablet-1024x768 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- tablet-1024x768 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- tablet-1024x768 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- tablet-1180x820 / explore:  console: Each child in a list should have a unique "key" prop.
- tablet-1180x820 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- tablet-1180x820 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- tablet-1180x820 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- tablet-touch-1366x1024 / explore:  console: Each child in a list should have a unique "key" prop.
- tablet-touch-1366x1024 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- tablet-touch-1366x1024 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- tablet-touch-1366x1024 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- edge-tablet-600x960 / explore:  console: Each child in a list should have a unique "key" prop.
- edge-tablet-600x960 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- edge-tablet-600x960 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- edge-tablet-600x960 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
- edge-tablet-1099x800 / explore:  console: Each child in a list should have a unique "key" prop.
- edge-tablet-1099x800 / profile: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function
- edge-tablet-1099x800 / profile-full: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed
- edge-tablet-1099x800 / composer-overlay: composer: locator.click: Timeout 4000ms exceeded.
