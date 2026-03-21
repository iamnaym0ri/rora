# Rora Gap Alignment Report — 2026-03-18

## 1. Executive Summary
- I re-verified all twenty prior audit items against the current repo state before classifying them.
- The critical executable gaps around subaccount moderation filtering, shared upload moderation, signup abuse controls, verification abuse controls, missing audit logging, silent catches, and search/dwell feed wiring were closed in bounded, local changes.
- `/login` was not changed because it was already protected in [`backend-logic/roraArch/services/identityService.js`](../../backend-logic/roraArch/services/identityService.js#L139) via `rateLimitKeyed({ key: \`login:${loginKey}:${ip}\` ... })`.
- The remaining work is mostly bounded debt, not immediate break-glass issues: restore enforcement is stronger but still route-to-service scoped rather than repository-enforced, validation coverage now exists on the highest-risk endpoints but not broadly across the platform, and console debt remains outside the touched hot paths.
- Plain-language readiness: the platform is materially stronger than the prior audit baseline and is in better shape for small trusted early users, but it is still not where it should be for a wide-open public beta without another pass on validation breadth, logging cleanup, and deeper policy enforcement.

## 2. Comparison Against Prior Audit
### Item 1
- Audit item: `subaccountContentService.getSubaccountContent` has no moderation read filter.
- Status now: `FIXED`
- Evidence: [`backend-logic/roraArch/services/subaccountContentService.js#L92`](../../backend-logic/roraArch/services/subaccountContentService.js#L92)
- Notes: returned post arrays are now filtered through `filterPosts(...)` before response assembly.

### Item 2
- Audit item: `sharedModels.upload` has no moderation write hook.
- Status now: `FIXED`
- Evidence: [`backend-logic/shared/sharedModels.js#L42`](../../backend-logic/shared/sharedModels.js#L42)
- Notes: main-feed uploads now fire `moderateSharedContent("main_post", data)` after persistence and log hook failures without blocking the request.

### Item 3
- Audit item: `POST /login` has no rate limit.
- Status now: `ALREADY FIXED`
- Evidence: [`backend-logic/roraArch/services/identityService.js#L139`](../../backend-logic/roraArch/services/identityService.js#L139)
- Notes: the existing `identity.login` path already enforces a keyed 15-minute brute-force limiter.

### Item 4
- Audit item: `POST /auth/signup/start` has no rate limit.
- Status now: `FIXED`
- Evidence: [`backend-logic/roraArch/services/authOnboardingService.js#L306`](../../backend-logic/roraArch/services/authOnboardingService.js#L306)
- Notes: the existing email limiter was preserved and a new `signup_ip:${clientIp}` limiter was added with the same 15-minute window and a limit of 10.

### Item 5
- Audit item: `POST /auth/signup/verify-email` has no rate limit.
- Status now: `FIXED`
- Evidence: [`backend-logic/roraArch/services/authOnboardingService.js#L401`](../../backend-logic/roraArch/services/authOnboardingService.js#L401)
- Notes: the existing token limiter was preserved and a new `verify_ip:${clientIp}` limiter was added with a 15-minute window and a limit of 30.

### Item 6
- Audit item: `sharedModels.updateVersePost` swallows errors in a silent catch.
- Status now: `FIXED`
- Evidence: [`backend-logic/shared/sharedModels.js#L244`](../../backend-logic/shared/sharedModels.js#L244)
- Notes: the moderation hook failure path now uses `logger.error` instead of a silent catch.

### Item 7
- Audit item: feedback assignment route in privilege portal has no audit trail.
- Status now: `FIXED`
- Evidence: [`backend-logic/moderationArch/shared/contracts.js#L181`](../../backend-logic/moderationArch/shared/contracts.js#L181), [`backend-logic/moderationArch/privilege/privilegeRouter.js#L1280`](../../backend-logic/moderationArch/privilege/privilegeRouter.js#L1280)
- Notes: `PRIV_AUDIT_ACTIONS.FEEDBACK_ASSIGNED` was added and is now recorded on `/feedback/:feedbackId/assign`.

### Item 8
- Audit item: silent catches in `bugReportService` / `appealService` / `reportingService`.
- Status now: `FIXED`
- Evidence: [`backend-logic/moderationArch/bugReport/bugReportService.js#L353`](../../backend-logic/moderationArch/bugReport/bugReportService.js#L353), [`backend-logic/moderationArch/appeals/appealService.js#L126`](../../backend-logic/moderationArch/appeals/appealService.js#L126), [`backend-logic/moderationArch/moderation/reportingService.js#L89`](../../backend-logic/moderationArch/moderation/reportingService.js#L89)
- Notes: the fire-and-forget behavior remains, but failures now emit structured logger errors.

### Item 9
- Audit item: `moderationHooks` catch blocks use `console.error` instead of structured logger.
- Status now: `FIXED`
- Evidence: [`backend-logic/moderationArch/moderationHooks.js#L40`](../../backend-logic/moderationArch/moderationHooks.js#L40), [`backend-logic/moderationArch/moderationHooks.js#L143`](../../backend-logic/moderationArch/moderationHooks.js#L143)
- Notes: the file now consistently uses `logger.error({ err, context }, "Moderation hook failed")`.

### Item 10
- Audit item: `emitVerseDwell` exists but has zero frontend callers.
- Status now: `FIXED`
- Evidence: [`rora-frontend/src/main/sections/VersesSection.jsx#L687`](../../rora-frontend/src/main/sections/VersesSection.jsx#L687), [`rora-frontend/src/main/verses/verseEvents.js#L168`](../../rora-frontend/src/main/verses/verseEvents.js#L168)
- Notes: dwell emission is now wired from recommendation cards after two seconds at 50% visibility. The remaining limitation is data quality: some recommendation payloads still do not expose a source post id.

### Item 11
- Audit item: `submitSearch` does not write to `verse_feed_events`.
- Status now: `FIXED`
- Evidence: [`backend-logic/verseArch/verseService.js#L7290`](../../backend-logic/verseArch/verseService.js#L7290)
- Notes: `submitSearch` now writes a `search_submit` event with `postId: null`, `weight: 1`, and metadata for downstream taste handling.

### Item 12
- Audit item: restore-scope ownership enforcement is route-only.
- Status now: `PARTIAL`
- Evidence: [`backend-logic/moderationArch/privilege/privilegeRouter.js#L214`](../../backend-logic/moderationArch/privilege/privilegeRouter.js#L214), [`backend-logic/moderationArch/privilege/privilegeRouter.js#L507`](../../backend-logic/moderationArch/privilege/privilegeRouter.js#L507)
- Notes: restore authorization is now centralized in a privilege-side helper instead of inline route logic, but the repository layer is still generic and does not enforce actor-aware ownership itself.

### Item 13
- Audit item: around 50 write endpoints lack Zod validation.
- Status now: `PARTIAL`
- Evidence: [`backend-logic/roraArch/mainController.js#L228`](../../backend-logic/roraArch/mainController.js#L228), [`backend-logic/roraArch/mainController.js#L262`](../../backend-logic/roraArch/mainController.js#L262), [`backend-logic/roraArch/mainController.js#L371`](../../backend-logic/roraArch/mainController.js#L371), [`backend-logic/roraArch/mainController.js#L481`](../../backend-logic/roraArch/mainController.js#L481), [`backend-logic/verseArch/verseController.js#L113`](../../backend-logic/verseArch/verseController.js#L113), [`backend-logic/verseArch/verseController.js#L122`](../../backend-logic/verseArch/verseController.js#L122)
- Notes: the highest-risk public/auth/content endpoints from the pass scope now have `validate(...)` middleware, but the broader platform-wide validation gap remains.

### Item 14
- Audit item: around 150+ `console.log/error` remain across backend.
- Status now: `PARTIAL`
- Evidence: [`backend-logic/moderationArch/moderationHooks.js#L40`](../../backend-logic/moderationArch/moderationHooks.js#L40), [`backend-logic/moderationArch/moderationController.js`](../../backend-logic/moderationArch/moderationController.js), [`backend-logic/roraArch/services/mainContentService.js`](../../backend-logic/roraArch/services/mainContentService.js), [`backend-logic/roraArch/services/messagingService.js`](../../backend-logic/roraArch/services/messagingService.js), [`backend-logic/roraArch/services/lookIntoService.js`](../../backend-logic/roraArch/services/lookIntoService.js), [`backend-logic/verseArch/verseService.js#L6243`](../../backend-logic/verseArch/verseService.js#L6243)
- Notes: the critical moderation/security-sensitive hot paths were migrated to `logger`, but the repo still has substantial remaining console debt outside this bounded pass.

### Item 15
- Audit item: `taste_vec` vs `taste_emb` deeper unification.
- Status now: `DEFERRED`
- Evidence: prior audit scope only
- Notes: intentionally out of scope for this bounded hardening pass.

### Item 16
- Audit item: taste decay mechanism.
- Status now: `DEFERRED`
- Evidence: prior audit scope only
- Notes: no safe bounded change was required for the current fixes.

### Item 17
- Audit item: broad `verseService` decomposition.
- Status now: `DEFERRED`
- Evidence: prior audit scope only
- Notes: intentionally avoided to keep the pass reviewable.

### Item 18
- Audit item: full RLS rollout on every remaining user-data table.
- Status now: `DEFERRED`
- Evidence: prior audit scope only
- Notes: beyond the safe scope of this pass.

### Item 19
- Audit item: dev-only legacy session regeneration paths.
- Status now: `DEFERRED`
- Evidence: prior audit scope only
- Notes: not touched because it was not necessary to close the targeted executional gaps.

### Item 20
- Audit item: broad multi-instance cache redesign unless directly necessary.
- Status now: `DEFERRED`
- Evidence: prior audit scope only
- Notes: not required for the fixes implemented here.

## 3. Changes Implemented
### Moderation / policy enforcement
- Files touched: [`backend-logic/roraArch/services/subaccountContentService.js`](../../backend-logic/roraArch/services/subaccountContentService.js), [`backend-logic/shared/sharedModels.js`](../../backend-logic/shared/sharedModels.js), [`backend-logic/moderationArch/privilege/privilegeRouter.js`](../../backend-logic/moderationArch/privilege/privilegeRouter.js)
- What changed: subaccount content reads now pass post arrays through `filterPosts`, main-feed uploads now trigger `moderateSharedContent("main_post", ...)`, verse post update hook failures now log, and restore authorization is centralized in `restoreContentWithScope(...)`.
- Why it matters: these changes close a real moderation bypass on reads, add missing write-time moderation on a content path, and reduce restore-policy drift.
- Regression risk: low to moderate. The behavior is localized, but moderation filtering and restore gating can surface latent assumptions in consumers that expected unfiltered data.

### Auth / rate limiting
- Files touched: [`backend-logic/roraArch/services/authOnboardingService.js`](../../backend-logic/roraArch/services/authOnboardingService.js)
- What changed: added IP-based rate limits to signup start and signup verify while preserving the existing per-email and per-token controls; left `/login` untouched because it was already protected.
- Why it matters: this closes practical abuse paths for account creation and verification-code guessing without changing the request/response shape.
- Regression risk: low. The limits are conservative and aligned with the existing limiter pattern.

### Validation
- Files touched: [`backend-logic/roraArch/mainController.js`](../../backend-logic/roraArch/mainController.js), [`backend-logic/verseArch/verseController.js`](../../backend-logic/verseArch/verseController.js), [`backend-logic/roraArch/schemas/createSubaccountSchema.js`](../../backend-logic/roraArch/schemas/createSubaccountSchema.js), [`backend-logic/roraArch/schemas/updateProfileSchema.js`](../../backend-logic/roraArch/schemas/updateProfileSchema.js), [`backend-logic/roraArch/schemas/signupStartSchema.js`](../../backend-logic/roraArch/schemas/signupStartSchema.js), [`backend-logic/roraArch/schemas/signupVerifyEmailSchema.js`](../../backend-logic/roraArch/schemas/signupVerifyEmailSchema.js), [`backend-logic/roraArch/schemas/signupCompleteProfileSchema.js`](../../backend-logic/roraArch/schemas/signupCompleteProfileSchema.js), [`backend-logic/roraArch/schemas/oauthCompleteProfileSchema.js`](../../backend-logic/roraArch/schemas/oauthCompleteProfileSchema.js), [`backend-logic/roraArch/schemas/legacyUploadSchema.js`](../../backend-logic/roraArch/schemas/legacyUploadSchema.js), [`backend-logic/roraArch/schemas/verseHubEventSchema.js`](../../backend-logic/roraArch/schemas/verseHubEventSchema.js), [`backend-logic/verseArch/schemas/verseSearchSubmitSchema.js`](../../backend-logic/verseArch/schemas/verseSearchSubmitSchema.js), [`backend-logic/verseArch/schemas/versePostUpdateSchema.js`](../../backend-logic/verseArch/schemas/versePostUpdateSchema.js)
- What changed: added `validate(...)` middleware to the highest-risk public/auth/content write endpoints from the pass scope and introduced new schemas that preserve legacy payload compatibility where needed.
- Why it matters: this reduces malformed-input and abuse exposure on the most sensitive public entry points without attempting a broad, risky validation retrofit.
- Regression risk: moderate. New `400` responses are expected for malformed payloads, and multipart routes depended on keeping `multer` before validation.

### Audit / logging
- Files touched: [`backend-logic/moderationArch/shared/contracts.js`](../../backend-logic/moderationArch/shared/contracts.js), [`backend-logic/moderationArch/moderationHooks.js`](../../backend-logic/moderationArch/moderationHooks.js), [`backend-logic/moderationArch/bugReport/bugReportService.js`](../../backend-logic/moderationArch/bugReport/bugReportService.js), [`backend-logic/moderationArch/appeals/appealService.js`](../../backend-logic/moderationArch/appeals/appealService.js), [`backend-logic/moderationArch/moderation/reportingService.js`](../../backend-logic/moderationArch/moderation/reportingService.js), [`backend-logic/moderationArch/moderationController.js`](../../backend-logic/moderationArch/moderationController.js), [`backend-logic/roraArch/services/mainContentService.js`](../../backend-logic/roraArch/services/mainContentService.js), [`backend-logic/roraArch/services/messagingService.js`](../../backend-logic/roraArch/services/messagingService.js), [`backend-logic/roraArch/services/lookIntoService.js`](../../backend-logic/roraArch/services/lookIntoService.js), [`backend-logic/verseArch/verseService.js`](../../backend-logic/verseArch/verseService.js)
- What changed: added a new privilege audit action for feedback assignment, replaced silent catches with `logger.error`, and migrated the worst moderation/security-sensitive `console.*` error paths in the bounded target files.
- Why it matters: audit trails and structured logs are necessary for incident review, abuse analysis, and debugging real moderation failures.
- Regression risk: low. The changes preserve fire-and-forget behavior and mostly affect observability rather than control flow.

### Feed learning / event wiring
- Files touched: [`backend-logic/verseArch/verseService.js`](../../backend-logic/verseArch/verseService.js), [`rora-frontend/src/main/sections/VersesSection.jsx`](../../rora-frontend/src/main/sections/VersesSection.jsx)
- What changed: `submitSearch` now writes `search_submit` events to `verse_feed_events`, and `VersesSection` now emits a dwell event once per card per mount/session after a two-second visible dwell threshold.
- Why it matters: the feed-learning path now receives explicit search intent and real dwell engagement signals instead of relying only on clicks and impressions.
- Regression risk: low to moderate. The inserts are side writes, but dwell quality still depends on recommendation cards exposing usable source post ids.

## 4. Verification Performed
- Tests run: `npm test` in `backend-logic`
- Result: passed after updating the confidence check to match the finalized `sharedModels.updateVersePost` behavior; final result was `18 passed, 0 failed, 18 total`.
- Syntax checks run: `npm run check:syntax` in `backend-logic`
- Result: passed.
- Additional manual/static verification:
  - extended [`backend-logic/tests/confidence.mjs`](../../backend-logic/tests/confidence.mjs) with structural checks for subaccount filtering, shared upload moderation, signup rate-limit wiring, feedback assignment audit logging, search-submit feed-event insertion, and the newly protected route validation coverage
  - ran direct `node --check` against each newly added schema file because the current `check:syntax` script in [`backend-logic/package.json#L10`](../../backend-logic/package.json#L10) does not include them
  - confirmed route wiring and key symbols with targeted `rg -n` inspection across the touched files
- Commands that failed:
  - the first `npm test` run failed because the confidence check still expected the old `data` variable shape in `sharedModels.updateVersePost`; the test was corrected and the rerun passed

## 5. Remaining Gaps
### Still critical
- No new still-critical issue was left open from the targeted P0/P1 scope.

### Medium
- Exact issue: restore authorization is stronger but not repository-enforced
- Why still open: the current fix centralizes authorization in the privilege layer only; deeper actor-aware repository enforcement would require a broader design change
- Recommended next move: move the scope decision into a dedicated service or repository contract once the moderation/privilege boundary is ready for a slightly larger refactor

- Exact issue: validation coverage is still incomplete outside the prioritized public/auth/content endpoints
- Why still open: this pass intentionally targeted only the highest-risk entry points instead of attempting a broad 50-endpoint retrofit
- Recommended next move: do a second validation pass grouped by route family, starting with remaining public write routes and admin-facing mutators

- Exact issue: console debt remains in `verseService` and elsewhere outside the touched hot paths
- Why still open: the pass intentionally migrated only the worst moderation/security-sensitive error paths
- Recommended next move: sweep remaining `console.error` and `console.warn` usage by service cluster, starting with `verseService` DM/chat and board flows

### Low / future architecture
- Exact issue: recommendation payloads do not consistently expose a source post id for dwell events
- Why still open: the frontend can now emit dwell, but not every card can currently attach a numeric `postId`
- Recommended next move: normalize recommendation payloads to include a canonical source post identifier so every dwell event can inform the feed learner

- Exact issue: broader architecture items from the prior audit remain deferred
- Why still open: taste vector unification, decay design, broad service decomposition, RLS expansion, legacy session cleanup, and cache redesign were intentionally out of scope
- Recommended next move: handle these as separate design and implementation tracks rather than extending this bounded hardening pass

## 6. New Issues Discovered
- Recommendation-card payloads in the verses hub do not consistently expose a canonical source post id, which limits how often the new dwell event can be tied back to a specific post for feed learning.
- The existing `backend-logic` `check:syntax` script does not cover the newly added schema files, so syntax verification for those files currently depends on an additional manual `node --check` step.

## 7. Current Platform Assessment
- Stability for small trusted early users: acceptable after this pass, assuming normal operational monitoring.
- Risk for open public beta: still moderate. The most practical moderation, abuse-control, and audit gaps from the earlier audit are now materially better, but validation breadth and broader logging debt still leave avoidable exposure.
- Biggest remaining trust/safety risks: incomplete validation coverage on non-prioritized write routes, residual console-based error handling outside the touched hot paths, and restore-policy enforcement that is still not pushed all the way down to the repository layer.
- Overall judgment: the platform is materially stronger than in the prior audit. This pass closed the most actionable executional gaps without destabilizing the codebase, but it should be treated as a bounded hardening step, not the final security/compliance state.

## 8. Changed Files Inventory
- [`backend-logic/roraArch/mainController.js`](../../backend-logic/roraArch/mainController.js) — added validation middleware to the prioritized main/auth/content routes
- [`backend-logic/verseArch/verseController.js`](../../backend-logic/verseArch/verseController.js) — added validation middleware to verse search submit and aesthetic post update routes
- [`backend-logic/roraArch/services/subaccountContentService.js`](../../backend-logic/roraArch/services/subaccountContentService.js) — applied moderation read filtering to subaccount posts and migrated touched error logging
- [`backend-logic/shared/sharedModels.js`](../../backend-logic/shared/sharedModels.js) — added main-post moderation hook and structured moderation-hook logging
- [`backend-logic/moderationArch/moderationHooks.js`](../../backend-logic/moderationArch/moderationHooks.js) — replaced console-based hook error logging with structured logger calls
- [`backend-logic/moderationArch/shared/contracts.js`](../../backend-logic/moderationArch/shared/contracts.js) — added the `FEEDBACK_ASSIGNED` privileged audit action
- [`backend-logic/roraArch/services/authOnboardingService.js`](../../backend-logic/roraArch/services/authOnboardingService.js) — added signup IP rate limits and migrated touched onboarding logs to the shared logger
- [`backend-logic/moderationArch/moderationController.js`](../../backend-logic/moderationArch/moderationController.js) — migrated public moderation error paths from `console.error` to `logger.error`
- [`backend-logic/roraArch/services/mainContentService.js`](../../backend-logic/roraArch/services/mainContentService.js) — migrated touched moderation-sensitive log paths to `logger`
- [`backend-logic/roraArch/services/messagingService.js`](../../backend-logic/roraArch/services/messagingService.js) — migrated touched block/error/upload fallback logging to `logger`
- [`backend-logic/roraArch/services/lookIntoService.js`](../../backend-logic/roraArch/services/lookIntoService.js) — migrated touched activity/error/upload logging to `logger`
- [`backend-logic/moderationArch/bugReport/bugReportService.js`](../../backend-logic/moderationArch/bugReport/bugReportService.js) — replaced silent bug-report event insert catch with structured logging
- [`backend-logic/moderationArch/appeals/appealService.js`](../../backend-logic/moderationArch/appeals/appealService.js) — replaced silent catches with structured logging and logged failed content normalization
- [`backend-logic/moderationArch/moderation/reportingService.js`](../../backend-logic/moderationArch/moderation/reportingService.js) — replaced silent report-audit catches with structured logging
- [`backend-logic/moderationArch/privilege/privilegeRouter.js`](../../backend-logic/moderationArch/privilege/privilegeRouter.js) — added restore-scope helper and feedback assignment audit recording
- [`backend-logic/verseArch/verseService.js`](../../backend-logic/verseArch/verseService.js) — added search-submit feed-event writes and migrated touched search/feed-event logging
- [`backend-logic/tests/confidence.mjs`](../../backend-logic/tests/confidence.mjs) — added structural checks covering the hardening-pass changes
- [`rora-frontend/src/main/sections/VersesSection.jsx`](../../rora-frontend/src/main/sections/VersesSection.jsx) — wired recommendation-card dwell emission to the existing verse dwell event helper
- [`backend-logic/roraArch/schemas/createSubaccountSchema.js`](../../backend-logic/roraArch/schemas/createSubaccountSchema.js) — validates legacy create-subaccount payloads
- [`backend-logic/roraArch/schemas/updateProfileSchema.js`](../../backend-logic/roraArch/schemas/updateProfileSchema.js) — validates multipart profile update payloads
- [`backend-logic/roraArch/schemas/signupStartSchema.js`](../../backend-logic/roraArch/schemas/signupStartSchema.js) — validates signup-start payloads
- [`backend-logic/roraArch/schemas/signupVerifyEmailSchema.js`](../../backend-logic/roraArch/schemas/signupVerifyEmailSchema.js) — validates signup verification payloads
- [`backend-logic/roraArch/schemas/signupCompleteProfileSchema.js`](../../backend-logic/roraArch/schemas/signupCompleteProfileSchema.js) — validates signup-completion payloads
- [`backend-logic/roraArch/schemas/oauthCompleteProfileSchema.js`](../../backend-logic/roraArch/schemas/oauthCompleteProfileSchema.js) — validates OAuth completion payloads
- [`backend-logic/roraArch/schemas/legacyUploadSchema.js`](../../backend-logic/roraArch/schemas/legacyUploadSchema.js) — validates legacy upload payloads
- [`backend-logic/roraArch/schemas/verseHubEventSchema.js`](../../backend-logic/roraArch/schemas/verseHubEventSchema.js) — validates verse hub event ingestion payloads
- [`backend-logic/verseArch/schemas/verseSearchSubmitSchema.js`](../../backend-logic/verseArch/schemas/verseSearchSubmitSchema.js) — validates verse search-submit payloads
- [`backend-logic/verseArch/schemas/versePostUpdateSchema.js`](../../backend-logic/verseArch/schemas/versePostUpdateSchema.js) — validates verse aesthetic post update payloads
- [`docs/reports/rora-gap-alignment-report-2026-03-18.md`](../../docs/reports/rora-gap-alignment-report-2026-03-18.md) — records the audit comparison, implemented fixes, verification, and remaining gaps
