# 2.2.19n: the laptop's app work (20 Nov 2026)

**What this is:** the app side of the owner's 20 Nov list (N1–N26, saved in `rora-coordinator/sweep/owner-message-2026-11-20.md`).
- **Branch:** `laptop/2219n-client` = **`04c6ea58c`**, on `main` `e5da78c2`, pushed with `[skip ci]`.
- **Helpers:** two helper sessions wrote parts of it:
  - **H1:** the DM menu, N6 and N16–N21; their report is `docs/reports/2219n-laptop-h1-client.md`;
  - **H2:** the account switch, N7–N15.
- **Server side:** `rora-coordinator/sweep/brief-server-2219n.md` (S1–S10) and `brief-server-2219n-addendum-1.md`.

## Status per item
**Key:**
- **Done:** done in the app and checked.
- **Done, needs S-x:** done in the app, but it only works fully once the server ships that brief item.
- **Server:** nothing for the app to do.
- **Owner:** needs a second account or a sign-in, so only the owner's walkthrough can show it.

| Item | What | Status | Checked how |
|---|---|---|---|
| N1 | Verse overlay double tap on the iPhone | Done (iOS fix: `touch-action: manipulation` on the picture and like area) | A16: style computed as `manipulation`; Android double tap unchanged. **The iPhone check is the iMac's.** |
| N2 | Reader views count on open and on any interaction, at once | Done. The instant +1 needs S6's `viewerViewed` | A16, live API: Joined feed › a Reader work: 0 → 1 at once; `POST /verses/posts/5241/view` answered 200 |
| N3 | One set of numbers per post (feed ↔ Verse); Copy link counts | Done, needs S7 for the exact `shareCount` | Unit tests. The live route already counts a `verse-post` share. A share was not tapped on the A16 (it can't be undone); it's on the iMac's list |
| N4 | Joined cards missing their heroes | Server (S8: `getJoinedMemberships` leaves out the hero fields) | Root cause read in the server code |
| N5 | Dock picture fills its button | Done | A16: picture 41×41 in a 42×42 button |
| N6 | Messages badge on the dock, "+99" | Done, needs S5 (`messageCount`) | A16: hidden at 0 unread. "+99" and the count are unit-tested |
| N7 | Account sheet at 40% height | Done | A16: 333 of 832 px = 40% |
| N8 | Transparent rows, bigger picture, Montserrat @username | Done | A16: screenshot; handle font `Montserrat` |
| N9 | "Create or log into existing account" goes straight to Log in | Done | A16: tap › `/login?account=add` |
| N10 | The back arrow stays through the auth pages | Done | A16: Log in › Create an account › Log in all keep the arrow; the arrow returns to `/profile/rora` |
| N11 | A new account is added to the switcher | Done, needs S3 (`intent=add_account`, `deviceLink`) | Unit tests. **Owner** |
| N12 | Title chevron bigger, bolder, aligned, with a red dot | Done | A16: screenshot. The red dot needs a second account with unread (**Owner**) |
| N13–N14 | Per-account "+N New Notification(s)" and "• N New Messages" | Done, needs S1 | Unit tests. **Owner** |
| N15 | Logout switches to another account | Done, needs S2 | Unit tests. **Owner** |
| N16 | DM header ⋮ menu: Close DM, Block, Mute, Report | Done | A16: the menu sits under ⋮; Block and Report are red |
| N17 | Close DM confirmation, centred | Done | A16: opened and closed without confirming |
| N18 | Block confirmation, centred | Done | A16: opened and closed without confirming |
| N19 | Mute durations, muted icon | Done, needs S4 | A16: picker opened and closed. Mute itself needs S4 (until then: "Mute isn't available yet") |
| N20 | Report, centred | Done (existing form) | A16: opened and closed without sending |
| N21 | Toasts for each action | Done | Unit tests (texts) |
| N22 | Profile double tap: like and unlike | Done | A16, real touch via DevTools: like 0 → 1 with the heart pop, then a second double tap 1 → 0 (restored) |
| N23 | Verse link preview: hero, name bottom left | Done (render page). The logo is S9 | `link-preview-render.spec.ts` 31/31 |
| N24 | Profile link preview centred on its banner | Done (render page). The logo is S9 | same spec |
| N25 | Logo with no black box on every preview | Server (S9, `logoBadge`) | n/a |
| N26 | Verse info sheet in plain sentences, one template per recipe | Done, needs S10 (`recipe_key` names the recipe) | A16: Cipher's sheet, after two fixes (below) |

## Fixed after the A16 run (commits `911bb11cf`, `bbd20e247`)
1. **The info sheet called every user-made Verse "An Aesthetic Verse".**
   - **Cause:** the guide fell back to `template_key`, and every user-made Verse is built on `aesthetic_club`.
   - **Fix:** only the payload's `recipe_key` (S10), or the built-in Aesthetic Verse, names a recipe. Otherwise the sheet says "A Verse".
2. **The sheet showed the owner's setup rows as facts** ("Ready Launch state", "Command Panel Owner setup").
   - **Fix:** only rows whose value is a number are shown.
3. **A failed view call left its early +1 on screen.**
   - **Fix:** it now takes the +1 back.
   - **Also:** a null `viewCount` or `shareCount` in an answer is read as "no answer", not 0.
4. **An outside share the server reports as not counted** (`tracked: false`, which will be the 10-minute dedupe) takes back its +1.

## After the server's contract (section 1, `f9f0fdc1c`, reviewed 17:10Z)
- **Field names:** every name in S1–S10 matches the client, so no rename was needed.
- **One fix (`04c6ea58c`):**
  - A mute 404 with `thread_not_found` (the caller is not in the conversation) now says "This conversation isn't available anymore", not "Mute isn't available yet".
  - Other mute failures show the server's `userMessage` first.
- **Checks on `04c6ea58c`:**
  - `npm run test:mobile`: 860 tests, 856 pass, 0 fail, 4 skipped;
  - ESLint on the changed files: 0 errors;
  - `vite build`: OK;
  - bindings: "357 bound files checked, 0 problem(s)".

## Checks on `bbd20e247`
- **Unit tests:** `npm run test:mobile` 859 tests: 855 pass, 0 fail, 4 skipped. New suites:
  - `postStatsLink2219n` (5);
  - `versePreviewGuide2219n` (4);
  - `doubleTapLikeLayer2219n` (2);
  - `accountSwitch2219n`;
  - `conversationActions2219n`.
- **Playwright:**
  - `tests/visual/link-preview-render.spec.ts`: 31/31.
  - `mobile-messages-phase3.spec.ts`: 16 of 20. The 4 failures already failed on the base commit (H1's report lists them).
- **Lint, build and bindings:**
  - ESLint on every changed file: 0 errors.
  - `vite build`: OK.
  - `shared/legal/release.json`: re-recorded; "357 bound files checked, 0 problem(s)". No legal wording changed.
- **Pre-existing failures, unchanged** (they fail on the base commit too): `pexelsAsPosts228` ("canEngage is not defined") and `sweep226Incorporation` S10.

## The A16 (test builds, then put back)
- **Test builds:** each was a test build of this branch (`-SkipFreezeCheck`), installed in place.
- **What was tapped:** every overlay was opened and closed without confirming.
- **The only writes:**
  - the N22 like, then unlike (net 0);
  - two Reader views (each person counts once per work).
- **Afterwards:**
  - The 2.2.19m release build was rebuilt from `release/2.2.19m` with `main`'s freeze record (freeze check PASS).
  - It is byte-identical to the original (SHA-256 `E1F2CEC5…`) and was installed in place.
  - The phone was left on `/profile/rora` with nothing open and drafts at 7/0/1, as found.

## Open
- **Server:** S1–S10 (brief and addendum). Several app items finish only with those fields, as marked above.
- **iMac:** the thorough iPhone checklist is `rora-coordinator/sweep/brief-imac-2219n-release.md`. It is for after the server's release.
- **Owner walkthrough:**
  - the second-account items (N11–N15);
  - a message badge with real unread messages (N6).

## Addendum 1 (20 Nov, owner's follow-ups): `laptop/2219n-a1-client` = `49424bcc0`, on `main` `f00284f5f`
| Ask | Done | Checked on the A16 (test build `index-wUzMB4F2.js`, live API) |
|---|---|---|
| Swipe right to go back while adding an account: Create account › Log in › the profile; refine the transitions | One step of history per swipe, arrow or Back key (`addAccountBackStep`); the swipe follows the finger and commits at a third of the width or on a flick; slides in from the right forward and from the left back; Log in ↔ Create account step back to each other instead of piling up | Real swipes (`adb input swipe`): Create account (idx 3) › Log in (2) › Profile (1). The "Log in" link on Create account went to idx 2, not 4. Vertical scroll, a short slow drag and a swipe from the Email field all stayed. Arrow: Create account › Log in. Back key: Log in › Profile. Every slide recorded through `Element.animate` |
| The sheet 10% of the screen taller | 50% | 416 / 832 = 0.500 |
| Title "{displayName}'s Accounts" in Rora Main's name type | `accountsSheetTitle`, `--main-font-name` (Montserrat) | "rora's Accounts", Montserrat 700 |
| The plus matches the pictures; every picture has a thin 10% white ring | All 56px black circles with a 1px `rgba(255,255,255,.1)` ring; plus glyph 22 → 19 px | Both 56×56 with the ring; glyph 19 px |
| The add row always at the bottom of the sheet | The body is a column; the add row takes the space above it | Add row bottom 772 = body bottom 772 |
| No show-password button on Create account's Confirm password | `SignupPasswordField revealable={false}` | Only "Show password" remains; both inputs 151×44 |

- **Tests:**
  - `test:mobile`: 868 tests, 864 pass, 0 fail, 4 skipped;
  - new: `addAccountNav2219n` (8);
  - two N10 tests updated for the step-by-step way back.
- **Lint and build:** ESLint 0 errors; `vite build` OK.
- **Bindings:** `Login.jsx`, `Register.jsx` and `SignupPasswordField.jsx` re-recorded: "357 bound files checked, 0 problem(s)".
- **The A16:** left on the addendum test build so the owner can try it. On `/profile/rora`, drafts 7/0/1, lock released.
- **The iPhone:** `rora-coordinator/sweep/brief-imac-2219n-addendum-1.md`. The iMac merges this branch and checks H1–H9.

## Addendum 2 (20 Nov): badges, rings and "+N New": `000aa1451`
| Ask | Done | Checked on the A16 (test build `index-DBZuD_-c.js`, live API) |
|---|---|---|
| The sheet's unread count next to the inbox icon: truly circular, smaller than the icon | A 13px circle; the number is scaled inside it (`data-length` 2 → .84, 3 → .6), because Android's WebView draws no text under 8px | The real other account's "10": 13×13 circle, about 2.1px clear on each side |
| "New message(s)" lighter | Weight 500 | Weight 500 |
| The dock's Messages count: higher and further right, circular, smaller; still circular in double digits; "+99" never touches the edge | A 15×15 circle at the icon's top right; the number scales inside (`fit`), "+99" at .66 | Real "1"; samples "12" and "+99", each about 2px clear |
| A thin 10% white ring on every dock button | `border-color: rgba(255,255,255,.1)`; the active button stays pink | Feed, Messages, Verse Hub, Overview 0.1 white; Profile pink |
| "+(n) New Notification(s)" → "+(n) New" | `newNotificationsLabel` | "+1 New" |

## Addendum 3 (20 Nov): unsent drafts kept per account: `9b508d99f`, `c82dec55c`
- **What changed:**
  - A switch of account erases nothing; each account sees only its own unsent work.
  - Leaving an account with none next (Log out, an ended session, a missing account) erases that account's work only.
  - An emptied comment box keeps no blank draft.
- **Why:** the owner's 7 journal drafts went to 0 when they added and switched accounts on the A16. The old code erased everything on any change of account.
- **The A16:** a typed, unsent comment survived a real switch to the other account and back; emptied, its row was removed; nothing was posted.
- **Tests:** `recovery.test.mjs` and `failedSendsPersist.test.mjs` updated (a send cut off by a switch stays `pending` with its id); journal specs 24/24. `Auth.jsx` re-recorded (comment only).

## The iMac's fixes, checked on Android (21:35–21:47Z)
The branch was fast-forwarded to `imac/2219n-release` `7bb5727de` (one line of history). Test build: entry **`index-EL2Ki03w.js`**, the same as the iPhone's test build 2. `test:mobile` 877 tests, 873 pass, 0 fail, 4 skipped (Windows). Bindings: 357 checked, 0 problems.

| iMac fix | Before (old build `index-DBZuD_-c.js`) | After (`index-EL2Ki03w.js`) |
|---|---|---|
| N1/N22: the iPhone's late `dblclick` ran the double tap twice | **Not on Android.** A real double tap (adb, touches 80 ms apart) on the overlay picture logged no `dblclick` at all. One `POST …/like` each way: liked 0→1, then 1→0 | Overlay: one call each way (0→1→0). Profile's first Verse card: one call each way (0→1→0). Android never sends the `dblclick`, so the new guard has nothing to drop |
| N26: "Sign in to Rora" to a signed-in viewer of an invite-only Verse | **Also on Android.** The Order (invite only, not a member): "Sign in to Rora to join and take part." | The Order: "This Verse is invite only. Ask to join, and its owner decides." Cipher (public, not a member): "Anyone can join. Tap Join to take part." A Verse rora is in: "You are a member. Tap Enter to jump back in." |
| G6: a long press selects text (iOS) | 1 s hold on the overlay picture: no selection, no menu, no like change | The same. `CSS.supports('-webkit-touch-callout','none')` is false and `user-select` stays `auto`: the rule never applies on Android |
| H6: the shell stays scrolled after stepping back with the keyboard up (iOS) | n/a (Android's keyboard lies over the page; the window never scrolls) | Keyboard up on Log in, then a real swipe: Profile at the top, `scrollY` 0, shell 0–832, dock 728–770. With Back: the first press closes the keyboard, the second lands the same. Cold start, then all five tabs: `scrollY` 0, no sideways overflow |

- **Not run live:** a feed tile's double tap (it would leave a like to undo, and the touch path it uses is unchanged), and the signed-out website's sentence (covered by the iMac's unit case).
- **The A16 after:** test build `index-EL2Ki03w.js`, `/profile/rora`, nothing open; journal 0/0, Verse draft 1; every like back where it started; lock released.

## Two owner-rule fixes from the iMac's notes: `cb5a66f4f`
- **Error pills last 5 s:** `failRora` (41 callers) closed after 4 s, against the owner's 17 Nov rule (errors are Rora toasts that close after 5 s). It now uses `ERROR_TOAST_MS`. Confirmations are not errors and keep 2.4 s. The iMac brief's "about 5 s" for the mute confirmations was the laptop's mistake; the iMac's 2.4 s readings are correct.
- **The DM ⋮ menu is pure black:** `#0b0b0d` → `#000`, keeping its 10% white border.
- **Checks:** new `errorPill2219n.test.mjs` (2); `test:mobile` 879 tests, 875 pass, 0 fail, 4 skipped; ESLint clean; bindings 357, 0 problems.
- **The A16** (test build `index-CkM-QKbL.js`): the shipped bundle has the error pill at `5e3` ms and confirmations at `2400`; the `.main-chat-menu` rule reads `rgb(0, 0, 0)`. Left on `/profile/rora`, nothing open, journal 0/0, Verse draft 1, lock released.
- **Answers to the iMac's other notes:**
  - **N13:** yes, "+N New" counts only notifications since the sheet was last closed. An account with one old notification shows its inbox count and no "+1".
  - **The add-account arrow under the status bar while the iPhone's keyboard is up:** known (the floating-arrow item), not in this release.
