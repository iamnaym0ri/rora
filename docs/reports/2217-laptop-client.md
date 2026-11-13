# Release 2.2.17: the laptop's client work (A16), 13 Nov 2026

**What this covers.** The owner's 27-item list from their new-account walkthrough (`rora-coordinator\sweep\owner-list-2217.md`). It's a phone-freeze exception for these items.
- **Branch:** `laptop/2217-client` (worktree `C:\rw\c2217`), based on main `ece8ea92` (2.2.16b).
- **Who did what:**
  - the laptop: items 5, 6, 9, 13, 15, 17, 18, 19, 23 and 25, plus fixes found on the A16;
  - helper lane "interactions": items 3, 4, 8, 10 and 20 (`docs/reports/2217-interactions.md`);
  - helper lane "profile": items 7, 11, 12 and 14 (`docs/reports/2217-profile.md`);
  - the iMac: items 1, 2, 16, 21, 24 and 26, on `imac/2217-client` (merged here; see below);
  - the server: the backend items and the release (`rora-coordinator\sweep\brief-server-2217.md`).
- Nothing deployed and no variables set. Rooms are switched off in the client only.

## Items: status

| # | Owner's item (short) | Status | Where |
|---|---|---|---|
| 3 | Instant like, comment and save; liked-but-0; double-tap; animation (Aesthetic + Main) | Fixed. Main's comment count still updates on server confirmation (code shared with readers) | lane A |
| 4 | Comment avatars; TikTok and X share buttons | Share row fixed: on the A16 all six icons are 42×42 on one line. Avatars: **server** | lane A + A16 fix `cb524171` |
| 5 | Abrupt back; Pinterest-like pull down to the feed | Fixed: Back slides the post away, the returning post comes in from the left, and a pull down (on the picture too) closes the whole chain. Verified on the A16 | `d5f75f41`, `2b0cc9b4`, `cb524171` |
| 6 | "Can't reach Rora" too sensitive | Fixed: shows only when a /health check fails twice, 2.5 s apart (unit-tested; not forced on the device) | `6f41a85b` |
| 7 | Message from an Aesthetic profile fails; refresh spinner | Client fixed (reasons shown in place; Main's spinner). Cause on the **server**: Main's friends-only DM rule applied inside the Verse | lane B |
| 8 | Like, comment and save inside someone's profile; save-to-board sheet | Fixed (sheets, create a board inline, double-tap) | lane A |
| 9 | Random freezes, every tap ignored | Fixed: one shared, counted `inert` lock (14 overlay locks converted) and a counted scroll lock. A16: post, then comments, then Back: no inert left | `aa7e91aa` |
| 10 | Editing a comment creates a second one | Fixed: editing happens in the composer under "Editing your comment" | lane A |
| 11 | Aesthetic profile edit (banner, picture, username, name, bio) | Fixed client-side. A16 fix: the fields were empty because a new account's settings have no profile until the first save. Server notes in its brief | lane B + `8f19ae8c` |
| 12 | Tracker always gold, "forming" with a name, locked sections, livelier | Client fixed (aesthetic colour, "Leaning towards X", explained locks, motion). A16 fix: the hero was squashed to 35 px. Matching weakness is the **server's** | lane B + `2b0cc9b4` |
| 13, 23, 25 | Confirmations in the island, not the fixed toast | Fixed centrally in AppNoticeHost (app and phone website). Profile accept and decline now confirm too | `d6eae2e9` |
| 14 | Tag synced with the tracker; inbox notice on tracker updates | Tag fixed (one shared source). Inbox item rendered client-side; the **server** sends it | lane B |
| 15 | Post edit "Invalid request body" | Fixed client-side (no nulls); the server also relaxes the schema | `74e083f1` |
| 17 | No rooms in the Aesthetic Verse | Fixed: no picker or room list; a room link opens the DMs. A16: "Direct messages" only | `a72baa16` |
| 18 | Swipe back everywhere in the Aesthetic Verse | Fixed. A16: the edge swipe returns from the Tracker; Back on Activity, Boards and Settings returns to You | `cfb64ad7`, `2b0cc9b4`, `57fb8933` |
| 19 | Half overlays clipped (Showcase work comments); the three rules | Verse sheets mount at the Verse root (z 300 above the Verse's highest 40), with the background inert and the composer above the keyboard. Not seen on the A16 (this account has no Showcase): **owner test** | `2019be6c` |
| 20 | Blue line on tapped images; < > in the viewer; "can no longer send" | Line and arrows fixed (A16: no outline, no arrows, a right swipe closes). The comment refusal is the **server's** | lane A |
| 27 | Aesthetic scan | A16 scan of Feed, Explore, Messages, You, Tracker, Activity, Boards, Settings, Post and Composer: no squashed, clipped or off-screen elements left. Small targets: the tile author chip (24 px tall) and the vibe chips (26 px tall), as designed | `scan.js` |
| owner | @ on every feed tile's author tag | Fixed | `76e14d8e` |

## Found on the A16 and fixed (not on the list)
- **Android Back on a post did nothing.** Two presses were absorbed by the Aesthetic history guard's same-URL entry. The post now sits on the native back stack: one press.
- **Full routes had no back layer,** so the edge swipe never started there. Back from Activity also landed on the feed. Back and the swipe now run each page's own close.
- **The Command Panel freeze fingerprints `verseNav.jsx` intent handlers.** Item 17 changed OPEN_CHAT_ROOM and ENTER_CHAT_ROOM on purpose, so the record was regenerated (`7d040ec2`: 3 hashes, plus line numbers and body sizes).
  - `regenerate.mjs`'s entry check never matches on Windows. It was run through `buildAll()` instead.

## The iMac's branch, merged (`b21a7afc`)
- **Review.** `imac/2217-client` (`bde65253`) already contained this branch's head (`ffce032d`), so it was a fast-forward. Its report is `docs/reports/imac-2217-client-2026-11-13.md`.
- **Read and accepted:**
  - items 1 (sign in after a reset), 24 ("Return to login") and 26 (provider buttons together, remembered answer);
  - item 16 (Settings scroll; CSS only);
  - item 21 (the profile glass, and the picture watch keyed on the account; it never touches another person's profile).
- **The iMac found a bug of the laptop's:** `textPostRecovery.test.mjs` failed (`cleanPostMeta is not defined` in the source harness, from item 15), and its wait loop then spun forever, so `test:mobile` never finished. Fixed in `16e574a4`: the harness gets `cleanPostMeta`, and a submit that throws now fails the test. 43/43.
- **Changed by the laptop in `b21a7afc`:**
  - **Item 2:** the provider profile step showed the birthday fields while the server was still answering. They then vanished when the provider had supplied the birthday, so the page jumped. The step now shows "One moment…" until the answer, and submit waits for it. `RegisterComplete.jsx` binding re-recorded.
  - **Item 26 browser check:** the mocked answer is now 4 s, because the 1.5 s one landed mid-check on the laptop.
- **On the A16 (dev7, `b21a7afc`, versionCode 2217, installed in place):**
  - **Item 16:** Privacy scrolls in its scroller (495 px after one swipe; content 0), nothing is squashed, and the scan is clean.
  - **Item 21:** the top bar is `rgba(0,0,0,.08)` with `blur(5px) saturate(1.2)`, the buttons are clear, the picture is 96 px and the switcher is clear glass. The profile scan is clean (the only off-screen entries are the activity deck's hidden slides).
  - **Items 1, 2, 24 and 26** need a signed-out phone, so they are for the owner. The iMac covered them in WebKit.
- **One iMac observation, not a bug:** `/verse/aesthetics?surface=activity` on the feed comes from the Main Overview entry link (`main/utils/overviewEntry.js`). The query stays in the address, and the feed behaves normally. It was the same before 2.2.17.

## Legal bindings (re-recorded on the branch for dev builds; the server re-records at the release)
- **Re-recorded:** `axios.jsx`, `FeedSection.jsx`, `verseNav.jsx`, `AestheticPhonePostFocus.jsx` (three times) and `AestheticPhoneSettings.jsx`.
- **The iMac re-recorded** `ForgotPassword.jsx`, `Login.jsx`, `Register.jsx`, `RegisterComplete.jsx` and `SignupProgress.jsx`. The laptop re-recorded `RegisterComplete.jsx` again after the item 2 change.
- None of these changes touches legal copy.

## Tests
- **New node tests:**
  - backgroundInert 6, aestheticPostMeta 5, aestheticRooms 3, appNoticeRouting 5, outageConfirmation 6, overlayRoot 3, postFocusTransitions 2;
  - lane A 14+, lane B 21.
- **Passing:**
  - `focusContainment.contract`, `accessibility` and `mainPostDelete`: 21/21;
  - the Command Panel freeze: 9813/9813;
  - legal integrity: PASS;
  - eslint: 0 errors on every changed file.
- **Lanes' `npm run test:mobile`:** 647 and 653 passing, 0 failing.
- **The full `test:mobile` on the merged head `b21a7afc`:** 696 tests, 692 passed, 0 failed, 4 skipped. `test:account-state`: 418/418.
- **The iMac's browser checks** (`tests/imac-2217.config.ts`, Chromium on the laptop): 21/21 after the item 26 timing fix; item 2 also 5/5 in WebKit.

## For the owner to test (after the release; the A16 and iPhone run dev builds meanwhile)
- **Reactions** (Aesthetic feed, post and someone's profile): like, double-tap, save to a board, comment, edit a comment. Agents never react on real accounts.
- **Item 7:** follow someone, then Message (after the server's Verse DM rule).
- **Item 19:** a Showcase work's discussion sheet, typing with the keyboard up.
- **Confirmations in the island:** friend request send, accept and decline; any Settings change.
- **Item 6:** airplane mode for 5+ seconds shows "Can't reach Rora"; a brief blip shows nothing.
- **The iMac's sign-in items (signed out):**
  - item 26: every provider button appears at once;
  - item 24: "Return to login" on the confirm-link step;
  - item 2: a provider sign-up opens on "Make it yours", with the birthday there only when the provider didn't give one;
  - item 1: after a password reset, you're signed in.
- **Item 21:** change the Main profile picture; the new picture appears on its own once checked, without a refresh.
