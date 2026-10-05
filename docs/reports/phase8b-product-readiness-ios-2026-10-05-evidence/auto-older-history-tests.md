# Auto-loading older DM history (owner request, 2026-10-05) — test record

Commit `8af46d8b57f3b5f498e922bbd26526414cc3da14` on `ios/dm-auto-older` (base Android head `7c71eb67`), shared Messages
code; for Android to merge into C1.

| Tier | Result |
| --- | --- |
| Contracts (`src/main/contracts/olderHistory.test.mjs`) | 6/6 |
| `test:account-state` / `test:mobile` | 192/192 / 156/156 |
| eslint (touched files) | clean |
| Playwright `tests/visual/messages-profile-return-history.spec.ts`, Chromium 145 | 7/7 |
| Same spec, WebKit 26 (desktop; no scroll anchoring: `CSS.supports('overflow-anchor','auto')` false; a bare prepend probe keeps scrollTop 300) | 7/7 |
| Negative control, WebKit, landing step disabled | the "stays where it was" test **fails**: scrollTop stays 300, the reader jumps from message 5164 to 5123 |
| Negative control, Chromium, landing step disabled | passes (native anchoring: 300 → 3875, 5164 kept) |
| Real iPhone (T1 test build, iOS 27; WebKit reports overflow-anchor support) | open asks nothing; 300 px from the top: note, then 80 rows in 926 ms with message 194 still at −5 px; page by page to the start (80 → 120 → 131), none asked after; `device/t1-autoolder-results.json` |

Notes
- An earlier version held the landed page with a zero hold distance; the Chromium run caught Android's count effect then
  pulling the reader 20 messages down. Fixed before commit (the hold now records the reader's distance from the bottom).
- A first negative control (restore disabled but the picture hold kept) still passed in WebKit because the rows'
  avatars finished loading inside the hold window and that path restored the anchor; the control above disables the
  whole landing step.
- Not changed: the inbox's own "Load more" footer (inbox items, not messages); `components/MessageView.jsx`, which has
  no importers (dead code with its own old button).
