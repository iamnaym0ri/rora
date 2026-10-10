# iOS update023 — all independent R4 pass-1 preparation complete

**Preparation PASS; iPhone physical acceptance NOT_RUN.** Owner remains occupied with Android and explicitly requested preparation only. No phone access, launch, app interaction, settings change, collector or production action occurred in this preparation. No further independent source/build work is required for this limited window.

## Source and accepted proof

Installed R`f68cfcbfa0cc1cd392928c4f02184bbca8de5451`, C`41d97a3a574d97d79fa651478e250cd389ee4be3`, combined frontend`6336fb88af7e7dfd6b99d4bfd94aca8ae9a3051f`, root`62fbfeed7dca34eb1b90fd0923f07b6536627c3a`, account28. Accepted install/preflight publication`8934e5f18f21e0f95bcf5f675ee364abad93b6e6` and source review`fbce96de8331ff0f16eb01a2b6d53b880cfb14d7` carry forward. No rebuild, replacement or baseline suite repeated.

## Finished independent work

- Traced actual inbox callbacks. Filter changes and sheet open/close are distinct from record mutations. MainShell.openInboxEvent explicitly calls acknowledgeInboxEvent: a row tap can mark an event read and is excluded. Sideways list gestures select adjacent filters, with32px edge guard and no wrap; the bottom gesture dismisses the sheet, not a record. Ordinary reads/lifecycle traffic may occur.
- Confirmed six real tabs: All, Unread, Requests, Content, Mentions, Social. Prepared one-action-at-a-time owner runbook, populated-row/missing-fixture handling, last-loaded versus actual-end distinction, enlarged system text evidence, VoiceOver speech/focus/activation observations, and original-setting restoration.
- Inspected unchanged native SceneDelegate.swift text-size path. RoraTextSize uses preferred body points divided by17, rounded/clamped85–200%, listens for UIContentSizeCategory changes, and applies inline webkitTextSizeAdjust with rora:text-scale. At100% inline adjustment is cleared. This is source evidence only; actual setting, applied scale and visible glyph growth must be measured on iPhone. Desktop rem enlargement is not used for acceptance.
- Finished one-shot readonly snapshot: six-filter selected state, glyph rectangles, center hit testing, ancestor clipping, sheet/list geometry, current scroll position, minimal fixture identity, footer metadata/control bounds, native applied text adjustment and active DOM element. No clicks, focus, scrolling, storage writes, network requests, listeners or persistent collector.
- Validated that observation tool in local desktop WebKit using synthetic fixtures: six-filter/glyph/identity observation, offscreen control detection and closed-sheet handling all PASS. DOM, focus, scroll, sentinel storage and event counters remain unchanged; no extra requests. This is tool validation only, not new Rora runtime or physical accessibility proof. Final script including text-scale fields was verified.
- Staged the existing readonly safe-boundary journal inspection and a case ledger with every physical case NOT_RUN. Existing account28/zero-pending evidence is historical; fresh clearance must occur after handoff. Snapshot events are synthetic IDs and cannot be confused with physical fixtures.

## Remaining dependency and scope

Only actual owner/device work remains for this pass: Android safe handoff, connected/unlocked iPhone, minimal safe check, ordinary and actual enlarged-system-text inbox interactions, real VoiceOver, fixture inspection and cleanup. No new permission for the already-authorized window is needed. Give one necessary physical action at a time.

Nested record-action activation stays pending; focus alone cannot certify it. Missing activity/conversation/invitation fixtures remain NOT_RUN. Android-only edit handler adds no iPhone keyboard rerun. Durability/removal/reselection, export, cold-offline/reconnect, measured scrolling/latest/Back/Jump and other unrun obligations remain queued under their own coordination. Preserve Photo312, Video323/event1928 and closed recovery/correlation proof; never replay0947aa67 or20dcb1ce. Main, production and Fable unchanged.

**No confirmed new product defect. No physical result claimed.** Stop independent preparation here rather than repeating suites or polling the phone.
