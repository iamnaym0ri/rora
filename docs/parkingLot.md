Read the admin portal control recommendations and the latest implementation context first, then implement the admin portal expansion in a staged, risk-first order.

This is an implementation pass.
Do not treat this like a speculative architecture writeup.
Use the codebase’s existing privileged portal, privilege gates, DB-backed system settings, and operational scripts as the foundation.

==================================================
HIGH-LEVEL CONTEXT
==================================================

Rora already has the right foundation for this work.

From the current codebase/report:
- there is already a hidden privileged portal mounted in `backend-logic/routes.js`
- there is already a real privilege tier model using `mod`, `admin`, and `root`
- privilege gating and audited actions already exist in the moderation/privilege layer
- DB-backed runtime system settings already exist via `system_settings`
- at least one runtime platform control already exists using that pattern: signup mode control via `/system-settings/signup-mode`
- there are already script-driven operational workflows for:
  - username reservation import
  - username reservation processing
  - reservation confirmations
  - reopen invite sending
  - username claim-code reissue
  - expired username release
  - backer code generation / inspection / cleanup
  - manual backer badge grant

This means the task is NOT to invent a new operator platform.
The task is to move the right controls into the portal cleanly using existing patterns:
- DB-backed runtime settings for operator-facing global modes
- portal workflows wrapping existing scripts/services for ops actions
- health/readiness cards for visibility
- strict privilege boundaries

Do NOT build:
- generic env editing
- a secrets manager
- a SQL console
- a migration runner
- a generic arbitrary job launcher

==================================================
PRIMARY GOAL
==================================================

Expand the admin portal so normal platform operations no longer depend on shell usage or manual backend env edits when a portal action is the better operator path.

The portal should become the place for:
- runtime platform controls
- audited fulfillment workflows
- support tooling
- launch/readiness visibility

But this must preserve strong privilege boundaries.

==================================================
CRITICAL PRIVILEGE MODEL (MUST FOLLOW EXACTLY)
==================================================

----------------------------------
MOD
----------------------------------
Mods are moderators only.
They handle USER-RELATED moderation and user-facing content/account actions.

Examples of mod scope:
- flagged post reviews
- appeals
- bans / moderation decisions
- moderation queue work
- clearing false-positive flags
- user-facing content moderation controls

Mods must NEVER get platform/system controls.
Mods must NEVER be able to:
- change signup mode
- change waitlist URL
- change backer claim mode
- change email sender mode
- run fulfillment imports/processing
- send confirmation blasts
- send reopen invite blasts
- generate backer codes
- run platform-wide ops actions
- mutate runtime settings that affect the platform as a whole

If a control changes global platform behavior or sends email at scale, it is NOT mod scope.

----------------------------------
ADMIN
----------------------------------
Admins can do everything a mod can do, plus bounded ops/support/system work that is NOT high-risk / high-blast-radius / architecture-level.

Admins can:
- inspect reservation/backer fulfillment state
- import username reservations
- process reservations
- search reservations
- reissue username claim codes
- run expired release sweeps
- inspect/revoke/cleanup backer codes
- manually grant backer badges in support cases
- view platform health/readiness
- overturn mod decisions

Admins must NOT get:
- root-only launch gating
- root-only platform-wide runtime mode changes
- root-only global blast actions
- root-only secure code-batch generation/export
- secret/env editing
- anything with broad enough blast radius to significantly affect the platform for all users

----------------------------------
ROOT
----------------------------------
Root can do everything admin and mod can do.
Root handles:
- platform-wide runtime controls
- launch gating
- rollout mode changes
- global blast actions
- secure fulfillment generation/export
- high-risk/high-impact system controls
- anything with broad blast radius
- overturning admin or mod decisions

So the privilege rule is:
- user moderation and user-facing moderation actions -> mod
- bounded ops/support workflows -> admin
- platform-wide runtime controls, global blasts, launch controls -> root

Do NOT blur these boundaries for convenience.

==================================================
EXISTING FILES / FOUNDATIONS TO INSPECT FIRST
==================================================

Before implementing, inspect and reuse patterns from these areas if they are still current:

Portal / privilege / routing foundation:
- `backend-logic/routes.js`
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/shared/contracts.js`

Runtime settings foundation:
- `backend-logic/roraArch/contracts/systemSettings.js`
- `backend-logic/migrations/053_system_settings.sql`
- existing signup-mode control surfaces in `backend-logic/roraArch/mainController.js`

Backer / mail / operational script surfaces:
- `backend-logic/roraArch/contracts/backerClaimCode.js`
- `backend-logic/roraArch/services/emailSender.js`
- `backend-logic/scripts/importUsernameReservationRequests.js`
- `backend-logic/scripts/processUsernameReservations.js`
- `backend-logic/scripts/sendUsernameReservationConfirmations.js`
- `backend-logic/scripts/sendUsernameReopenInvites.js`
- `backend-logic/scripts/reissueUsernameReservationClaimCode.js`
- `backend-logic/scripts/releaseExpiredUsernameReservations.js`
- `backend-logic/scripts/generateBackerCodes.js`
- `backend-logic/scripts/manageBackerCodes.js`
- `backend-logic/scripts/grantBackerBadge.js`

Other feature-flag/service examples worth studying only if useful:
- `backend-logic/verseArch/verseService.js`
- `backend-logic/roraArch/services/gifProxyService.js`

Do not touch more than needed.

==================================================
IMPLEMENTATION ORDER
==================================================

Implement the highest-risk / highest-blast-radius controls FIRST, then move down into lower-risk ops/support workflows.

For each new control added to the portal UI, include ONE short operator-friendly sentence explaining what it does.

==================================================
PHASE 1 — ROOT-ONLY HIGH-RISK / HIGH-BLAST-RADIUS CONTROLS
==================================================

These should be implemented first.

Use DB-backed runtime settings wherever appropriate.
Keep env fallback if the current system already relies on it.
Require explicit confirmation for broad actions.

----------------------------------
1. Signup mode control (root only)
----------------------------------
Build or extend the existing portal/system-settings control so root can switch:
- `waitlist_only`
- `public`

Requirements:
- use DB-backed runtime setting as the main operator path
- keep env fallback/default if current system still depends on it
- all runtime signup-mode resolution should go through one canonical resolver
- changing it in the portal must affect runtime behavior without redeploy
- login behavior must remain unaffected
- current waitlist/public signup behavior must remain correct

UI:
- show current resolved state
- add short explanation:
  “Controls whether new public account creation is open or temporarily routed to the waitlist.”
- require explicit confirmation before apply

Access:
- root only

----------------------------------
2. Waitlist URL control (root only)
----------------------------------
Build a DB-backed runtime setting for the waitlist destination URL.

Requirements:
- DB-backed setting first
- env fallback if appropriate
- validation for URL shape
- clear display of current resolved URL

UI:
- short explanation:
  “Sets the destination users are sent to when signup is temporarily closed.”
- explicit confirmation on save

Access:
- root only

----------------------------------
3. Backer claim rollout mode control (root only)
----------------------------------
Build a DB-backed runtime control for:
- `codes_only`
- `hybrid`
- `shared_key`

Requirements:
- reuse a canonical runtime setting pattern
- make sure all consumers use the same resolved mode source
- existing-user and signup redemption paths must remain consistent

UI:
- show current mode
- warning/help text for what each mode means
- short explanation:
  “Controls how backer claim validation behaves across signup and existing-user redemption.”
- confirmation required

Access:
- root only

----------------------------------
4. Email sender mode control + mail health (root only)
----------------------------------
Build a root-only mail control panel.

Runtime mode control:
- `log`
- `resend`

Health/readiness visibility:
- configured/missing status for required mail envs
- whether the system is ready to send
- optional test-send action if safe and straightforward

Do NOT expose raw secrets.

UI:
- short explanation:
  “Controls whether transactional email actions are logged only or actually sent to users.”

Access:
- root only

----------------------------------
5. Username reservation confirmation blast (root only)
----------------------------------
Wrap the existing confirmation workflow as a root-only portal batch action.

Requirements:
- preview counts before execution
- sample rows if useful
- dry-run summary where practical
- explicit confirmation
- audit logging with actor + input summary + result summary
- reuse existing logic instead of duplicating core business behavior

UI:
- short explanation:
  “Sends the initial reservation confirmation emails to users whose usernames have already been reserved.”

Access:
- root only

----------------------------------
6. Username reopen invite blast (root only)
----------------------------------
Wrap the existing reopen invite workflow as a root-only portal batch action.

Requirements:
- preview eligible count
- allow configuring claim-window days if the existing script supports it cleanly
- explicit confirmation
- audit log
- treat this as a serious high-blast-radius action because it starts claim windows and sends launch mail

UI:
- short explanation:
  “Sends reopening emails to reserved users, issues their claim codes, and starts their claim window.”

Access:
- root only

----------------------------------
7. Backer code generation + secure export (root only)
----------------------------------
Wrap existing backer code generation into a root-only portal workflow.

Requirements:
- preview requested batch parameters
- explicit confirmation
- safe one-time raw code handling
- audit logging
- do not create a general raw-code browser
- implement download/export only as necessary for the intended fulfillment workflow

UI:
- short explanation:
  “Generates new backer claim codes for fulfillment and prepares them for secure export.”

Access:
- root only

==================================================
PHASE 2 — ADMIN OPERATIONAL / SUPPORT WORKFLOWS
==================================================

These are bounded ops/support tools.
Admins can use them. Mods cannot.

----------------------------------
8. Username reservation CSV import (admin + root)
----------------------------------
Build a portal CSV upload/import workflow.

Requirements:
- validation preview
- row-error table
- source tagging
- commit button after preview
- no processing at upload time

UI:
- short explanation:
  “Imports post-campaign username reservation data before reservations are processed.”

Access:
- admin + root

----------------------------------
9. Username reservation processing (admin + root)
----------------------------------
Build a portal action to process pending reservation requests.

Requirements:
- preview counts by tier
- show likely follow-up outcomes where practical
- use existing processing logic
- confirmation
- audit logging

UI:
- short explanation:
  “Processes imported username requests into actual reservations using tier priority and backer order.”

Access:
- admin + root

----------------------------------
10. Username reservation search / inspect / detail (admin + root)
----------------------------------
Build a reservation search/detail workflow.

Filters:
- email
- username
- status
- source
- tier
- deadline
- request notes if relevant

UI:
- short explanation:
  “Search and inspect reservation records for support, fulfillment, and claim troubleshooting.”

Access:
- admin + root

Optional:
- if genuinely low-effort and useful, mods may get read-only visibility only
- no write actions for mods

----------------------------------
11. Username claim-code reissue (admin + root)
----------------------------------
Wrap the existing reissue support script/logic into a detail-page action.

Requirements:
- confirmation
- optional dry-run / no-email if safe
- audit logging
- preserve existing support semantics
- do not widen privilege beyond support/ops use

UI:
- short explanation:
  “Reissues a new claim code for an eligible reserved username and invalidates the previous one.”

Access:
- admin + root

----------------------------------
12. Expired username release sweep (admin + root)
----------------------------------
Build a bounded maintenance action.

Requirements:
- portal action for release sweep
- optionally surface last run status/result if low effort

UI:
- short explanation:
  “Releases expired unclaimed username reservations back into the public pool.”

Access:
- admin + root

----------------------------------
13. Backer code inspect / revoke / stats / cleanup (admin + root)
----------------------------------
Build an admin backer-ops console.

Requirements:
- inspect code state
- revoke with reason
- stats
- cleanup expired reservations
- audit actions
- reuse existing script/service semantics

UI:
- short explanation:
  “Inspects and manages backer claim-code state for fulfillment and support operations.”

Access:
- admin + root

----------------------------------
14. Manual backer badge grant (admin + root)
----------------------------------
Build a bounded support/admin manual grant flow.

Requirements:
- user lookup
- dry-run preview if straightforward
- audit note required
- reuse existing manual-grant logic where present

UI:
- short explanation:
  “Manually grants the backer badge in special support cases where automated claim flow is not the right tool.”

Access:
- admin + root

==================================================
PHASE 3 — MOD-SAFE USER-FACING MODERATION IMPROVEMENTS
==================================================

Mods stay out of platform operations.
Only give them controls useful for actual moderation work.

----------------------------------
15. Bulk false-positive flag clearing (mod + admin + root)
----------------------------------
Build a selection-mode bulk moderation action for clearing flagged posts believed to be false alarms.

Requirements:
- inspect current single-item moderation semantics first
- bulk action must match existing single-item meaning exactly:
  “clear false-positive / remove flag / restore normal moderation state”
- do NOT invent a destructive mass-delete path unless the current single-item action already does that
- selection mode or checkboxes
- confirmation
- success/failure feedback
- audit logging

UI:
- short explanation:
  “Clears selected flagged posts as false alarms in one action instead of reviewing them one by one.”

Access:
- mod + admin + root

----------------------------------
16. Optional read-only operational visibility for mods
----------------------------------
If low effort and truly useful, add read-only status cards for mods only:
- current signup mode
- whether reservation claim window is open
- high-level operational banner/state

No write controls.
No fulfillment actions.
No blast actions.

==================================================
PHASE 4 — HEALTH / READINESS DASHBOARD
==================================================

Build this after the controls above.

----------------------------------
17. Platform readiness dashboard (admin + root)
----------------------------------
Build a health/readiness dashboard summarizing launch-critical platform readiness.

Examples:
- signup mode state
- waitlist URL configured/missing
- mail mode + readiness
- backer claim mode
- username reservation schema/data readiness
- backer ads schema readiness
- key batch workflow readiness / last-run info where feasible

Important:
- visibility only, not secret exposure
- show configured/missing, ready/not ready, last-run status where useful

UI:
- short explanation:
  “Shows whether the platform’s launch-critical systems are configured and ready without requiring shell access.”

Access:
- admin + root
- root may have fuller mutation paths elsewhere; dashboard here is primarily visibility

==================================================
IMPLEMENTATION PATTERNS TO USE
==================================================

Use the patterns recommended by the report:

Pattern 1: DB-backed runtime settings
Use for:
- signup_mode
- waitlist_url
- backer_claim_mode
- email_sender_mode

Store in:
- existing `system_settings` structure/pattern

Pattern 2: Portal workflow wrapping existing script/service logic
Use for:
- CSV import
- reservation processing
- claim-code reissue
- release sweep
- backer code cleanup
- manual badge grant
- confirmation / reopen blasts
- code generation/export

Requirements:
- preview when possible
- dry-run when possible
- explicit confirmation
- audit log with actor + inputs + summary

Pattern 3: Health/readiness cards
Use for:
- mail readiness
- schema blockers
- integration readiness
- launch-critical visibility

==================================================
CONTROLS THAT MUST STAY OUT OF THE PORTAL
==================================================

Do NOT expose:
- secret env values
- generic env editing
- arbitrary SQL
- arbitrary migrations
- boot-time trust-boundary config
- debug/diagnostic escape hatches as normal controls

Examples that must stay out:
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL`
- `RESEND_API_KEY`
- `SESSION_SECRET`
- callback origins / trust wiring
- arbitrary migration runner
- arbitrary SQL console

The portal should manage operator-facing controls, not become an infrastructure shell.

==================================================
ACTION / PRIVILEGE KEYS
==================================================

If new action keys are required, use these as the target model:

ROOT:
- `configure_signup_mode`
- `configure_waitlist_url`
- `configure_backer_claim_mode`
- `configure_email_sender_mode`
- `send_test_email`
- `execute_username_confirmation_blast`
- `execute_username_reopen_blast`
- `generate_backer_code_batch`

ADMIN (+ root):
- `execute_username_import`
- `execute_username_processing`
- `view_username_reservations`
- `reissue_username_claim_code`
- `execute_username_release_sweep`
- `view_backer_fulfillment`
- `revoke_backer_code`
- `cleanup_backer_code_reservations`
- `grant_backer_badge_manual`
- `view_platform_health`

MOD (+ admin + root where relevant):
- bulk false-positive flagged-post clearing
- user moderation / content moderation actions only

Do NOT give mods system-setting write access.
Do NOT give admins root-only blast/launch/platform-wide controls.
Do NOT let privilege boundaries drift.

==================================================
IMPLEMENTATION STRATEGY
==================================================

Work in this order:
1. root runtime settings surfaces
2. root blast controls
3. admin username ops and backer ops
4. mod-safe bulk moderation tool
5. readiness dashboard

Do the hardest / highest-risk / highest-blast-radius work first and move downward.

==================================================
VERIFICATION
==================================================

Verify:
- privilege boundaries are correctly enforced
- mods cannot access platform/system controls
- admins can access bounded ops but not root-only launch/global controls
- root can access everything intended
- DB-backed setting changes affect runtime behavior correctly
- blast controls require confirmation and log actions
- CSV import/process/reissue flows work through the portal
- bulk false-positive clearing matches existing single-item moderation semantics
- readiness dashboard reflects real state

Run relevant checks/builds and report clearly:
- files changed
- action keys added/changed
- schema/settings changes
- how each phase was implemented
- any remaining gaps or caveats

==================================================
IMPORTANT
==================================================

For every new control added to the portal UI:
- include one short sentence explaining what it does
- keep the wording simple and operator-friendly

Do not overdesign.
Do not overabstract.
Do not flatten privilege boundaries.
Use the current codebase’s best patterns and make careful implementation choices.