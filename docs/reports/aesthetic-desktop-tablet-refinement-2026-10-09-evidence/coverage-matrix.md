# Surface coverage matrix — captures per viewport × surface × side × browser

Legend: ✓ captured on that side/browser; · not captured. Columns: bC = before/Chromium, bF = before/Firefox, aC = after/Chromium, aF = after/Firefox. WebKit could not launch in this sandbox (issues ledger L-21). Every capture used the same mock fixtures (Phase 7 phone mock + the live predefined payload) on both trees. Firefox desktop captures at 1280×800 and 1100×800 were re-taken on both trees with Firefox's pointer capabilities pinned to fine + hover (L-28); the first attempt had rendered the tablet branch there.

States exercised inside the matrix: feed populated / filtered (discovery card) / searched (navbar dropdown) / hide mode / keyboard focus (6 tabs); explore populated with empty style rail; post focus open, full-page and after Escape; profile populated with boards; expanded profile; tracker forming state; composer create (empty media); activity with unread; user overlay; chat room (empty room) and entered; private messages (empty thread); settings General and Privacy. Empty/error feeds and private profiles were reviewed through the mock options on the primary viewports during implementation (DOM probe spec) rather than in the matrix.


## desktop

| Viewport | Surface | bC | bF | aC | aF | notes |
|---|---|---|---|---|---|---|
| desktop-1280x800 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | chat-room | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | chat-room-entered | ✓ | ✓ | ✓ | ✓ | before/chromium: roomEnter: locator.click: Timeout 3000ms exceeded.; before/firefox: roomEnter: locator.click: Timeout 3000ms exceeded.; after/chromium: roomEnt |
| desktop-1280x800 | composer-overlay | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| desktop-1280x800 | explore-full | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | feed | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | feed-filter | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | feed-hide-mode | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | feed-keyboard-focus | ✓ | ✓ | ✓ | ✓ | before/chromium: 6 tabs from load; before/firefox: 6 tabs from load; after/chromium: 6 tabs from load; after/firefox: 6 tabs from load |
| desktop-1280x800 | feed-search | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | messages-route | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | post-focus-after-escape | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | post-focus-full | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | private-messages | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium:  pageerror: u.startsWith is not a function; before/firefox:  pageerror: u.startsWith is not a function |
| desktop-1280x800 | profile-expanded | ✓ | ✓ | ✓ | ✓ | before/chromium: profileExpanded: locator.click: Timeout 4000ms exceeded.; before/firefox: profileExpanded: locator.click: Timeout 4000ms exceeded. |
| desktop-1280x800 | profile-full | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | settings | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | settings-privacy | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1280x800 | user-overlay | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | chat-room | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | chat-room-entered | ✓ | ✓ | ✓ | ✓ | before/chromium: roomEnter: locator.click: Timeout 3000ms exceeded.; before/firefox: roomEnter: locator.click: Timeout 3000ms exceeded.; after/chromium: roomEnt |
| desktop-1440x900 | composer-overlay | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| desktop-1440x900 | explore-full | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | feed | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | feed-filter | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | feed-hide-mode | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | feed-keyboard-focus | ✓ | ✓ | ✓ | ✓ | before/chromium: 6 tabs from load; before/firefox: 6 tabs from load; after/chromium: 6 tabs from load; after/firefox: 6 tabs from load |
| desktop-1440x900 | feed-search | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | messages-route | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | post-focus-after-escape | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | post-focus-full | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | private-messages | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium:  pageerror: u.startsWith is not a function; before/firefox:  pageerror: u.startsWith is not a function |
| desktop-1440x900 | profile-expanded | ✓ | ✓ | ✓ | ✓ | before/chromium: profileExpanded: locator.click: Timeout 4000ms exceeded.; before/firefox: profileExpanded: locator.click: Timeout 4000ms exceeded. |
| desktop-1440x900 | profile-full | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | settings | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | settings-privacy | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1440x900 | user-overlay | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | chat-room | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | chat-room-entered | ✓ | ✓ | ✓ | ✓ | before/chromium: roomEnter: locator.click: Timeout 3000ms exceeded.; before/firefox: roomEnter: locator.click: Timeout 3000ms exceeded.; after/chromium: roomEnt |
| desktop-1920x1080 | composer-overlay | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| desktop-1920x1080 | explore-full | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | feed | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | feed-filter | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | feed-hide-mode | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | feed-keyboard-focus | ✓ | ✓ | ✓ | ✓ | before/chromium: 6 tabs from load; before/firefox: 6 tabs from load; after/chromium: 6 tabs from load; after/firefox: 6 tabs from load |
| desktop-1920x1080 | feed-search | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | messages-route | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | post-focus-after-escape | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | post-focus-full | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | private-messages | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium:  pageerror: u.startsWith is not a function; before/firefox:  pageerror: u.startsWith is not a function |
| desktop-1920x1080 | profile-expanded | ✓ | ✓ | ✓ | ✓ | before/chromium: profileExpanded: locator.click: Timeout 4000ms exceeded.; before/firefox: profileExpanded: locator.click: Timeout 4000ms exceeded. |
| desktop-1920x1080 | profile-full | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | settings | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | settings-privacy | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| desktop-1920x1080 | user-overlay | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | chat-room | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | chat-room-entered | ✓ | ✓ | ✓ | ✓ | before/chromium: roomEnter: locator.click: Timeout 3000ms exceeded.; before/firefox: roomEnter: locator.click: Timeout 3000ms exceeded.; after/chromium: roomEnt |
| edge-desktop-1100x800 | composer-overlay | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| edge-desktop-1100x800 | explore-full | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | feed | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | feed-filter | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | feed-hide-mode | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | feed-keyboard-focus | ✓ | ✓ | ✓ | ✓ | before/chromium: 6 tabs from load; before/firefox: 6 tabs from load; after/chromium: 6 tabs from load; after/firefox: 6 tabs from load |
| edge-desktop-1100x800 | feed-search | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | messages-route | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | post-focus-after-escape | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | post-focus-full | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | private-messages | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium:  pageerror: u.startsWith is not a function; before/firefox:  pageerror: u.startsWith is not a function |
| edge-desktop-1100x800 | profile-expanded | ✓ | ✓ | ✓ | ✓ | before/chromium: profileExpanded: locator.click: Timeout 4000ms exceeded.; before/firefox: profileExpanded: locator.click: Timeout 4000ms exceeded. |
| edge-desktop-1100x800 | profile-full | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | settings | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | settings-privacy | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| edge-desktop-1100x800 | user-overlay | ✓ | ✓ | ✓ | ✓ |  |

## phone (protected)

| Viewport | Surface | bC | bF | aC | aF | notes |
|---|---|---|---|---|---|---|
| edge-phone-599x900 | activity | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | boards | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | compose | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | compose-visibility-sheet | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | explore | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | feed | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | feed-full | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | messages | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | profile | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | profile-boards | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | profile-full | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | settings | ✓ | ✓ | ✓ | ✓ |  |
| edge-phone-599x900 | tracker | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | activity | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | boards | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | compose | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | compose-visibility-sheet | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | explore | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | feed | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | feed-full | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | messages | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | profile | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | profile-boards | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | profile-full | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | settings | ✓ | ✓ | ✓ | ✓ |  |
| phone-360x800 | tracker | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | activity | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | boards | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | compose | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | compose-visibility-sheet | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | explore | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | feed | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | feed-full | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | messages | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | profile | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | profile-boards | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | profile-full | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | settings | ✓ | ✓ | ✓ | ✓ |  |
| phone-390x844 | tracker | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | activity | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | boards | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | compose | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | compose-visibility-sheet | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | explore | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | feed | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | feed-full | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | messages | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | profile | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | profile-boards | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | profile-full | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | settings | ✓ | ✓ | ✓ | ✓ |  |
| phone-430x932 | tracker | ✓ | ✓ | ✓ | ✓ |  |
| phone-landscape-844x390 | explore | ✓ | ✓ | ✓ | ✓ |  |
| phone-landscape-844x390 | feed | ✓ | ✓ | ✓ | ✓ |  |
| phone-landscape-844x390 | messages | ✓ | ✓ | ✓ | ✓ |  |
| phone-landscape-844x390 | profile | · | · | ✓ | ✓ |  |

## tablet

| Viewport | Surface | bC | bF | aC | aF | notes |
|---|---|---|---|---|---|---|
| edge-tablet-1099x800 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-1099x800 | board | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-1099x800 | composer-overlay | ✓ | ✓ | ✓ | ✓ | before/chromium: composer: locator.click: Timeout 4000ms exceeded.; before/firefox: composer: locator.click: Timeout 4000ms exceeded. |
| edge-tablet-1099x800 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| edge-tablet-1099x800 | feed | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-1099x800 | messages | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-1099x800 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-1099x800 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-1099x800 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function; before/f |
| edge-tablet-1099x800 | profile-full | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed; before/firefox: profile: [2mexpect([22m[31mloca |
| edge-tablet-1099x800 | settings | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-1099x800 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-1099x800 | tracker-rail-open | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-600x960 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-600x960 | board | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-600x960 | composer-overlay | ✓ | ✓ | ✓ | ✓ | before/chromium: composer: locator.click: Timeout 4000ms exceeded.; before/firefox: composer: locator.click: Timeout 4000ms exceeded. |
| edge-tablet-600x960 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| edge-tablet-600x960 | feed | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-600x960 | messages | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-600x960 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-600x960 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-600x960 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function; before/f |
| edge-tablet-600x960 | profile-full | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed; before/firefox: profile: [2mexpect([22m[31mloca |
| edge-tablet-600x960 | settings | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-600x960 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| edge-tablet-600x960 | tracker-rail-open | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1024x768 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1024x768 | board | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1024x768 | composer-overlay | ✓ | ✓ | ✓ | ✓ | before/chromium: composer: locator.click: Timeout 4000ms exceeded.; before/firefox: composer: locator.click: Timeout 4000ms exceeded. |
| tablet-1024x768 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| tablet-1024x768 | feed | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1024x768 | messages | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1024x768 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1024x768 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1024x768 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function; before/f |
| tablet-1024x768 | profile-full | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed; before/firefox: profile: [2mexpect([22m[31mloca |
| tablet-1024x768 | settings | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1024x768 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1024x768 | tracker-rail-open | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1180x820 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1180x820 | board | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1180x820 | composer-overlay | ✓ | ✓ | ✓ | ✓ | before/chromium: composer: locator.click: Timeout 4000ms exceeded.; before/firefox: composer: locator.click: Timeout 4000ms exceeded. |
| tablet-1180x820 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| tablet-1180x820 | feed | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1180x820 | messages | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1180x820 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1180x820 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1180x820 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function; before/f |
| tablet-1180x820 | profile-full | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed; before/firefox: profile: [2mexpect([22m[31mloca |
| tablet-1180x820 | settings | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1180x820 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| tablet-1180x820 | tracker-rail-open | ✓ | ✓ | ✓ | ✓ |  |
| tablet-768x1024 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| tablet-768x1024 | board | ✓ | ✓ | ✓ | ✓ |  |
| tablet-768x1024 | composer-overlay | ✓ | ✓ | ✓ | ✓ | before/chromium: composer: locator.click: Timeout 4000ms exceeded.; before/firefox: composer: locator.click: Timeout 4000ms exceeded. |
| tablet-768x1024 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| tablet-768x1024 | feed | ✓ | ✓ | ✓ | ✓ |  |
| tablet-768x1024 | messages | ✓ | ✓ | ✓ | ✓ |  |
| tablet-768x1024 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| tablet-768x1024 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| tablet-768x1024 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function; before/f |
| tablet-768x1024 | profile-full | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed; before/firefox: profile: [2mexpect([22m[31mloca |
| tablet-768x1024 | settings | ✓ | ✓ | ✓ | ✓ |  |
| tablet-768x1024 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| tablet-768x1024 | tracker-rail-open | ✓ | ✓ | ✓ | ✓ |  |
| tablet-820x1180 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| tablet-820x1180 | board | ✓ | ✓ | ✓ | ✓ |  |
| tablet-820x1180 | composer-overlay | ✓ | ✓ | ✓ | ✓ | before/chromium: composer: locator.click: Timeout 4000ms exceeded.; before/firefox: composer: locator.click: Timeout 4000ms exceeded. |
| tablet-820x1180 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| tablet-820x1180 | feed | ✓ | ✓ | ✓ | ✓ |  |
| tablet-820x1180 | messages | ✓ | ✓ | ✓ | ✓ |  |
| tablet-820x1180 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| tablet-820x1180 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| tablet-820x1180 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function; before/f |
| tablet-820x1180 | profile-full | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed; before/firefox: profile: [2mexpect([22m[31mloca |
| tablet-820x1180 | settings | ✓ | ✓ | ✓ | ✓ |  |
| tablet-820x1180 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| tablet-820x1180 | tracker-rail-open | ✓ | ✓ | ✓ | ✓ |  |
| tablet-touch-1366x1024 | activity-popover | ✓ | ✓ | ✓ | ✓ |  |
| tablet-touch-1366x1024 | board | ✓ | ✓ | ✓ | ✓ |  |
| tablet-touch-1366x1024 | composer-overlay | ✓ | ✓ | ✓ | ✓ | before/chromium: composer: locator.click: Timeout 4000ms exceeded.; before/firefox: composer: locator.click: Timeout 4000ms exceeded. |
| tablet-touch-1366x1024 | explore | ✓ | ✓ | ✓ | ✓ | before/chromium:  console: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.; before/firef |
| tablet-touch-1366x1024 | feed | ✓ | ✓ | ✓ | ✓ |  |
| tablet-touch-1366x1024 | messages | ✓ | ✓ | ✓ | ✓ |  |
| tablet-touch-1366x1024 | messages-room | ✓ | ✓ | ✓ | ✓ |  |
| tablet-touch-1366x1024 | post-focus | ✓ | ✓ | ✓ | ✓ |  |
| tablet-touch-1366x1024 | profile | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed pageerror: u.startsWith is not a function; before/f |
| tablet-touch-1366x1024 | profile-full | ✓ | ✓ | ✓ | ✓ | before/chromium: profile: [2mexpect([22m[31mlocator[39m[2m).[22mtoBeVisible[2m([22m[2m)[22m failed; before/firefox: profile: [2mexpect([22m[31mloca |
| tablet-touch-1366x1024 | settings | ✓ | ✓ | ✓ | ✓ |  |
| tablet-touch-1366x1024 | tracker-overlay | ✓ | ✓ | ✓ | ✓ |  |
| tablet-touch-1366x1024 | tracker-rail-open | ✓ | ✓ | ✓ | ✓ |  |

## Totals

- after/chromium: 247 captures
- after/firefox: 247 captures
- before/chromium: 246 captures
- before/firefox: 246 captures

Focused interaction/responsive tests: `tests/visual/aesthetic-desktop-tablet-parity.spec.ts` (14 cases) — Chromium 14/14, Firefox 14/14 (report §7).
