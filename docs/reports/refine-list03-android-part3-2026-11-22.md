# Refinement list 03, android part 3: second-account walkthrough items (22 Nov 2026)

Request #2556. The definitions are in `rora-coordinator/sweep/2219n-task-list.md` (N6, N11–N15). Device: the A16, signed in as 28, with the device's second account as it is. Build `index-BzcrfEbY.js` (list 03 part 2 test build), unchanged this turn.

**Hard limits kept:**
- 28 was never logged out, and the other account was neither removed nor switched to.
- No account was created and no sign-up was submitted.
- No block. Nothing was sent.

**No code change this turn.** No client defect was found in my files; the one defect seen is server-side and already fixed on `server/refine` (below).

## Results

| Item | Result | Evidence |
|---|---|---|
| **N6** Messages badge, "+99" cap | **partial** | See N6 below. |
| **N12** title chevron and dot | **PASS** (numbers for the owner's eye) | See N12 below. |
| **N13** inbox count, "+N New" live with baseline reset | **PASS** for the count and the reset; live arrival not observed | See N13 below. |
| **N14** "• N New Messages" | **PASS** | See N14 below. |
| **N11** create route and add to switcher | **partial** (route and tests; no real creation, by the limit) | See N11 below. |
| **N15** logout switches, or goes to Log in | **unit only** | See N15 below. |

**N6:** the Messages dock badge.
- **Real unread from 30 → 28:** couldn't be produced this turn. No sign-in for 30 exists on this laptop for the web or Playwright, and the app on the A16 is 28. The inbox shows 0 unread now, so the badge is hidden at 0.
- **Real unread observed earlier:** on 22 Nov, about 20:27 UTC (list 03 part 1), the server's five fixture messages from 30 showed the dock badge "5" and "Direct messages 5". I opened them and they were read; the server unsent them as 30 (#2554).
- **Cap, on the A16 with the `unread-summary` answer mocked in-page:**
  - 7 → "7", aria "Messages, 7 unread";
  - 150 → "+99" (data-length 3, fits the circle), aria "Messages, 150 unread";
  - real 0 → no badge.
  - The badge is a 15×15 px circle in accent red rgb(255,79,115), 2.5 px past the button's right edge and 2.3 px above its top.

**N12:** the title chevron and dot (Rora.Profile).
- **Chevron:** 19.2 px box, 3.2 stroke (2.56 px drawn). Ink about 12.2×7.4 px with the stroke, the same width as the title's "e" (12 px ink) and 61% of its height.
- **Position:** its centre sits 2.2 px above the e's ink centre, 2.1 px after the title.
- **Red dot:** shown (the other account has unread). 6.2 px, rgb(255,79,115), 1 px right of the chevron, its centre level with the chevron's; aria "…, another account has something new".

**N13:** the inbox count and "+N New".
- **Count:** the other account's row shows the inbox icon and a red "64".
- **Baseline:** closing the sheet stored the shown counts [12, 64]. With the stored baseline lowered by 3 (a local value only), reopening showed "+3 New". Closing stored 64 again, and the next reopen showed no "+N".
- **Live:** no new notification arrived for the other account during the turn, so live arrival is covered by the unit test (`accountSwitch2219n` "3; close; one arrives: 4 and +1; another while open: 5 and +2").
- **Label:** the label is "+N New" since the owner's 2.2.19n addendum (was "+N New Notification(s)").

**N14:** under the other account's handle, "• New Message" (one) in white rgb(255,255,255) with a red rgb(255,79,115) dot. The plural form is unit-tested. "Until read" needs that account's messages read, which needs a switch (excluded).

**N11:** the create route and the switcher.
- **On the A16:** switcher → "Create or log into existing account" → `/login?account=add` (a back control "Back to @…", Create account link) → `/register?account=add` ("Create your account": email, password, confirm, with the back control). Back returned to Log in and then to the Profile.
- **Why it stops at step 1:** step 1's submit (`signup/start`) emails a code, and the final submit is step 3 (`complete-profile`), so the route can't go further without sending email or creating an account.
- **Tests:** `accountSwitch2219n` N11 (deviceLink notices) and N10/N11 (add-account flow through Log in and providers) pass. The server's S3 contract test "B signs up through the normal sign-up: the list shows both, and switching works both ways" is `backend-logic/tests/release2219nAccounts.test.mjs:209`. It runs on vitest in the server's tree, not mine.

**N15:** two signed-in test accounts aren't available in a browser here (no sign-ins on this laptop), so no browser run. Unit tests cover it:
- `accountSwitch2219n` "N15: the logout answer is read in one place…";
- "N15: Settings asks for the switch; a switch is adopted…, and only no switch goes to Log in";
- the server's S2 tests (`release2219nAccounts.test.mjs:136`).

## Seen, not mine
- **Dock picture:** the A16's dock profile button shows the "L03" test picture from list 03 part 1, while the header shows the restored original. Cause: `/me` serves the session's copy of the user. The server fixed it in `df01217a8` (`server/refine`, "/me and the session copy serve the current picture and names"), and it ships with the release. After that, the dock should show the original picture on its own.
- **Current account's row:** it has no inbox count; its count is on the inbox button (12). That matches 2.2.19n ("each other account shows…"). The owner's text says "each account", so the coordinator may want to confirm.

## Tests
- `node --test src/platform/accountSwitch2219n.test.mjs src/platform/accountSwitch.test.mjs src/platform/addAccountNav2219n.test.mjs`: 37/37.

## Evidence
Screenshots are kept locally (they show handles), in `C:\rw\tmp-scripts\`:
- `n12-title.png` (the chevron and dot);
- `n13-open1.png`, `n13-open2.png` ("+3 New");
- `n6-7.png`, `n6-150.png` ("+99");
- `n11-login.png`, `n11-create.png`.
