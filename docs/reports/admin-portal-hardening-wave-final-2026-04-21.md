# Admin Portal Hardening Wave Final Report - 2026-04-21

## 1. Bigger-picture alignment

Rora's admin portal is being hardened into the privileged control plane for moderation, fulfillment, privileged account/session management, platform configuration, and recovery operations.

The earlier expansion pass widened portal coverage and moved high-risk operations toward safer operator patterns: shared-state rate limiting, DB-backed step-up, broader high-blast step-up coverage, session inventory/revoke, IP allowlist editing, case notes, readiness visibility, curated ops actions, and more observability.

The foundation pass introduced the architectural direction this pass extended: action-bound execution intents, a persistent privileged ops run ledger, shared privilege safety/preflight checks, protection-truth readiness rollups, and initial contract tests.

The schema-alignment pass fixed the UUID/BIGINT blocker: live `privileged_accounts.id` and `privileged_sessions.id` are UUID-backed, and migrations/code were corrected so new FK columns use UUID where they reference those parent tables.

This pass extended that architecture. It did not introduce a parallel authorization model.

## 2. Phase 0 verification

Schema alignment was verified before implementation:

- Live schema check confirmed `user_case_notes.author_account_id`, `privileged_execution_intents.issued_by_account_id`, `privileged_execution_intents.issued_by_session_id`, `privileged_ops_runs.actor_account_id`, and `privileged_ops_runs.session_id` are UUID columns.
- Internal run/intent/note IDs remain bigint where they are local table IDs.
- RLS was enabled on the new privileged tables.
- Service-role read/write smoke tests succeeded for:
  - `user_case_notes`
  - `privileged_execution_intents`
  - `privileged_ops_runs`
- Code mismatch audit confirmed UUID-sensitive comparisons now use string-stable comparison rather than numeric coercion.
- Local shell/backend `.env` do not expose `REDIS_URL`; readiness truth now reports this as degraded locally rather than implying full Redis-backed protection. Production Redis presence still needs deployment-environment confirmation.

Migrations 056 and 057 are present in both migration trees and were applied live during the schema-alignment pass.

## 3. Catch-up summary

Docs read:

- `docs/instructions.md`
- `docs/reports/admin-portal-foundation-layer-2026-04-20.md`
- `docs/reports/admin-portal-control-layer-expansion-2026-04-20.md`
- `docs/reports/admin-portal-expansion-execution-report-2026-04-20.md`
- `docs/reports/admin-portal-schema-alignment-2026-04-21.md`

Repo drift discovered:

- The worktree already contained many ongoing admin portal, backend, migration, and frontend changes from prior agents.
- I did not revert unrelated dirty files.
- `npm install --save-dev vitest supertest` updated `backend-logic/package.json` and `backend-logic/package-lock.json`; npm reported 5 audit findings, which were not auto-fixed.

## 4. Implementation summary

Verification depth:

- Added `vitest` and `supertest` route-level contract coverage.
- Added a Supabase stub for execution intents and ops run ledger flows.
- Covered rejection without intent/step-up, step-up fallback success, valid intent success, replay rejection, scope mismatch, action mismatch, target mismatch, session mismatch, and run failure lifecycle.

Pattern fan-out:

- Converted remaining high-blast or legacy step-up-only routes inspected in this pass to the established `intent-or-step-up` pattern:
  - privileged credential reset
  - policy create
  - policy activate
  - emergency writes-disabled
  - emergency full-lockdown
  - emergency deactivate
  - emergency mass session revoke
  - signup mode switch
  - waitlist URL switch
  - backer claim mode switch
  - email sender mode switch
  - username confirmation blast
  - username reopen blast
  - backer code batch generation
  - user erase
  - user moderation-record purge

Invalidation fan-out:

- Routed privileged account security mutations through `invalidatePrivilegedSessionsFor`.
- Covered suspend, revoke, demote, credential reset/TOTP reset, IP allowlist mutation, session revoke, and emergency force-suspend paths where appropriate.

Approval/protection tightening:

- Added typed acknowledgement plus required reason on sensitive high-blast flows.
- Bound those approval values into execution-intent scope.
- Added policy config into the create-policy intent scope so the intent binds the mutation body, not just the version string.
- Extended readiness protection truth with privileged session store state, step-up column presence, and IP allowlist parser capability.

Deferred:

- Full two-person approval remains future work.
- Strict removal of transitional `stepUpToken` fallback remains future work after all clients issue execution intents directly.
- Production Redis configuration could not be proven from the workspace.

## 5. Files changed

Backend:

- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js`
- `backend-logic/moderationArch/privilege/privilegeSafetyGuard.js`
- `backend-logic/moderationArch/privilege/privilegeManagementService.js`
- `backend-logic/moderationArch/privilege/emergencyService.js`
- `backend-logic/moderationArch/privilege/privilegeAuthService.js`
- `backend-logic/roraArch/services/adminOpsService.js`
- `backend-logic/package.json`
- `backend-logic/package-lock.json`

Frontend/admin portal:

- `rora-admin-portal/src/components/InlineStepUpPanel.jsx`
- `rora-admin-portal/src/components/EmergencyOverlay.jsx`
- `rora-admin-portal/src/screens/AccountsScreen.jsx`
- `rora-admin-portal/src/screens/BackerCodesScreen.jsx`
- `rora-admin-portal/src/screens/EmergencyScreen.jsx`
- `rora-admin-portal/src/screens/PolicyScreen.jsx`
- `rora-admin-portal/src/screens/ReadinessScreen.jsx`
- `rora-admin-portal/src/screens/ReservationsScreen.jsx`
- `rora-admin-portal/src/screens/SystemScreen.jsx`
- `rora-admin-portal/src/screens/UserDetailScreen.jsx`
- `rora-admin-portal/tests/visual/helpers.ts`
- `rora-admin-portal/tests/visual/portal.spec.ts`

Tests:

- `backend-logic/tests/privilegeRouteContracts.test.mjs`
- `backend-logic/tests/privilegeContract.mjs`

Build output:

- `backend-logic/priv-portal-dist/`

No new follow-up migration was required in this pass.

## 6. Route and flow coverage

Converted/touched privileged routes:

- `POST /auth/execution-intent/issue`
- `POST /users/:userId/erase`
- `POST /users/:userId/purge-records`
- `POST /accounts/:accountId/reset-credentials`
- `POST /accounts/:accountId/ip-allowlist`
- `POST /sessions/:sessionId/revoke`
- `POST /policy/create`
- `POST /policy/:policyId/activate`
- `POST /emergency/writes-disabled`
- `POST /emergency/full-lockdown`
- `POST /emergency/deactivate`
- `POST /emergency/mass-revoke-sessions`
- `POST /system-settings/signup-mode`
- `POST /system-settings/waitlist-url`
- `POST /system-settings/backer-claim-mode`
- `POST /system-settings/email-sender-mode`
- `POST /fulfillment/reservations/confirmation-blast/execute`
- `POST /fulfillment/reservations/reopen-blast/execute`
- `POST /fulfillment/backer-codes/generate`

UI screens/components touched:

- Account management credential reset
- User detail erase/purge flows
- Policy create/activate
- Emergency overlay
- System controls
- Reservation blasts
- Backer code generation
- Readiness/protection mode panel
- Shared inline step-up panel

## 7. Test and verification results

Passed:

- `npm run test:privilege`
  - 28 passed, 0 failed
- `npm run test:privilege:routes`
  - 21 passed, 0 failed
- `node --check moderationArch/privilege/privilegeRouter.js`
  - passed
- `npm run check:syntax`
  - passed
- `npm run build` in `rora-admin-portal/`
  - passed; built admin portal output into `backend-logic/priv-portal-dist/`

Visual/admin tests:

- `npm run test:visual`
  - failed before app assertions because Chromium could not launch: missing `libnspr4.so`.
- `npx playwright install-deps`
  - failed because the dependency installer requires sudo password/TTY in this environment.

Bugs/regressions found and fixed during the pass:

- Remaining old step-up-only user erase/purge routes were found and converted.
- Admin user detail erase/purge UI still called the backend without step-up/approval payloads; fixed.
- Policy create intent scope did not bind `policyConfig`; fixed.
- Readiness `Row` rendering did not handle React element values cleanly; fixed while adding new protection fields.
- Visual test fixtures were updated to fill the new approval fields, but the suite remains blocked by missing OS libraries.

## 8. UI/CSS conformity audit

Changed UI stayed inside existing admin portal patterns:

- Reused `InlineStepUpPanel`, `EmergencyOverlay`, `field`, `field-grid`, `inline-actions`, `inline-error`, `inline-success`, and existing button tones.
- Added reason and typed-ack fields inside existing form layouts.
- No new visual language, palette, card system, or decorative styling was added.
- Readiness additions use existing `detail-meta-grid` rows.
- Emergency approval fields use the existing overlay form structure.

No new CSS was required for this pass.

## 9. Risks / remaining gaps

- `REDIS_URL` is absent from the local shell/backend `.env`; readiness now reports degraded locally, but production Redis-backed behavior still needs environment-level confirmation.
- Playwright visual tests cannot complete until OS browser dependencies are installed (`libnspr4.so` and likely related NSS/NSPR packages).
- Transitional bare `stepUpToken` fallback intentionally remains for compatibility; eventual strict intent-only execution should remove it.
- Full two-person approval is not implemented.
- Existing worktree contains broad prior-agent changes outside this pass; this report does not claim those unrelated diffs are fully reviewed.

## 10. Honest limits

This pass proved schema alignment, route contract behavior, syntax, and admin build health. It did not prove:

- real production Redis connectivity
- full browser visual behavior, due missing Playwright OS dependencies
- every possible privileged route in end-to-end production conditions
- strict intent-only behavior after removing transitional step-up fallback

Recommended next hardening steps:

- install Playwright OS dependencies and rerun `npm run test:visual`
- verify production `REDIS_URL` and readiness `full/degraded` behavior in the deployed environment
- start migrating frontend clients from step-up fallback to explicit execution-intent issue/consume flow
- design and land two-person approval for the highest-impact root actions
