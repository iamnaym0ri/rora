# 2.2.19p, laptop: Showcase double-tap star, full-width pictures, Look Into inputs (21 Nov 2026)

**Owner's asks (21 Nov):**
1. A double tap on a Showcase post in the Joined feed stars it, the way a double tap likes a post, with a clean star animation.
2. A Showcase card's picture in the Joined feed takes the card's full width (it filled about two thirds of a Cipher card); Aesthetic pictures always take full width too.
3. Messages › Look Into: the Reader and Showcase discussions' input sat too low (on the A16 under the navigation buttons, so a tap pressed Home; on the iPhone it clipped). Every input sits where the Rora Main channel's does.

**Base:** `main` `580e83d03` (2.2.19o + its receipt). **Branch:** `laptop/2219p-client`.

## What changed

| Ask | Cause | Change |
|---|---|---|
| 2. Full width | The picture well is a `<button>`. `.main-shell-root button { width: auto }` (specificity 0,1,1) outranked `.main-recipe-media { width: 100% }` (0,1,0), and a block button shrinks to its content, so the button took the picture file's own width. Pictures smaller than the card (235 and 236 px uploads) left a gap; larger ones hid the bug | `main.css`: `.main-shell-root .main-recipe-media { width: 100% }`. It covers every recipe card (Showcase, Atlas, Discovery) wherever it renders |
| 2. Full width, opened post | On a phone, an opened post's picture had `width: auto`, so a small upload showed at its own size between black bars | `main.css` (phone block): `.main-shell-root.is-phone .main-feed-post-overlay-media { width: 100% }`. The height cap and `object-fit: contain` stay, so a tall picture looks exactly as before |
| 1. Double-tap star | Showcase pictures only opened on tap | `RecipePacketCards.jsx`: `MediaWell` takes an optional `onDoubleTap` (the shared `useDoubleTapAction`, 240 ms, with the iMac's iOS dblclick guard). `ShowcaseWorkCard` turns it on only when the Joined feed passes `enableDoubleTapLike` (phone and tablet layouts) and the work has a star endpoint. Like the Joined feed's double-tap like (2.2.17 item 3), it **stars an unstarred work and never unstars**; it always plays the star. The call is the feed's own `togglePacketLike` (moves the star and count at once, refuses a second call in flight). The star button pops with it (`starSignal`). A single tap still opens the work, after the 240 ms a second tap may take; the desktop website is unchanged (no double tap there) |
| 1. Star animation | — | `starBurst.css`: the star turns in, settles with one small overshoot and holds, while a thin gold ring spreads from behind it and fades; it then lifts and fades. Transform and opacity only, 640 ms; nothing with reduced motion. The same burst plays for the star button |
| 1. iPhone hold | — | `main.css`: the double-tap picture has `touch-action: manipulation`; under `@supports (-webkit-touch-callout: none)` (iOS only) no selection and no callout (as the iMac's 2.2.19n G6 fix) |
| 3. Look Into input | The work discussion's composer (`.main-look-work-compose`, shared by Reader and Showcase) had a flat 10 px under it; the Rora Main channel's composer pads `max(var(--mobile-safe-bottom), 10px)`, and 8 px while the keyboard is up | `main.css` (phone thread block): the same padding and top border as the Rora Main composer, and 8 px with the keyboard up |

**Aesthetic Verse:** checked rather than changed. Its own feed, open post, Explore and You tiles are not under `.main-shell-root` and kept full width when each picture was swapped for a 40×40 one on the A16 (feed 6/6, open post 1/1, Explore 8/8, You 10/10). Aesthetic posts in the Joined feed use a `div` (`.main-media-single`) and also kept full width. The new rules cover any Showcase or recipe card wherever it appears.

## Checked on the A16 (test build, live API)
- **Build:** `C:\rw\2219p` (this branch's files), 2.2.19 (2219), release profile, freeze check skipped (phone files change). Entry **`index-BNmGT_IC.js`**, APK SHA-256 `A3209CF3…7B19308`. Installed in place at 04:01:51Z; the journal was the same before and after (1 message draft written at 00:49Z, the owner's; 0 actions; 1 Verse draft).
- **Full width:** "The team and i" (file 235×314) and "Testing testing" (236×190) now 347/347 px (were 235 and 236). With every Joined-feed picture swapped for a 40×40 one, the Showcase well stays 347 (was 40 on 2.2.19o); Main and Aesthetic tiles stay 347.
- **Double-tap star** ("The team and i", 0 stars), real double taps (`adb input tap` ×2, 41–49 ms apart):
  - first: one `POST …/feed/posts/#/like` 69 ms after the second touch → `{liked: true, likeCount: 1}`; button "Unstar work, 1 star"; no overlay opened; the star burst captured on screen;
  - second (starred): **no call**, still 1 star, the burst plays again. Frozen at 210 ms: the star at full size and the ring spreading; at 400 ms: the star settled, the ring faded;
  - restored with the star button: one call → `{liked: false, likeCount: 0}`. The work ends at 0, as found.
- **Single tap:** opens the work (no call).
- **Opened post** (single tap): the small work 341×456 (was 235×314 between bars); a wide work 341×228 and a square one 341×341 (unchanged); a tall work's picture is drawn exactly as before.
- **Look Into, Reader discussion:** the field moved from 780–822 px (under the navigation bar, which starts at 784) to **742–784**, padding 48 px = the safe area, the same as the Rora Main channel's composer (#start-here: footer padding 48 px, field 737–778). Tapped into it (typed nothing): the keyboard came up, the shell's keyboard state `open`, the composer 415–474 with 8 px under it, resting on the keyboard; window `scrollY` 0. Back closed the keyboard and the field returned to 742–784, empty.

## Tests
- **New:** `src/main/components/renderers/showcaseDoubleTap2219p.test.mjs` (5 tests: the well's optional double tap and hook order; Joined-feed-only, never unstars; the burst animates only transform and opacity; the width rules; the Look Into composer matches the Rora Main one).
- **Full frontend unit run:** 2,088 tests, 2,082 pass. Of the 6 failures, 1 was this new test (fixed; 5/5 now). **The other 5 fail on `main` without this change** (checked by setting this change aside): `accountSwitchShell` N7 (40%, now 50% since addendum 1) and N13/N14 ("+N New Notifications", now "+N New"), `UpcomingPolicy` (legal r13, now r16), `linkPreview`, `savedPostEnter`. Their expectations are older than the 2.2.19n addenda; nothing here touches them.
- **Type roles** (`checkMainType`): 1 problem (`--verse-font-aesthetics`), also on `main` without this change. **Theme contrast:** OK, 32 pairings.
- **Legal bindings:** 357 bound files checked, 0 problems.

## Found, not changed (owner's decision)
- **A tall Showcase work is cut off at the bottom in its opened view.** The view is a grid: the picture's row gets what is left after the title block (457 px on the A16), but the picture's own height cap ignores the title block (574 px), so the bottom of a tall work (here 117 px of a 736×1308 work) is hidden. It is the same on 2.2.19o: this change draws those pixels exactly as before. A CSS-only fit was tried on the phone and shrank wide and square works, so the fix needs the title block measured in code. Not in this change.

## Phone left
- A16 on this test build (`index-BNmGT_IC.js`), Joined feed, nothing open, keyboard down; the work's star back at 0; journal as found; lock released.
