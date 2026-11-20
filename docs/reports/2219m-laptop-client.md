# Release 2.2.19m: laptop fixes (20 Nov 2026)

**Owner, 20 Nov:** "fix the two bugs". These are the two older issues the iMac found during the 2.2.19l iPhone check (`docs/reports/imac-2219l-release-2026-11-20.md` sections 4.3 and 5).

**Branch:** `laptop/2219m-client`, from `main` `9a87f55a` (2.2.19l). One client fix and one server fix, with no migration and no change to legal wording.

| Bug | Status | Fix |
|---|---|---|
| **1. A 1 px strip under the Verse overlay's picture** (iPhone) | **Fixed** (client) | `src/mobile/mobileExperience.css`: `.rora-sr-only { margin: -1px !important }`. |
| **2. "enter" events from a Joined-feed card's Enter answered 400** | **Fixed** (server) | `backend-logic/roraArch/services/verseEventService.js` `recordEvent`. |

## 1. A 1 px strip under full-height layers
- **Cause:** `.main-shell-root p { margin: 0 }` (`main.css:179`) overrode the screen-reader utility's `margin: -1px`.
  - The support live region (`MainSupportContext.jsx:309`, a `<p class="rora-sr-only" role="status">`, since 2.2.19) therefore reached 1 px past the shell's bottom.
  - The shell (overflow hidden) could then be scrolled 1 px, which lifted every full-height layer by 1 px.
  - The 2.2.19l overlay, whose picture runs to the screen's bottom, made it visible.
- **Fix:** the utility's margin is `!important`, as its `position` already is. The utility is meant to take no space anywhere.
- **Test:** `tests/visual/mobile-batch2-quality.spec.ts` "the Verse overlay is the picture…" now also checks that the shell has no spare scroll and that the picture ends on the viewport's last row.
  - Before the fix: `reached 1, spare 1`, failed.
  - After: passes, as does `mobile-verses-phase4` "verse detail sheet opens and closes".
- **`npm run test:mobile`:** 802 / 0 / 4.

## 2. A feed card's Enter into a user-made Verse is recorded again
- **Seen on the iPhone:** `POST /rora/main/verses/event` answered **400** at each entry from a Joined-feed card's Enter: Showcase Verse 329 and Reader Verse 331.
- **Cause:**
  - `FeedSection` sends the Verse's id and slug but no `isPredefined`, since the Joined packet carries none.
  - `looksLikeSelfVerseEvent` was therefore false, so `recordEvent` took the predefined path, and `getVerseMetadata(<key>)` threw "Unknown verse".
  - The route turns that into a 400.
  - The entries were never recorded: no event log, user and global stats, or tag weights.
- **Fix:**
  - When the hint is missing and an id is given, `recordEvent` reads the Verse's row and lets its `is_predefined` decide.
  - The user-made path reuses that row, so it is one read, not two.
  - An id alone never means user-made: the Aesthetic Verse has id 1 and is predefined.
  - An explicit hint is trusted as before, with no read. An unknown id changes nothing (the predefined gate still refuses an unknown key).
- **Privacy:** no new data is collected. The same "enter" event is already recorded from the Verse Hub, under the current policy.
- **Legal:** `verseEventService.js` re-recorded in `shared/legal/release.json`. 357 bound files checked, 0 problems.
- **Tests:**
  - `backend-logic/tests/release2219mFeedEnterEvents.test.mjs` (4, the real `recordEvent` and instance-context rules) covers:
    - a feed Enter into a user-made Verse is recorded and never asks the predefined registry;
    - the Aesthetic Verse keeps the predefined path;
    - an explicit hint skips the read;
    - an unknown id is still refused.

    On the old code the first fails with "Unknown verse: wonders".
  - With the Verse-event suites: 9 files, **194 passed**.

## Release
- **Phone release:** the CSS changes web-phone code, so a new freeze record, a website deploy, and both phones.
- **Plus an API deploy** for the event fix.
- **No migration.** Server brief: `rora-coordinator\sweep\brief-server-2219m.md`.
