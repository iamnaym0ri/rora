# 2.2.19z (client, #2700): follow the server's legal pair, not the bundled one (android report)

The owner's request #2700, 23 Nov 2026. Branch `android/refine`, pushed `[skip ci]`; rides 2.2.19z. No install, no
phone action, no production write.

**The problem (server #2698):** at 00:00 UTC on 2 Dec the scheduled job moves `legal_current_documents` from the
current pair (terms 2026-03-12, privacy 2026-09-05) to terms r11 + privacy r18. `currentLegal.js` baked
`catalog.current` into the bundle. After the switch, an old bundle would show the legal gate and submit the old ids:
409 `legal_version_stale`, in a loop. Sign-up and the birthday routes would refuse the same way.

## Status

| Item | State | Evidence |
|---|---|---|
| 1. Take the current pair from `GET /rora/main/legal/catalog` (`current`) | **Fixed** | `rora-frontend/src/pages/legal/currentLegal.js` (whole file) |
| 1a. `shownLegal` (legal gate, sign-up, OAuth completion) | **Fixed** | `src/Auth.jsx:439`, `src/pages/Register.jsx:758`, `src/pages/RegisterComplete.jsx:266` |
| 1b. `X-Rora-Privacy-Document` (both birthday routes) | **Fixed** | `src/pages/auth/screenBirthday.js:8-11`, `src/pages/auth/BirthdayCompletion.jsx:50-53` |
| 1c. The /terms and /privacy views (+ /legal/upcoming and the Upcoming tab) | **Fixed** | `src/pages/legal/CurrentPolicy.jsx:50-61`, `UpcomingPolicy.jsx:17-25`, `InfoPageFrame.jsx:18-19` |
| 1d. The history labels | **Fixed** | `src/pages/legal/LegalHistory.jsx:13-17,29` |
| 1e. The bundled pair only as the fallback | **Fixed** | `currentLegal.js:86-96` (an unanswered read keeps the bundled pair) |
| 2. Both sides of the switch, both bundle directions, no 409 loop, the right documents | **Proven** | §3: unit 15/15, the server's real code 6/6, real browser 4/4 |
| 3. Bindings, tests, eslint, push | **Done** | 11 bindings re-recorded, integrity PASS, eslint 0 errors |

## 1. What the client does now

`currentLegal.js` keeps one **selection**: the pair in force (`current`), the upcoming pair (`upcoming`), the server's
notice record with its date (`notice`), and the served documents this bundle lacks (`documents`).

- **The read** (`loadLegalSelection`, line 86): `GET /rora/main/legal/catalog` with `roraConnectionCheck`. A failed read is
  quiet and leaves the selection as it is, so the bundled pair is the fallback. One read serves every caller in flight,
  and once it has answered nothing reads again unless asked to.
- **`current`** = the server's `current`. **`upcoming`** = the server's `upcoming` ids (or the bundle's own if the server
  names none), and only when they differ from `current`. So after the switch nothing is upcoming. **`notice`** = the
  server's record for that pair, which carries `effectiveDate`.
- **A document the bundle doesn't carry** (`servedDocument`, line 25): for example r12/r19, if the owner approves the
  pending wording after 2.2.19z ships. It is taken from the served catalog only if all of these hold:
  - SHA-256 of its `contentText` equals its `sha256`;
  - its id is `kind:version:sha16`;
  - `content` parses from that same text and is readable.
  
  That is the content address the server's `validateShownLegal` checks, so what is shown is exactly what `shownLegal`
  names. A tampered document is refused, and the bundled pair stays.
- **Submissions:**
  - `readShownLegal(key)` waits for the selection, then returns `{ idempotencyKey, terms:{id,sha256}, privacy:{id,sha256} }`.
    The key order is unchanged.
  - `currentPrivacyDocumentId()` gives the birthday routes their header.
- **No loop:**
  - **The gate is shown** (`Auth.jsx:499-505`): it reads the pair at once, before Terms or Privacy is opened. When
    consent-status `requiredVersions` differ from the selection, it reads again, once per required pair. This covers
    Rora left open across 00:00 UTC.
  - **A `legal_version_stale` refusal** (`Auth.jsx:449-454`, `Register.jsx:785-787`, `RegisterComplete.jsx:295-297`, both
    birthday routes): Rora reads the pair again and uses a new idempotency key. The server recorded nothing, so the next
    Accept submits the new pair. At most one 409, then success.
- **The readers:**
  - /terms and /privacy show the selection's document: its version line, plus the upcoming sentence only while something
    is upcoming.
  - /legal/upcoming says "No update is pending." once the pair is selected.
  - The Upcoming tab follows the selection without reading the catalog itself (`read: false`).
  - The history labels "(current reader)" and "(upcoming, not in effect)" follow the selection. A served version the
    bundle lacks is listed with the rest.
  - Community guidelines take their rules from the selected Terms. That file is not bound; it is listed here so the
    reader isn't surprised.
- **The hold** (`legalSelectionPending`, line 117): applies from the bundled upcoming pair's effective date (2 Dec,
  00:00 UTC, the server's own boundary) until the first answer. During it, /terms, /privacy and /legal/upcoming show the
  page frame with "Loading the version in effect…" instead of a pair that may be superseded. There is no Accept panel
  during the hold, and the history labels are left out.
  - Before 2 Dec nothing changes: the bundled pair shows at once, exactly as today. See `before-privacy.png`, which is
    identical to the live page.
  - This is the only new text. Screenshot: `hold-privacy.png`.

## 2. The contract followed

Server report `docs/reports/refine-2219z-legal-activation-server-2026-11-23.md` §3 on `origin/server/refine`
(13d138782), and `legalConsentService.getPublicLegalCatalog` (6a99de077). The answer has these fields:
- `current`: the database pair, as a pair this build can present;
- `upcoming`: the notice record, or `null` once that pair is selected;
- `documents`: the server build's whole catalog;
- `interimNotices`.

The client uses the answer's `current` for `shownLegal`, the header, /terms, /privacy and the history labels, and falls
back to the bundled pair when the answer is unreadable.

## 3. Proof

### 3a. The server's real code (`docs/reports/refine-2219z-legal-pair-android-evidence/serverSwitchProof.mjs`)

**What the script extracts** from 13d138782:
- `shared/legal/{catalog.json,release.json,releaseGuard.mjs}`;
- `backend-logic/roraArch/contracts/legalCatalog.js`;
- `backend-logic/middlewares/legalReleaseBoundary.js`.

It **arms** the copied `release.json` as the arming release will: `activationAllowed` and all 14 requirements true.

**How each side is checked:**
- The catalog answer is built with the real `servedLegalPair` and `scheduledLegalPair`, at the dry run's job clocks
  (2026-12-01T23:59:35Z and 2026-12-02T00:00:36Z).
- Accept = the real `validateShownLegal`, plus `accept_legal_documents_v2`'s rule (the shown pair = the database pair).
- The birthday header goes through the real `legalReleaseBoundary`.
- The client is this branch's `currentLegal.js`.

Output: `serverSwitchProof.json`, **PASS**.

| Bundle | Side | Database = client current | Client upcoming | Accept attempts | Birthday header | The old bundled submission |
|---|---|---|---|---|---|---|
| 2.2.19z (old current, r11/r18 upcoming) | before | terms 2026-03-12 + privacy 2026-09-05 | r11 + r18 | 200 | passes | 200 |
| 2.2.19z (old current, r11/r18 upcoming) | after | terms r11 + privacy r18 | none | **200** | passes | **409 legal_version_stale** (the loop) |
| carrying r11/r18 as current | before | 2026-03-12 + 2026-09-05 | r11 + r18 | **200** | passes | **409** (the reverse) |
| carrying r11/r18 as current | after | r11 + r18 | none | 200 | passes | 200 |
| without r11/r18 | before | 2026-03-12 + 2026-09-05 | r11 + r18 (verified from the server) | 200 | passes | 200 |
| without r11/r18 | after | r11 + r18 (verified from the server) | none | **200** | passes | **409** |

Every combination records at the first Accept. The last column is the old behaviour, which would have looped.

### 3b. Unit tests (`rora-frontend/src/pages/legal/currentLegal2219z.test.mjs`, 15/15)

- **Each of the 3 bundles × before/after (6 tests):**
  - the selection = the database pair;
  - `shownLegal` = its ids and sha256;
  - the birthday header = its privacy id;
  - the first Accept is recorded;
  - before the switch, upcoming = r11/r18 with "take effect on 2026-12-02"; after it, none.
- The old behaviour for the record: the bundle's own pair after the switch gets 409, 409, 409.
- **Rora open across 00:00 UTC:** consent-status names r11/r18, the gate reads again, the first Accept is recorded.
  The same versions again read nothing.
- **Accept just as the pair switches:** exactly `[409, 200]`.
- **The catalog unreadable:**
  - the bundled pair is the fallback;
  - the next read follows the server again;
  - concurrent callers share one read.
- **A later revision only the server carries** (synthetic r12/r19 with valid hashes): it is shown and recorded. A
  tampered one is refused and the bundled pair stays.
- **The hold:** none before 2 Dec; from 2 Dec until the first answer; none once answered, or when the bundle has nothing
  upcoming.
- **Rendered views** (the real CurrentPolicy, UpcomingPolicy and LegalHistory on the real selection):
  - Before: /terms and /privacy show the old versions with "take effect on 2026-12-02". The history labels are
    "(current reader)" on the old pair and "(upcoming, not in effect)" on r11/r18.
  - After: "Version 2026-11-14.r11. Effective 2026-12-02." and "Version 2026-11-22.r18. Effective 2026-12-02.", every
    r11/r18 section in order. /legal/upcoming says "No update is pending." The labels move to r11/r18.
  - Hold: the frame shows, with no Accept panel and no labels.

### 3c. Real browser, phone viewport 384×832 (`rora-frontend/tests/visual/legal-pair-2219z.spec.ts`, 4/4)

Setup: the Vite dev server, the API mocked in the shapes above, and an accept route that applies the database rule.
1. **Before:**
   - the gate shows;
   - Privacy shows "Last updated 2026-09-05" and "take effect on 2026-12-02", with the Upcoming tab;
   - Accept is recorded at once (`[200 old pair]`).
2. **After** (clock 2026-12-02T00:01Z, this 2.2.19z bundle):
   - Terms shows "Version 2026-11-14.r11. Effective 2026-12-02." and there is no Upcoming tab;
   - Privacy shows r18;
   - Accept is recorded at once (`[200 r11/r18]`).
3. **The switch while open:**
   - Terms shows the old pair;
   - the database switches and Accept gets 409 with the error in place;
   - Terms now shows r11;
   - Accept again is recorded (`[409 old, 200 new]`). No loop.
4. **The hold:** from 2 Dec, with the catalog held back, Privacy shows "Loading the version in effect…" with no
   sections and no Accept panel. Once the catalog answers, it shows r18.

Screenshots: `before-privacy.png`, `after-terms.png`, `hold-privacy.png` in the evidence folder.

## 4. Tests and checks (exact commands)

- `node --test src/pages/legal/currentLegal2219z.test.mjs` (from `rora-frontend`): **15/15**.
- `node --test src/main/contracts/storeControls.test.mjs src/platform/accountSwitch2219n.test.mjs src/platform/refine2219zAndroid.test.mjs src/platform/release2216.test.mjs src/platform/signInOutcomes.test.mjs src/pages/legal/currentLegal2219z.test.mjs src/pages/legal/CurrentPolicy.test.mjs src/pages/legal/UpcomingPolicy.test.mjs`:
  **83/83**. These are the suites that load the changed files. CurrentPolicy/UpcomingPolicy are 12/12, with their
  harnesses moved to the new module shape and their assertions unchanged.
- `node docs/reports/refine-2219z-legal-pair-android-evidence/serverSwitchProof.mjs 13d138782` (repo root): **PASS 6/6**.
- `npx playwright test tests/visual/legal-pair-2219z.spec.ts` (dev server on 4173): **4/4**.
- `eslint` on every changed js/jsx/mjs: **0 errors**. There are 2 warnings, `react-refresh/only-export-components` in
  `CurrentPolicy.jsx:17,30`, on exports that existed before this change.
- **Bindings:** `node C:/rw/tmp-scripts/rebind.mjs <11 files>` re-recorded these:
  - `Auth.jsx`, `Register.jsx`, `RegisterComplete.jsx`;
  - `BirthdayCompletion.jsx`, `screenBirthday.js`;
  - `CurrentPolicy.jsx`, `InfoPageFrame.jsx`, `LegalHistory.jsx`, `UpcomingPolicy.jsx`, `currentLegal.js`,
    `upcomingLegal.js`.

  `assertLegalArtifactIntegrity({verifySources:true})`: **PASS**.
  `checkBindingsAtRef.mjs C:/rw/refine HEAD`: **355 bound files, 0 problems**.
- **Merge with `origin/server/refine` (13d138782):** `git merge-tree` is clean, with no conflicts. Bindings on the merged
  tree: **356 files, 0 problems**.
- **Compile:** a mobile release build (`vite.mobile.config.mjs`, release env, version 2.2.19 build 2219). It runs the
  legal binding check. Built in 18.6 s, entry `index-DhS6XUMK.js`. The output was deleted afterwards, and no APK was
  built.

## 5. Unresolved / for the release

- **It must ship before 2 Dec 00:00Z,** in the website and in the 2.2.19z phone builds.
  - Installed 2.2.19y phones (the test phones included) still carry the baked pair and will loop at the gate after the
    switch until they are updated. The server said the same in §3 of its report.
  - It is a phone change, so the phone freeze is re-recorded in the 2.2.19z release.
- **The server arms the switch** (release.json all 14 + `activationAllowed`) by 1 Dec. Unarmed, the database pair
  doesn't move, and the client keeps following it: the old pair. Nothing breaks either way.
- **New copy:** "Loading the version in effect…" shows only from 2 Dec until the first catalog answer. It is usually
  under a second, and at most the request timeout (12 s), after which the bundled pair shows.
- **The 409 message is the server's** ("…Reload and review the current versions."). Rora now re-reads the pair itself,
  so no reload is needed. I left the server-owned wording unchanged.
- **Unchanged:**
  - /terms and /privacy still make their separate interim-notices read (`useServedInterimNotices`), so there are two
    catalog reads per policy page, as before.
  - Community guidelines now read the catalog once per page load (about 545 KB gzipped), like the policy pages.
- **Not client:** the server's §3 point 3 (optional collection stays off after the switch until `catalog.json` is
  updated) is unaffected.

## Commits

- `26ce9cd7d` feat: the selection, the gate, sign-up, the birthday routes and the readers, with tests.
- `5b18660ab` chore: the 11 legal bindings re-recorded.
- The next commit: this report, the evidence folder and the browser spec.
