# Round 2.2.8 — Pexels post actions, awaiting the final server fold

Task `android-incorporate-server`, execution `android-mw8iwjiy-m2944`, input #2305 (`e6407e49-a678-4113-bc67-93e8d3784d7c`). This is a contract-request checkpoint, not the final client-source or a release receipt.

Implemented on the managed `android/platform-sweep-226` branch in `C:/rw/main-b4`. Fetched exact server `7aff4fd2d266b57e9ccf953d9ac18d20fe514174` and incorporated it once at `5799636e1502dd280e3eca4d8fafe259a1c91718`. The contract `pexels-as-posts-2026-11-09.1` and its handler fixtures are source inputs; no deployment of that contract is claimed. Backend, admin, iOS and both lockfiles still equal the server source.

The owner-supplied `C:/rw/fix227-out/PS-FUNC-WEB-497.patch` applied cleanly with `git am`, producing `b4989150b249f035a8d727f6a6a6678a938792d7` after a message-only `[skip ci]` amendment. Patch SHA-256: `58a7189729e1d202e3b0993a3226f7e56c6a36bec7750af48beaa5dd21efec20`. Original provenance is commit `2da7a2c2fe3c40bb354ac66e2ed07ad789b33e31` on R1813399e, tree6578073d, already on both phones according to the owner/iMac handoff. That original commit object is unavailable in this checkout, so this report proves the supplied patch application, not independent original-tree equality. Its two binding changes were part of the explicitly requested patch. No other legal binding was edited here.

## Implemented, not yet released

- **PS-FUNC-WEB-497:** imported staged-post recovery distinguishes old, confirmed-unconsumed stages from in-flight/unknown/consumed operations; retains the draft and the explicit recovery exit. Six imported tests pass as part of the full source suite. No device operation or saved action replay this turn.
- **PS-FUNC-WEB-498:** Aesthetic phone feed and focus recognize numeric posts even when obsolete top-level seed flags remain. A held legacy `seed:<uuid>` resolves through `/verses/feed/item`; the normal feed does not issue materialization requests. Duplicate legacy entries share one resolution per page. Failed/malformed resolution exposes no post actions. Numeric `postId` carried by a legacy row is supported. Hidden feed exclusions contain only numeric IDs.
- Likes and unlikes use `/verses/posts/:postId/like`, preserving authoritative `liked_by_me` and counts, including carried likes and zero-count acknowledgements. The one-way seed-event like branches are removed. Comments use the existing post comments controller; board save/unsave use the existing board routes. Feed comment, save and More controls open the corresponding focus sheet through a whitelisted `initialSheet` in the existing phone-only navigation arm. Return paths, history/scroll state and desktop navigation remain unchanged.
- Curated post reporting uses the existing standard post-report dialog and `/rora/main/moderation/report`, with numeric post subject, Verse origin/type and the **reporter's** persona. Ordinary post reporting keeps its prior handler. Fixtures select **spam only**, never a child-safety reason. Focus author navigation prefers the Verse persona ID over the Main profile ID.
- Both surfaces render `Curated by Rora`, Pexels attribution, creator and license links from versioned nested `curation`; no guessed credit or hostname replacement. The changed feed action controls have 48px minimum height, and the new links wrap. Main styles/components were not edited; the existing report dialog is reused.

## Verification and limits

**SOURCE/FIXTURE:** `evidence/round228/node.json`: 263 frontend Node test files, **2,817 passed, four existing skips, zero failures**, all five batches exit0. This includes the 497 tests, existing held-author/post-count/navigation/board/delete regressions, new canonical identity/curation/legacy refusal cases, and four executions of the actual navigation callback proving the three permitted initial sheets and rejection of an unknown sheet. The focused run was180/180; the full run includes the later four navigation cases.

**Negative control:** the same twelve new tests against pre-client `b4989150b` produce seven failures (identity/legacy resolution and navigation), five passes. The pure new helper tests carry current helpers; only the extracted production callbacks use the old source. This is not an old full-bundle test.

**CHROMIUM/FIXTURE:** five scenarios pass: current feed, legacy feed, current focus, legacy focus and unavailable legacy focus. Actual component actions cover unlike/relike/refusal rollback, comment submit and refusal draft retention, save/unsave and refused save recovery, post-report payload and refused report, exact attribution links, numeric hide/exclude, one-time legacy focus resolution, changed control heights and no horizontal overflow. Zero page errors, unexpected adapter calls, external requests or real API requests. Transport uses published handler fixtures, synthetic account900001 and a generated colour image; it does not certify a deployed backend or physical touch. Screenshots remain in `C:/rw/main-b4/output/pexels228/`. The fixture is serve-only and outside production entries; artifact exclusion must still be checked when the ordinary build can finish.

**Lint:** see `evidence/round228/lint-summary.json` for the tracked-tree result. An initial `eslint .` also traversed ignored local `.cache` and historical output trees and reported generated-file errors. Those files were not edited, deleted or reclassified; the tracked-tree runner records exactly the repository files plus the new fixture/helper files, as available to a clean checkout. No lint configuration changed.

**GUARDED BUILD:** the generic action name `client-build-check` was denied because this task allows `android-build`/`android-install`; no build ran under the denied name. `check_go("android-build")` then returned go for the explicitly authorized mobile/Android chain. The ordinary mobile build used the existing public Android profile in its child process, unchanged locks/dependencies and unchanged guards. Isolation17 and operations18/18 pass; freeze **9812/9813** stops the build on exactly `OPEN_POST_FOCUS|OPEN_POST.bodyHash`. A separate read-only legal guard reports exactly `verseNav.jsx` and `AestheticPhonePostFocus.jsx` stale. No Vite output, Capacitor copy, Gradle build, APK, install or hosted client-source CI is claimed for this checkpoint. The existing profile was not changed at User/machine/production scope.

## Exact remaining request — PS-FUNC-WEB-499

Server must fold **one** response containing:

1. The four hashes in cumulative `legal-binding-request.json`, relative to exact7aff4fd2. Two are the imported497 bindings already valid locally (`composerStages.js`, `useComposerStages.js`); two are this client delta (`verseNav.jsx`, `AestheticPhonePostFocus.jsx`). Preserve `activationAllowed=false`.
2. Only `backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json` `/arms/102/bodyHash`, identifying the arm by `OPEN_POST_FOCUS` + `OPEN_POST`: `02185f8b2b5de6f1` → `edc55d0d6ccadd04`. The intended change is the single initial-sheet whitelist; old/new arm evidence is in `round228-final-fold-request.json`. Do not regenerate unrelated entries or relax the guard.

No API/response contract addition, migration, environment change or production action is requested. After the combined server fold, Android incorporates it once, completes guarded ordinary mobile and Android builds/artifact checks, carries unchanged proof, and publishes **one** client-source with all ten required hosted jobs green. This intermediate push uses `[skip ci]` and is not a consumable all-green source.

## Preservation and scope

All inherited untracked work was left untouched; no reset/clean or other checkout edits. No phone/ADB access, install, calls, post, send, report, upload, social action or user email. Account30/A16 and account28/iPhone preservation facts carry from prior receipts and the owner497 session; no fresh observation is claimed. Photo312/event1917, Video323/event1928 and closed recovery evidence remain untouched. PS-FEAT-CALL-PUSH and495 stay backlog;482/483 historical broad-browser debt is not re-certified by these targeted checks. Store/activation/owner-only facts remain open.

MAIN UI TOUCHED: none. BOUND FILES FINAL: yes. Skills used: Playwright (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`). CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing checkpoint commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round228-client-checkpoint.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round228-final-fold-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round228/
