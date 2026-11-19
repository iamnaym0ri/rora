# Release 2.2.19k, laptop helper h2: account switch, Friends activity, profile pins, Report a bug / Send feedback (19 Nov 2026)

**Owner, 19 Nov** (`rora-coordinator\sweep\owner-message-2026-11-19.md`):
- "a feature i want to add and its called the account switch, exatly like instagrams … the profile section icon, replace it with the pfp of the user (dont increase its size …) … when the rora.profile title … is tapped, it will open a half overlay where the user can seamlessly switch accounts and if not accounts to switch they can log in … or creat new account, research instagram and refrence it … add a Up icon … small and centered on the y axis … transform animation … swiped down or closed with an x, each row will be the pfp of the account then the @username"
- "in the friends activity section … align them on the y axis … align the word inside the button and some of them show the workd preview remove it"
- "a new pin feature … (max of three pins) … in chronological order to the top of the verse post list … a pin icon as big as the verse name in height … one of the elipsis option per each verse post under profile posts controls"
- "the report a bug overlay under settings … outdated … catch it up in terms of wording atleast and selection, make it easy for the user to identify a bug … and same for the feedback overlay"
- Owner decision (19 Nov): with several accounts, all accounts get pushes, labelled per account (server work; nothing here contradicts it).

**Branch:** `laptop/2219k-h2` (worktree `C:\rw\2219k-h2`), on `98b0ee7e6`. Local commit only, not pushed.

## Status

| ID | Item | Status |
|---|---|---|
| J0 | Research Instagram's switcher and mirror it | **Done** (summary below) |
| J1 | Island's Profile icon becomes the account's picture, same size | **Fixed** (phones; see "owner's eye") |
| J2 | "Rora.Profile" title: small up chevron, press animation, opens the sheet | **Fixed** |
| J3 | Half sheet: swipe down / X, rows of picture + @username, tap switches | **Fixed (UI)**; switching to another account waits for the server (J5) |
| J4 | Add account → Rora log in or create account | **Fixed**, with today's single-account behaviour |
| J5 | Multi-account sessions | **Deferred to the server**; one client seam ready (`platform/accountSwitch.js`) |
| K1 | Friends activity row aligned on the y axis | **Fixed** |
| K2 | The chip's word centred on x and y | **Fixed** |
| K3 | Remove "Preview" from the chips | **Fixed** (cause below) |
| P2 | Pins first, newest post first among them | **Fixed** (client) |
| P3 | Pin icon beside the Verse name, as tall as the name | **Fixed** |
| P4 | Pin / Unpin in the post's ⋯; a 4th pin says "You can pin up to 3 posts." | **Fixed (UI)**; the pin request waits for the server (P1) |
| P1 | Pin data and routes | **Deferred to the server** (assumed contract below) |
| R1 | Report a bug: modern wording and choices | **Fixed** (Settings now opens the modern form) |
| R3 | Send feedback: the same | **Fixed** |
| R2 | Prove a real report arrives where the owner reads it | **Deferred** to the server and the owner's test send; the request is unit-tested here |

Nothing was verified on a device or in a browser (Playwright was off-limits for this run). Every visual item needs the A16 / iPhone recheck.

## J0. Instagram's account switcher, and what Rora mirrors

What Instagram does (sources at the end):
- **Entry:** tap your username (it carries a small chevron) at the top of your own profile. A long-press on the profile tab in the bottom bar opens the same list (Android, newer iPhones).
- **Bottom bar:** the profile tab is your current profile picture.
- **Sheet:** rises from the bottom with a grabber. One row per account signed in on the device: picture and username. The current account is marked (a filled check); other accounts show a red dot when they have notifications, and notifications name the account they are for.
- **Add account** (also "Add Instagram account") is the last row. It leads to a second choice: **Log into existing account** or **Create new account**.
- **Limit:** up to 5 accounts (Instagram Help Center).
- **Removing** an account is not in the switcher; it is Settings › Log out.

What Rora mirrors:
- The own profile's phone title "Rora.Profile" + a small up chevron is the entry (J2). It plays a short press dip; nothing moves with Reduce Motion.
- The island's Profile button is the account's picture (J1).
- `MobileBottomSheet`, Rora's own sheet, has the handle, swipe-down, X, glass and blur. Each row shows the picture (44px) and @username. The current account has a filled check; others an empty ring (Instagram's radio look in Rora's monochrome).
- "Add account" (a + circle) opens a second step in the same sheet: "Log in to an existing account" / "Create a new account", and a back link.
- Limit 5 (Add account is disabled at the limit). Tapping the current account closes the sheet.
- No Log out in the switcher (owner, 5 Oct: signing out stays in Settings).

Not mirrored, optional later: the long-press shortcut on the island picture, and per-account unread dots (they need the server's J6 data).

## J1–J4. Files and behaviour

- `rora-frontend/src/main/MainShell.jsx` (**legally bound**, display code only):
  - **Island (J1):** on a phone, the Profile item renders `<ProtectedImage className="main-dock-pfp" src={normalizeAvatarSource(user?.pfp)} />` in place of the `UserCircle2` icon. With no picture it is Rora's black default avatar (`/brand/default-avatar.png`), and a picture that fails falls back to it too (ProtectedImage's pfp fallback). Tablets and desktop keep the icon (phone UI freeze rule).
  - **Title (J2):** `accountSwitchTitle` is true only on your own profile, on a phone, signed in, and not on someone else's profile or the guest share page. It renders `<AccountSwitchTitle>`. The title-fit estimate (`--main-mobile-title-ems`) adds the chevron's 0.62em.
  - **Sheet:** mounts `<AccountSwitchSheet>`, and closes it if you leave your own profile.
- `rora-frontend/src/main/components/AccountSwitchSheet.jsx` (new): the title button and the sheet. The title button holds no `<span>`, because the phone title hides every span in its block (that span is the search placeholder). Failures are a 5-second toast (`showErrorToast`, id `account-switch`).
- `rora-frontend/src/main/components/accountSwitch.css` (new):
  - **J1 size.** The icon's box on a phone is 20px (`.main-shell-root.is-phone .main-dock-btn svg`). The circle it drew is lucide `circle-user-round`: radius 10 plus half the 2.15 stroke, in a 24 box. So the picture is `20 × 22.15 / 24` = **18.46px**, exactly the old circle, not the Verse Hub button's 46px. It is black while loading.
  - **J2 chevron:** 0.46em, at 0.78 opacity, with a 0.16em gap. It is centred on the line box, which here is the capitals' centre. I measured this from the bundled Pacifico font: units 1000, ascent 1303, descent 453 (USE_TYPO_METRICS), cap height 840. At line-height 1 the capitals run from 0.085em to 0.925em of the 1em box, centred at 0.505em.
- `rora-frontend/src/platform/accountSwitch.js` (new), the one client seam:
  - `listDeviceAccounts()`: the signed-in account only.
  - `switchAccount(id)`: the current account is a no-op; any other is refused (`unavailable`).
  - `startAddAccount('login'|'signup')`: navigates to `/login?account=add` or `/register?account=add`. Both screens ignore the parameter today, so Login and Register are untouched.
  - `removeAccount(id)`: refused (`unavailable`).
  - No sign-in, session, legal or age logic is touched.
- **Today's Add account**, said plainly in the sheet: "Signing in or creating an account here signs @user out on this device." That is what happens today: the server's login and register regenerate the session, and `Auth.jsx` treats it as an account change (clears the previous account's working copy, push owner). Backing out of the screen changes nothing. The line disappears once the listing says `multiAccount: true`.

**Assumed server contract for J5** (documented in `accountSwitch.js`; the coordinator wires it there and only there):
```
GET    /rora/main/auth/accounts          200 { accounts: [{ id, username, displayName, pfp, current, needsSignIn? }], limit: 5 }
POST   /rora/main/auth/accounts/switch   { accountId } → 200 { user }   (same `user` as /rora/main/me; adopted with Auth's
                                         setAuthedUser(user, "account-switch") so every gate re-applies)
                                         401/403 { code: "account_signed_out" } → sign in to it again
POST   /rora/main/login (and sign-up)    { …, addAccount: true }  keeps the device's other accounts (screens reached with ?account=add)
DELETE /rora/main/auth/accounts/:id      200 { accounts }
```
The sheet already handles `{ ok: true, switched: true }`: it closes and lands on `/app`.

## K1–K3. Friends activity

**Cause** (one rule, the same one 2.2.19c found in the Connections pill): `.main-profile-activity-card span { display: block; margin-top: 4px; … }` applies to every span in the card. It reached:
- **the row's dot**, a span. Its own `margin: 0` lost on specificity (0,1,0 vs 0,1,1), so the 4px top margin put it **2px below** the centre of "Online now | Showcase | #Messages";
- **the chip's Verse name**, NativeVerseTitle's span. It sat **2px low** in its pill. With "Preview " in front (a bare text node beside a block span) the chip broke onto **two lines**, "Preview" above the name.

**Fix**, in `rora-frontend/src/main/main.css` next to the original rules:
- `.profile-friends-activity-meta > .profile-friends-presence { display: block; margin: 0; }` (specificity 0,2,0).
- `.profile-friends-activity-copy .profile-activity-verse-chip > span { margin: 0; padding-block: 2px; }`: the pill keeps its height (the 4px is now 2px above and 2px below).
- `.profile-activity-verse-chip` is `inline-flex`, centred on both axes.
- Separators, text, size and colour are unchanged. The row's text is Sora, whose capitals centre within 0.3px of its line box, so nothing else was needed.

**"Preview": where it came from and why.**
- It was added in `008c56bf3` (9 Mar, "small chages"): for a `friend_created_verse` event the chip opens the Verse's **preview** (you are not a member of your friend's new Verse), and the label said so: `Preview ${verseLabel}`.
- `9ef9345f4` (20 Oct) split it into a "Preview " text node beside the native-font title span, which with the rule above wrapped it.

Now the chip shows only the Verse name (`FriendsActivityCard.jsx`), still opens the preview, and keeps "Preview <name>" as its `aria-label` for screen readers.

## P2–P4. Pins on the profile's Verse posts

This is not the desktop/iPad "pinned Verses" quick access. These pins order one profile's Verse posts for everyone who opens it.
- `rora-frontend/src/main/profileLibrary/profilePins.js` (new), the one data module:
  - reads `publication.pinnedAt` (also `pinnedAt`);
  - limit 3;
  - `setVersePostPinned(axios, verseId, pinned)`;
  - plain refusal messages.

  With no server support, every post reads as unpinned and the list keeps its order: no request is made on load and nothing errors.
- `profileVerseTimeline.js`: `buildProfileVerseTimeline(…, { isPinned })`.
  - Pinned posts lead, **newest post first among them**, the list's own order.
  - A pinned post shows its date beside the card ("Oct 3, 2026") instead of a date separator, so an older pin never heads the newer posts below it. The first unpinned post shows its own separator.
  - With no pins the output is unchanged; a test pins this.
- `ProfileVerseLibrary.jsx`:
  - **Pin / Unpin control:** "Pin" or "Unpin" is the first button under **Profile post controls** in each Verse post's ⋯ ("Verse post settings"), for the profile's owner only.
  - **Limit:** a 4th pin shows "You can pin up to 3 posts." as a 5-second error toast and sends nothing.
  - **Outcome:** success is Rora's confirmation ("Pinned" / "Unpinned"); a refusal is a 5-second toast.
  - **Display:** a pin changed here shows at once (local override over the payload).
  - **Stats:** the stats row is untouched (another worker owns stat arrangements).
- `VersePostPresentation.jsx` + `profileVerseLibrary.css`:
  - A pinned card shows a lucide `Pin` beside the Verse name (`role="img"`, "Pinned").
  - Its row takes the name's font size, so the pin is **1em = the name's size**. It sits on the first line when a long name wraps.
  - DM-shared Verse cards (no `pinned` prop) are unchanged.

**Assumed server contract for P1** (in `profilePins.js`):
```
Read   content.items[].publication.pinnedAt  (ISO, or null); pinned posts come in the first page whatever their age
Pin    PUT    /rora/main/profile/verses/:verseId/pin   200 { publication: { …, pinnedAt } }
       409 { code: "profile_pin_limit", limit: 3 }
Unpin  DELETE /rora/main/profile/verses/:verseId/pin   200 { publication: { …, pinnedAt: null } }
Owner only. A bare 404/405 (no route yet) shows "Pinning isn't available yet."
```

## R1 / R3. Report a bug and Send feedback

**Finding:** Settings › Support opened its **own older forms**:
- a free "Title";
- a ten-item category menu ("Integration failure", "Edge case", "Security issue" …);
- a typed "Affected area".

The phone menu and the desktop rail opened the guided forms. Settings now opens the same guided forms. `SettingsSupportSection.jsx` wraps its rows in `MainSupportProvider` (new `rail={false}`, so no desktop rail on Settings); the old Settings forms are gone.

The guided forms (`support/SupportPanels.jsx`, `supportConfig.js`):
- **"Where did it happen?"** One list by today's names replaces the Rora Main / Verse switch and its old area lists ("Navigation / top bar", "Verse landing" …): Joined Feed, Verse Hub, Inside a Verse, Creating a Verse, Command Panel, Messages, Calls, Profile, Overview, Notifications and inbox, Search, Sharing and links, Signing in or signing up, Settings, Somewhere else.
  - Inside a Verse and the Command Panel ask "What kind of Verse? (optional)".
  - The part decides `origin_architecture` (`verse` for those two, else `main`) and is the `affected_area` text.
- **"What went wrong?"** offers 11 choices: Something doesn't work · It looks wrong · It shows the wrong thing · Messages or calls aren't working · Notifications are off · I can't find or open something · It's slow or freezes · Something of mine is missing or changed · I can't get into my account (not offered inside a Verse) · Something private is showing · Something else.
- Then "What happened?", "Steps to make it happen again (optional)" (now visible, not hidden under "Add more detail"), "Could you keep going?" and "How often does it happen?", the context line, and **Send report**.
- **Feedback:**
  - "What's it about?" uses the same list, starting at "Rora in general"; when opened inside a Verse it names that Verse, as before.
  - Kinds: "An idea or request / Something I like / Something I don't like / How Rora feels to use / Something else".
  - "Your feedback", "How would you rate Rora?" ("Tap a star" / "4 out of 5"), Send feedback.
- **Shared:**
  - Captions read "Still needed: …" or "Ready to send.".
  - Subtitles and thank-yous are plain ("Tell us what went wrong and we'll look into it.", "Your report is in, and we'll look into it.").
  - What is missing, and a refused send, are **5-second Rora toasts** (`showErrorToast`, one id). The forms are `noValidate`, so the browser's own bubbles don't appear.

**Contract unchanged, no server change needed:**
- Same endpoints (`POST /rora/main/moderation/bug-report`, `/feedback`) and the same body fields.
- Every category value is one the server already accepts. The test imports `ALL_BUG_CATEGORIES` and `ALL_FEEDBACK_CATEGORIES` from `backend-logic/moderationArch/shared/contracts.js`.
- Values now used that the guided form never sent before: `dm_failure` (Level 2) and `security_vulnerability` (Level 1, routes to Root). Both are already in the admin portal's category list.
- No longer offered: `verse_behavior` (a Verse problem is now "Inside a Verse" + origin `verse`).
- The request building moved to `support/supportRequests.js` (new, pure), so it is tested without the screen.

**Sample bodies** (from the tests):
- Bug report:
  - title "Messages or calls aren't working · Calls";
  - description "…\n\nWhere: Calls\n\nImpact: …\n\nContext: …\n\nSteps to reproduce: …";
  - affected_area "Calls", origin `main`.
- Feedback: subject "Feedback · Rora in general · An idea or request · 4 stars", body "About: …\nKind: …\nRating: 4/5\n\n…".
- Every field stays within the server's limits.

## Tests

New (31, all pass):
- `src/platform/accountSwitch.test.mjs` (5)
- `src/main/contracts/accountSwitchShell.test.mjs` (6)
- `src/main/contracts/friendsActivityRow.test.mjs` (3)
- `src/main/contracts/profilePins.test.mjs` (8)
- `src/main/contracts/supportRequests.test.mjs` (9)

Existing:
- `node --test src/platform/*.test.mjs`: **748/748 pass**.
- `node --test src/main/contracts/*.test.mjs` + `tests/imac-2219/{feedbackCelebration,activityOverrides,comingSoonTiles}` + `tests/contracts/{sweep226Incorporation,verseEntryPresentation.seams}`: **501/504 pass**.
- The 3 failures are **pre-existing**: identical on a clean tree at `98b0ee7e6` with every change stashed.
  - `savedPostEnter` expects the saved strip's Enter that 2.2.19 item 15 removed.
  - `sweep226 S10 Feed read` and `verseEntryPresentation Preview …` fail the same way on the clean tree.

Lint: `npx eslint` on every changed file: **0 errors**, 1 pre-existing warning (`MainSupportContext.jsx` exports a hook beside components).

Build:
- **`npx vite build` stops at the legal guard:** `source_mismatch:rora-frontend/src/main/MainShell.jsx`, because MainShell.jsx is a bound file and its hash in `shared/legal/release.json` needs the usual re-record, which I did not touch.
- **The same build with only that guard plugin removed compiles** (exit 0, 20.6s). It ran from a scratch config outside the repo, which imports the repo's `vite.config.js` unchanged. The bundle contains `main-dock-pfp`, "Switch account", "You can pin up to 3 posts.", "Where did it happen?" and `account=add`.

## Legally bound files changed

- `rora-frontend/src/main/MainShell.jsx`: display code only (the island picture, the title button, mounting the sheet). No legal wording. Its hash in `shared/legal/release.json` needs re-recording before a release build.

Login and Register were **not** edited.

## Owner's eye

1. **The dock picture is phones only.** Tablets and desktop keep the icon (phone UI freeze: tablets stay as they are). Extending it is a one-line change in `MainShell.jsx` plus the CSS selector.
2. **Picture size:** 18.46px, the old icon's drawn circle, not its 20px box. If the owner means the box, change `22.15 / 24` to `1` in `accountSwitch.css`.
3. **The single-account note in the Add account step:** "Signing in or creating an account here signs @user out on this device." It is true until the server's multi-account work lands, and then it disappears.
4. **Feedback rating line:** the owner's earlier "rate rora please :)" became "Tap a star" / "N out of 5". It is easy to restore if he liked it.
5. **Pin order:** P2 assumed "newest post first among the pins". Newest-pin-first is a one-line change in `profileVerseTimeline.js`.
6. **The Report a bug form** now lists 11 kinds, including "Something private is showing" (`security_vulnerability`, a Level 1 category that routes to Root). That matches the old Settings form's "Security issue".

## Sources (J0)

- Instagram Help Center, add or switch accounts: https://help.instagram.com/iphone-app/1696686240613595
- How-To Geek, multiple Instagram accounts: https://www.howtogeek.com/758637/how-to-use-multiple-accounts-on-instagram/
- Gadget Hacks, account sheet and "Log Into Existing Account" / "Create New Account": https://smartphones.gadgethacks.com/how-to/use-multiple-instagram-accounts-same-phone-0168517
- itechguides, switcher labels and the 5-account limit: https://www.itechguides.com/how-to-switch-accounts-on-instagram-and-why-it-matters/
- TechCrunch, long-press the profile tab (Threads, the same pattern): https://techcrunch.com/2023/09/22/threads-adds-easy-profile-switching-to-its-mobile-apps
