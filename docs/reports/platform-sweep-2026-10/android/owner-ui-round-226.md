# Owner UI round (Android), the base of round 2.2.6

- **Branch:** `android/platform-sweep-225-ui` (worktree `C:/rw/ui225`), written by the coordinator at the owner's request on 7 Nov 2026.
- **Base:** `c9f16887`, which is live `868614a3` plus the migration-42 receipt.
- **Commits:**
  - `cf1939eb` round 1
  - `6066f0aa` tweaks 1
  - `6970c848` tweaks 2
  - `3da15acc` tweaks 3
  - `d89bcb63` tweaks 4, the island designs and the loaders
  - `9495f952` Verse name on the loading screen
  - `3a3ee8cb` the AI setup notice

**Owner check:** the owner checked builds 1 to 7 on the A16 (Galaxy) and **passed** the round on 7 Nov 2026. The last APK was `413D9412…`. The owner tests on the phones; agents don't.

## What changed

### Messages and the DM list
- DM rows: no card, a larger top-aligned picture, and no per-row unread count.
- Group rows show a member count with a Users icon. The group preview starts with `@username`.
- Groups without a picture use the default profile picture (`DEFAULT_PFP_URL`) in the list, the chat header and the call island.
- Unread counts are red everywhere, because `.main-unread-count` is no longer scoped to `.main-shell`, which never matched anything.
  - The DM tab shows the total number of new messages, and nothing when that is 0.
  - Look Into counts are red.
- **Chat header:**
  - a tight back arrow;
  - voice and video buttons in a pill: 44px tall, padding 5, a 30% white edge, buttons 36×34 with a 20% edge;
  - the info button matches the pill height;
  - long names step down at more than 14 and more than 19 characters.
- **Composer:** the send button sits inside the field (subtle green), and the field fills the row.
- **GIF sheet (phone):**
  - opens at 60% of the layout height and expands to 90%;
  - stays anchored to the keyboard with no gap (`--sheet-keyboard-max: .9` caps the height above the keyboard in `anchorSheetToKeyboard`);
  - loads the next page on scroll;
  - "Powered by GIPHY" sits inside the search field;
  - no footer on phone sheets.
- The group-create sheet uses the same keyboard fix.
- A full-view picture closes on a tap outside it, at 1× zoom (`useShowcaseFullZoom`).

### Message island (`main/messages/notifications/`)
- **No close button.** It dismisses by swiping up (36px or more), with Escape for keyboards. It slides in and out with translate3d plus opacity.
- **Shared items** read "Sent a work, post or video from {Verse}".
  - The server adds `verseName` to rebuilt shared Verse post cards (see server changes below).
  - Locked or unavailable items read "Shared a post".
- **Grouping** (`mainDmIslandView`):
  - 1 sender shows that message.
  - 2 senders: "A and B messaged".
  - 3 or more: "A, B and others messaged", with "N new messages".
  - Up to 3 stacked pictures, plus "+N" for the rest.
  - A grouped tap opens `/main/messages`; a single tap opens that thread.
- **Controller rewrite:** a swiped thread is never brought back, entries merge by thread, and identical states are not republished.
- People are named by `@username`.

### Calls
- **Call card states:** a made call (green); a missed call ("Missed call from @x" with "call now" on the line below); ringing ("is calling", join); waiting ("is in a call", join now). Left-aligned, links not underlined.
- **Notices:** call notices are a 2.5 s app toast, with no static banner. "Connected" is silent, and `callScreenNotice` filters CALL_QUIET and CALL_INFO.
- **Callee view:** the callee no longer sees End call before joining. Root cause: empty creator and sub-account ids compared equal; `sameId` now needs a non-empty id.
- **Incoming-call island:**
  - the caller's picture, then "@x is calling" or "@x is video calling", with three waving dots;
  - a shaking green pick-up button (#14c24f, 46px);
  - 80px tall, the same width as the message island;
  - swipe up to ignore: the vibration stops, but the call keeps ringing for others and can still be joined from the thread;
  - pick-up opens the thread and joins the call (with video for a video call).
- **Android native (`RoraDevicePlugin.java`):**
  - `setIncomingRing`: a repeating vibration only, for now, until the owner picks a Rora ringtone. Pattern {0,900,1100}, `USAGE_NOTIFICATION_RINGTONE`.
    - Skipped when the ringer is silent or Do Not Disturb filters interruptions.
    - Times out after 35 s. Stops on pause or destroy, and on answer or ignore from the island.
  - `AndroidManifest.xml` adds `VIBRATE`.
- **Call audio:** `setCallAudio` routes to the loudspeaker unless a headset or Bluetooth device is connected.
- **Camera:** permission is asked before video starts, and a plain message is shown when it is denied.
- **JS bridge:** `vc/lib/callDevice.js` has `setIncomingRing(active, {platform, device, maxMs})`. It is **Android only today**, and iOS needs the native counterparts.
- 751: an ended saved call no longer blocks the next call.

### Verses
- Feed star loader.
- **Verse entry loading screens** were redesigned per recipe (`verses/VerseEntryLoading.jsx` and `verse-entry-loading.css`):
  - a focus-in entrance and an accent glint on a fine line;
  - Reader, Showcase and Hub use their own near-black canvases; Aesthetic uses the vector Rora star.
  - The Verse **name** shows in the Verse's own font. Entries with a known `verseId` now read the resolve identity, without gating entry (`verseNav.jsx`).
- **Back never leaves a Verse.** The popstate deep-link exception was removed, and there is a native back floor via the Navigation API.
  - In the Reader, the swipe-back dismiss layer steps to the Verse pages instead of `history.back()`, matching Showcase and Aesthetic.
- 474: work-attached files are read through Resource Core `getResource`.
- 475: a text-only focus has no "Media unavailable" hero.
- **Create a Verse:** the AI setup info button moved to the header, on the right of the title. Its notice was rewritten in plain language: why OpenAI, how Assemble works, and what OpenAI does and doesn't receive.

## Server changes in this branch (for the server role to review and own)
- `mainController.js`: `GET /calls/incoming` (requireAuth, rate limit `call-incoming` 60/30).
- `services/callService.js`:
  - `getIncomingCalls` returns the ringing calls the caller may join, under membership, contact and minor gates, with `video`.
  - `createCall` logs a `call_media` call event for a new video call.
- `schemas/createCallSchema.js`: `video: z.boolean().optional()`.
- `services/mainPostAccess.js`: the shared Verse post card carries `verseName` (`compiled_payload.name`).
- **Open check before deploy:** confirm that `call_events.event_type` accepts `'call_media'`, with no CHECK or enum refusal. If it doesn't, "is video calling" falls back to "is calling".

## Legal bindings
These were refreshed in `shared/legal/release.json` (357 entries, `activationAllowed` false):
- the 6 in round 1;
- then `callService.js`, `VerseGenerateFlow.jsx` and `verseNav.jsx`.

## Verification so far
- `eslint` is clean on every touched file.
- `tests/unit/mainDmIsland.test.mjs` 18/18 (5 new); Verse entry tests 25/25.
- **Builds:** `build:mobile` (Command Panel 9813/9813), `cap sync android` and `assembleDebug` passed for builds 1 to 7, each installed in place on the A16.
- **Not run yet:** the full suites. The test phase runs them all.
  - **Known:** `docs/reports/platform-sweep-2026-10/android/evidence/release225-entry/browser.cjs` line 15 still asserts the old ✦ glyph. It should check `.vej-art svg.vej-star`.

## Left for the iPhone (round 2.2.6)
- There are no iOS native changes in this branch yet.
- The iPhone needs native counterparts of `setIncomingRing` and `setCallAudio`, and camera and microphone permission for calls (Info.plist strings and the WKWebView media-capture permission).
- PS-UX-IOS-750 (safe-area clipping of Close) is still open.
