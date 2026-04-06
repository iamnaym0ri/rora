# Phase 8.5 Targeted Fix Report

Date: 2026-04-05 America/Los_Angeles
Source brief: `docs/parking3.md`
Prior source-of-truth: `phase_8_report`
Final targeted artifact: `/tmp/phase8_5_targeted_results.json`
Final targeted run: `runId=1775439296133`
Targeted run window: `2026-04-06T01:34:56.134Z` to `2026-04-06T01:35:33.616Z`
Targeted result counts: `7 PASS`, `1 PARTIAL`, `0 FAIL`

## Executive Result

Phase 8.5 resolved the real blocker stack from the prior Phase 8 report:

- `I1` fixed
- `C2` fixed
- `C4` corrected and verified
- `D1` and `D2` now provable live
- owner-sovereign moderation doctrine implemented with a real owner control

Remaining non-green item:

- `R7` is still `PARTIAL` because browser/UI recovery was validated through real failure responses plus source checks, but not full browser automation in this environment

Launch stance after this pass:

- Verse blocker stack from the Phase 8 report is materially resolved
- browser recovery still needs manual UI signoff before calling the entire pass fully closed

## Verification Commands

Commands run on the current tree during this pass:

```bash
node --check backend-logic/verseArch/verseGovernance.js
node --check backend-logic/moderationArch/moderationHooks.js
node --check backend-logic/moderationArch/moderation/decisionService.js
node --check backend-logic/shared/sharedModels.js
node --check backend-logic/verseArch/verseModel.js
node --check backend-logic/verseArch/verseService.js
node --check backend-logic/scripts/phase85TargetedRetest.mjs
cd backend-logic && npm run check:syntax
cd backend-logic && node scripts/phase85TargetedRetest.mjs
cd rora-frontend && npm run build
```

Verification result:

- backend syntax checks passed
- targeted live retest passed at `7 PASS / 1 PARTIAL`
- frontend production build passed
- Vite emitted large chunk warnings only

## Database / Migration Notes

- No permanent schema migration was required for this pass.
- No new migration file was created.
- The only live DB mutation during validation was a temporary moderation policy patch inside the targeted harness:
  - injected one unique `textBlocklist` probe term
  - injected one unique `autoRemovePatterns` probe term
  - invalidated moderation cache
  - ran the negative-path probes
  - restored the original policy config
  - invalidated moderation cache again
- The final run snapshot confirms the active production policy began with:
  - `textBlocklistLength = 0`
  - `autoRemovePatternsLength = 0`

## Fixed Items

### 1. `I1` multi-member invite exhaustion

Root cause:

- shared invites were using a single compare-and-set increment attempt
- on contention, an update miss was treated the same as true invite exhaustion
- under light concurrent joins, valid remaining capacity could be misread as exhausted

Fix:

- `backend-logic/verseArch/verseModel.js`
- `incrementInviteUseCount()` now retries the compare-and-set path before declaring exhaustion
- exhaustion is only returned once the row has actually reached `max_uses`
- the single-use race logic from `I2` was preserved

Proof from final run:

- `R3 PASS`
- shared invite with `max_uses=10`
- 4 concurrent joins succeeded
- 2 additional sequential joins succeeded
- final `use_count=6`
- final active member count `=7`

Also preserved:

- `R4 PASS`
- single-use invite race still produced exactly one success and one `410 INVITE_EXHAUSTED`
- final `use_count=1`

### 2. `C2` predefined join semantics

Root cause:

- predefined verse paths were still reusing the user-created verse-instance subaccount/membership branch keyed by `verseId`
- that caused predefined joins to drift toward user-created membership semantics

Fix:

- `backend-logic/verseArch/verseService.js`
- predefined verses now branch explicitly on `is_predefined`
- predefined enter and chat resolution use legacy versetype-based subaccount behavior
- user-created verses continue to use verse-instance membership semantics

Proof from final run:

- `R1 PASS`
- predefined join returned `201`
- predefined enter returned `200`
- `predefinedMembershipCount=0`
- predefined leave returned `200`

### 3. `C4` predefined chat routing exactness

Corrected truth:

- the old brief’s raw `global` expectation was incorrect for this live system
- the stable predefined aesthetics route resolves to `aesthetics-global`
- the important invariant is that no user-created verse-id prefix leaks into predefined routing

Proof from final run:

- `R2 PASS`
- send returned `200`
- resolved channel key was exactly `aesthetics-global`
- no `${verse_id}:...` prefix appeared

### 4. Moderation doctrine alignment

This pass implemented the product doctrine from `docs/parking3.md` instead of leaving moderation as a globally forced internal verse behavior.

Governance model wired:

```json
{
  "moderation": {
    "roraAssist": "off" | "on"
  }
}
```

Behavior boundary after the fix:

- predefined verses remain Rora-governed
- public-facing verse identity fields still go through synchronous moderation checks
- user-created verse internal content is owner-governed
- default for new user-created verses is `roraAssist: "off"`
- when `roraAssist` is `off`, ordinary internal verse content skips the normal text-pattern moderation path
- when `roraAssist` is `off`, the minimal platform floor still runs:
  - hard policy checks
  - abuse/rate heuristics
- when `roraAssist` is `on`, the existing full internal moderation pipeline applies

Code changes:

- `backend-logic/verseArch/verseGovernance.js`
  - normalized governance helpers
  - default governance shape
- `backend-logic/moderationArch/moderationHooks.js`
  - per-verse moderation gate
  - assist-off internal writes run floor-only moderation
  - assist-off clean writes do not create a baseline moderation row
- `backend-logic/moderationArch/moderation/decisionService.js`
  - added `platformFloorOnly` and `skipCleanBaseline` support
  - floor-only mode skips ordinary text-pattern moderation but still runs hard-policy and abuse checks
- `backend-logic/shared/sharedModels.js`
  - verse posts and verse comments now pass `verseId` and `verseType` into moderation
- `backend-logic/verseArch/verseService.js`
  - new verses accept and normalize governance input
  - admin config merges governance patches
  - moderation cache invalidates after governance updates
  - internal verse content and predefined subaccount paths now use explicit verse-type distinctions
- `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx`
  - owner-facing moderation assist control
  - visible error handling for failure recovery
- `rora-frontend/src/verseNav.jsx`
  - live verse updates now merge `governance`
- `rora-frontend/src/verse.css`
  - owner panel error styling

### 5. `D1` and `D2` negative moderation proof path

The prior report was blocked because production had no active text blocklist probe term.

Fix:

- `backend-logic/scripts/phase85TargetedRetest.mjs`
- the harness now creates a temporary live moderation proof path:
  - unique `textBlocklist` term for public identity rejection
  - unique `autoRemovePatterns` term for platform-floor internal rejection
  - policy cache invalidation before and after probes
  - guaranteed restoration of the original policy config in `finally`

Proof from final run:

- `R5 PASS`
- create with blocked public identity returned:
  - `400 CONTENT_MODERATION_FAILED`
  - field `name`
  - no row persisted
- update with blocked public identity returned:
  - `400 CONTENT_MODERATION_FAILED`
  - field `tagline`
  - bad tagline did not persist

### 6. Owner-sovereign internal moderation proof

This is the most important doctrinal proof from the final run.

`R6 PASS` demonstrated all three required states:

1. Assist off, ordinary internal content:
- send returned `200`
- no moderation state row was created
- normal text-pattern moderation did not auto-govern the verse

2. Assist off, platform-floor content:
- send returned `200`
- moderation state row was created
- final state was:
  - `visibility_state = removed`
  - `decision_state = actioned`
  - `reason_codes = ['illegal_content']`
  - `confidence_scores.autoRemovePattern = 1`

3. Assist on, ordinary internal content with probe term:
- governance update returned `200`
- returned governance contained `moderation.roraAssist = "on"`
- send returned `200`
- moderation state row was created
- final state was:
  - `visibility_state = quarantined`
  - `decision_state = pending_review`
  - probe term confidence `= 0.95`

This is the implemented doctrine in practice:

- ordinary internal discourse is not broadly auto-governed by default
- the platform floor still exists
- owners can explicitly turn Rora moderation assistance on

## Partial Item

### `R7` browser/UI failure recovery

Status:

- `PARTIAL`

What was verified:

- failed create returned `400 COMPILE_ERROR`
- failed join returned `410 INVITE_EXHAUSTED`
- failed owner config update returned `400 COMPILE_ERROR`
- source checks confirmed retry-state hooks remain present:
  - creator retryable
  - invite accept retryable
  - owner panel retryable

Why it is still partial:

- full browser automation was not reliable in this environment
- this pass did not fake a browser PASS from source inspection alone

Manual UI checklist still required:

1. Creator flow
- submit an invalid tone
- confirm inline error appears
- confirm controls remain interactive
- confirm the same flow can be corrected and resubmitted without reload

2. Invite accept page
- open an exhausted invite
- confirm error state appears without white-screen or dead button
- confirm navigation away/back or retry path remains usable

3. Owner panel
- submit an invalid atmosphere/config patch
- confirm panel error renders
- confirm owner can edit fields again and save a valid patch without reload

## Cross-Surface Consistency

`R8 PASS`

Final consistency proof:

- invite preview returned `200`
- owner enter returned `200`
- owner-enter response exposed `moderation.roraAssist = "on"`
- preview member count `= 2`
- enter member count `= 2`
- DB active member count `= 2`
- owner `/verses/mine` contained the verse
- member `/verses/mine` contained the verse

## Files Changed

- `backend-logic/verseArch/verseGovernance.js`
- `backend-logic/moderationArch/moderationHooks.js`
- `backend-logic/moderationArch/moderation/decisionService.js`
- `backend-logic/shared/sharedModels.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/scripts/phase85TargetedRetest.mjs`
- `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx`
- `rora-frontend/src/verse.css`
- `rora-frontend/src/verseNav.jsx`

## External Findings

These were observed repeatedly during live validation but were not on the Phase 8.5 blocker path.

### External finding 1 — registration/profile schema-cache drift

Observed repeatedly during test-user creation:

- `PGRST204`
- `Could not find the 'profile_visibility' column of 'user_profiles' in the schema cache`

Impact in this pass:

- test-user creation still completed
- this remains production drift outside the Verse blocker path

### External finding 2 — tracker tripwire UUID mismatch

Observed during predefined verse entry:

- `22P02`
- `invalid input syntax for type uuid: "<numeric user id>"`

Impact in this pass:

- predefined enter/chat still completed
- tracker tripwire side-write is still malformed

### External finding 3 — distributed rate limiting not configured

Observed at backend startup:

- `REDIS_URL not set — rate limiting using in-memory store`

Impact in this pass:

- not a blocker for the targeted single-instance verification
- still not appropriate for real horizontal scale

## Final Classification

Fixed:

- `I1`
- `C2`
- `C4` corrected truth and verified
- `D1`
- `D2`
- owner-sovereign moderation doctrine

Partially fixed:

- `J4` / `R7`

Deferred:

- none inside the requested blocker stack

External findings:

- `user_profiles.profile_visibility` schema-cache drift
- tracker tripwire UUID mismatch
- missing `REDIS_URL`

## Final Verdict

This Phase 8.5 pass did not fake a green outcome.

What is now true:

- the invite accounting blocker is fixed
- predefined verses and user-created verses now obey intentionally different semantics
- owner-sovereign moderation is implemented in code and exposed in owner controls
- the negative moderation path is provable live
- cross-surface verse behavior stayed coherent after the changes

What is not fully closed:

- browser/UI recovery still needs manual signoff

If that manual UI pass succeeds, the original Phase 8 blocker stack is effectively closed from the Verse system side.
