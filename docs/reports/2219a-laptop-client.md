# Release 2.2.19a, the laptop's client fixes (14 Nov 2026)

**Base:** `origin/main` `f63cbab9` (= tag `release/2.2.19` `b32d9f6a` + phone-freeze record + grant receipt). **Branch:** `laptop/2219a-client`.

**Why a follow-up:** two client faults in 2.2.19, both found after the tag.

## Fixed

| # | Fault | Found by | Fix |
|---|---|---|---|
| 1 | **The tracker's pull to refresh empties People and For You** until the tracker is reopened. | iMac, 2.2.19 release smoke on the iPhone (an account whose core is formed). | The pull is now the forced read (see below). |
| 2 | **A refused feedback or bug report shows a general hint, not the server's field message.** The 2.2.19 API names the field, e.g. "Keep the subject to 200 characters or fewer."; the app replaced every 400 with "Some of that is too long or incomplete…". | Laptop, delta review of the server's 2.2.19 push (item 20). | `feedbackSendError` shows the server's message for a `validation_error`. An older API's "Invalid request body", and any other 400, keep the hint. |

### 1. The tracker's pull (2.2.19 item 2)
- **Cause:** `AestheticPhoneTracker` passed `load({ force: true, post: true })` to the pull. That sends `POST /verses/aesthetic/tracker/refresh`, whose answer has the snapshot but no `details`. `readTrackerResponse` then replaces the tracker, so `details` (People's core matches, For You's creators, boards and posts) went null.
- **Not new in 2.2.19:** the 2.2.18 refresh button made the same call. The A16 test account didn't show it because its People and For You are locked until its core forms.
- **Fix:** the pull calls `load({ force: true })`, the read that "Try again" already makes: `GET /verses/aesthetic/tracker?detail=1&forceRefresh=1`.
- **Server side** (read, not changed):
  - `getAestheticTracker` with `forceRefresh` calls `ensureTrackerSnapshot`, which calls `refreshAestheticTrackerSnapshot({ force: true })`. That is the same recompute the POST runs; the `reason` differs, and it is only logged.
  - It then builds `details` at the requested level, in one answer.
  - Neither route is rate-limited.
- **Failure behaviour:**
  - A recompute that fails answers the saved snapshot with `source: refresh_failed_fallback`. `readTrackerResponse` marks that stale and says "The latest signals could not be refreshed. Showing saved signals."
  - A network or HTTP error still shows "Could not refresh tracker. Try again."
- **Files:** `rora-frontend/src/verses/aestheticPhone/AestheticPhoneTracker.jsx` (one line and a comment). The hook keeps its `post` option, which nothing uses now (smallest diff).

### 2. Field messages (2.2.19 item 20)
- **File:** `rora-frontend/src/main/support/feedbackCelebration.js`. Both forms use it: the menu's feedback and bug report, and Settings › Support.
- **Ordinary sends are untouched:** the app's limits equal the server's, so a 400 only happens with an unusual request.

## Checks
- **New tests:** `src/platform/aestheticTracker2219a.test.mjs`, 4 tests. They run the real callbacks through `tests/contracts/cpSourceHarness.mjs`:
  - the pull asks for `{ force: true }`;
  - the forced read sends `detail=1` and `forceRefresh=1` and keeps the details;
  - the POST path loses them, which is why the sections emptied;
  - a failed recompute is reported.
  - Run against `release/2.2.19` (`CP_TEST_SOURCE_REF=b32d9f6a`), the pull test **fails**, as it should.
- **`tests/imac-2219/feedbackCelebration.test.mjs`:** 7/7, including the new field-message case.
- **`npm run test:mobile`:** 730 tests, 726 pass, 0 fail, 4 skipped.
- **`tests/contracts/sweep225Tracker.test.mjs`:** 43/43.
- **ESLint** on the changed files: clean.
- **Legal bindings:** none of the changed files is bound.
- **A16:** see the receipt below.

## Deferred and not changed
- `GET /verses/outreach-drafts/capability` answers 404 on the live API (iMac finding 2). This is by design: the operator-only outreach routes sit behind `whenEnabled`, and with the feature off they fall through to Express's 404. The app reads a failure as "off". Not changed.
- The iMac's 2.2.19 report names its test account by user id. The iMac will redact that in its next push.

## A16 receipt (test build, 14 Nov 2026, 22:28–22:34Z)
- **Build:** from `4c9a80b8` as 2.2.19 (2219), with the release profile and `-SkipFreezeCheck`. The branch differs from the 2.2.19 freeze record by design; the server records 2.2.19a.
  - Bundle `index-DhcQSQHi.js`, APK SHA-256 `6192503C6A6CAB249D0184E16B7793E975A2F9F07DD9487D25F1CA031B3F37D0`.
  - The ignored `android/app/google-services.json` was copied into the new worktree. The first build attempt failed without it.
- **Install:** in place (`adb install -r`), over the 2.2.19 release build `A9745D42…`. First install 2026-10-01 13:54:26 kept.
- **Pull check** (test account, live 2.2.19 API, read-only):
  - An in-page observer recorded the tracker's requests and the shape of their answers, never their values.
  - One pull made exactly one request: `GET /verses/aesthetic/tracker?verseType=aesthetics&verseId=1&timezone=…&detail=1&forceRefresh=1`, **200**, `source: fresh`, `stale: false`.
  - Its `tracker` carried `status`, `summary`, `snapshot` and **`details`** (`version`, `generatedAt`, `timezone`, `status`, `sectionAvailability`, `sections`, `social`, `recommendations`).
  - No POST, and no "couldn't refresh". The section tabs were the same before and after.
  - This account's People and For You are locked until its core forms (5 of 150 interactions earlier today), so the filled lists are the iMac's check on a formed account.
- **Left as found:**
  - Rora was force-stopped and relaunched, which drops the in-memory observer. That is the same restart the install makes.
  - It's back on Main › Messages, with no dialog and no `[inert]`. Lock released.
  - Nothing was sent, liked, saved, followed or changed.
- **The A16 now runs this test build**, not the 2.2.19 release build. Rebuild from `release/2.2.19a` once it's tagged.
