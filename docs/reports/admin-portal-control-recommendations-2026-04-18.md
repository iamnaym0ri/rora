# Rora Admin Portal Control Recommendations

Date: 2026-04-18

## Goal

Identify which operational controls in Rora should be moved into the admin portal so management does not need to keep editing code, flipping env vars, or running shell scripts for normal platform operations.

## Scope

Reviewed:
- current privileged portal routing and tier model
- DB-backed runtime settings support
- env-driven platform switches
- manual script-driven operational workflows for username reservations and backer fulfillment
- selected feature-flag style platform toggles

Key files reviewed:
- `backend-logic/routes.js`
- `backend-logic/moderationArch/privilege/privilegePolicyGate.js`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/shared/contracts.js`
- `backend-logic/roraArch/contracts/systemSettings.js`
- `backend-logic/migrations/053_system_settings.sql`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/contracts/backerClaimCode.js`
- `backend-logic/roraArch/services/emailSender.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/roraArch/services/gifProxyService.js`
- `backend-logic/scripts/importUsernameReservationRequests.js`
- `backend-logic/scripts/processUsernameReservations.js`
- `backend-logic/scripts/sendUsernameReservationConfirmations.js`
- `backend-logic/scripts/sendUsernameReopenInvites.js`
- `backend-logic/scripts/reissueUsernameReservationClaimCode.js`
- `backend-logic/scripts/releaseExpiredUsernameReservations.js`
- `backend-logic/scripts/generateBackerCodes.js`
- `backend-logic/scripts/manageBackerCodes.js`
- `backend-logic/scripts/grantBackerBadge.js`

## Executive summary

Rora already has the right foundation for a stronger admin portal:
- a hidden privileged portal mounted in `backend-logic/routes.js`
- a real privilege tier model in `mod`, `admin`, `root`
- audited action gating in `privilegePolicyGate.js`
- DB-backed runtime system settings in `system_settings`

That means the next step should not be “make the portal edit arbitrary env vars.”

The better pattern is:
- move operator-facing runtime choices into audited DB-backed settings
- wrap shell-script workflows behind explicit portal actions with preview and confirmation
- expose env-backed integrations as health/readiness panels, not editable secret fields

## Current portal baseline

What is already wired:
- moderation queue and user moderation flows
- appeal, bug report, feedback, audit, and privileged-account management
- emergency platform controls
- runtime signup mode control via `/system-settings/signup-mode`

What is not yet wired, but clearly should be:
- waitlist destination control
- backer claim rollout mode control
- email delivery mode and email-system health
- username reservation campaign operations
- backer fulfillment operations
- platform readiness dashboards for non-secret dependencies

## Tier model to use

Use the existing privilege tiers already defined in the codebase:
- `root`: global platform control, launch gating, security-sensitive bulk actions
- `admin`: operational workflows, fulfillment tooling, reversible support actions
- `mod`: no write access for platform ops; optional read-only status visibility only

Important recommendation:
- Do not overload `mod` with platform operations.
- If Rora later needs heavier customer-support tooling, add a future dedicated `support` or `ops_support` tier rather than giving Mods non-moderation powers.

## Recommended controls by tier

### Root-only: build these first

These are high-leverage operator controls that currently depend on env changes or shell execution and have platform-wide blast radius.

| Priority | Control | Current manual path | Recommended portal surface | Why Root |
|---|---|---|---|---|
| P0 | Waitlist URL override | `RORA_WAITLIST_URL` in `mainController.js` | Extend the existing signup-mode page to manage both `signup_mode` and `waitlist_url` | This changes the public signup funnel for everyone |
| P0 | Backer claim rollout mode | `BACKER_CLAIM_MODE` in `backerClaimCode.js` | New runtime setting: `codes_only`, `hybrid`, `shared_key`, with warning text | This changes claim behavior across signup and settings flows |
| P0 | Email sender mode and health | `EMAIL_SENDER_MODE` in `emailSender.js` | Root-only mail control panel with current mode, config health, and test-send action | Real outbound mail is a platform-wide irreversible action |
| P0 | Username reopen invite blast | `sendUsernameReopenInvites.js` | Root-confirmed batch action with counts preview, sample rows, day-window parameter, and audit trail | This sends high-volume launch mail and activates claim windows |
| P0 | Username confirmation blast | `sendUsernameReservationConfirmations.js` | Root-confirmed batch action with preview and dry-run summary | This is a bulk email campaign with real user impact |
| P1 | Backer code generation and secure export | `generateBackerCodes.js` | Root-only “generate batch” flow with CSV download, source label, tier selection, and one-time download handling | Raw codes are effectively fulfillment credentials |
| P1 | Platform readiness dashboard | currently shell checks and ad hoc DB inspection | Root/Admin dashboard for “configured/missing” and “ready/not ready” health | Root needs a single place to see launch blockers without shell access |

Notes:
- `signup_mode` is already the model to follow. The same `system_settings` pattern should be reused for `waitlist_url`, `backer_claim_mode`, and `email_sender_mode`.
- Root-only actions should require explicit confirmation. For the most destructive or broadest actions, step-up auth should be considered, matching the portal’s existing emergency-control posture.

### Admin: operational workflows and support tooling

These are the tools that should remove day-to-day shell usage for fulfillment and support, while staying below Root-only launch controls.

| Priority | Control | Current manual path | Recommended portal surface | Why Admin |
|---|---|---|---|---|
| P0 | Username reservation CSV import | `importUsernameReservationRequests.js` | CSV upload with validation preview, row-error table, source tagging, and commit button | High-ops value, reversible before processing, not a platform toggle |
| P0 | Username reservation processing | `processUsernameReservations.js` | “Process pending” action with preview counts by tier and `needs_followup` summary | Core fulfillment workflow, but narrower blast radius than bulk mail |
| P0 | Username reservation search and inspection | manual DB queries | Search/filter page by email, username, status, source, tier, deadline, request notes | Support and ops need inspection more often than writes |
| P0 | Username claim-code reissue | `reissueUsernameReservationClaimCode.js` | Reservation detail action: reissue code, optional email send, audit notes | Classic support workflow and already well-bounded |
| P1 | Expired username release sweep | `releaseExpiredUsernameReservations.js` | Safe rerun action plus last-run status and released-count result | Good admin maintenance action; should also be schedulable |
| P1 | Backer code inspect / revoke / stats / cleanup | `manageBackerCodes.js` | Code operations console with inspect, revoke-with-reason, stats, cleanup-expired-reservations | Mature support/ops workflow; reversible or auditable |
| P1 | Manual backer badge grant | `grantBackerBadge.js` | User lookup + grant flow with audit note and dry-run preview | Good support fallback for existing-user issues |
| P1 | Campaign dashboards | manual DB inspection | Admin dashboard for counts: pending requests, reserved, follow-up needed, invites sent, active/redeemed/revoked codes | Reduces dependence on direct SQL and log scanning |

Notes:
- I would keep “single-user support actions” in Admin, and “global blast actions” in Root.
- If a future support tier is added, `username reissue`, `reservation search`, and possibly `manual backer grant` are the first controls to downgrade from Admin.

### Mod: read-only only, if needed

I do not recommend granting Mods write access to platform operations.

Optional read-only additions for Mods:
- current signup mode
- emergency state
- whether username reservation campaign mail has started
- top-level operational banners like “signup waitlist-only” or “reservation claim window open”

Reason:
- Mods already carry content and account moderation risk.
- Mixing moderation powers with fulfillment or launch controls creates the wrong operational boundary.

## Recommended implementation order

### Wave 1

Build first because these remove the most operator pain with the least architecture churn:

1. Extend `system_settings` beyond `signup_mode`
2. Add Root portal controls for:
- `waitlist_url`
- `backer_claim_mode`
- `email_sender_mode`
3. Add Admin username ops pages:
- import
- process
- search/filter/detail
- reissue
4. Add Root batch-mail execution pages:
- confirmations
- reopen invites
5. Add Admin backer ops pages:
- stats
- inspect
- revoke
- cleanup
- manual grant

### Wave 2

Add health/readiness surfaces:

1. Platform readiness dashboard
2. Mail configuration health
3. Backer fulfillment readiness
4. Username campaign readiness
5. Schema-readiness checks for portal-managed features

### Wave 3

Add lower-priority feature flags as platform maturity grows:

| Control | Current manual path | Recommended tier | Notes |
|---|---|---|---|
| Curated seed feed enablement | `AESTHETIC_CURATED_SEEDS_ENABLED` / `VERSE_SEED_FEED_BLEND_ENABLED` in `verseService.js` | Root | Good global feature flag candidate |
| GIPHY proxy enablement and defaults | `GIPHY_PROXY_ENABLED`, `GIPHY_DEFAULT_RATING`, `GIPHY_DEFAULT_LANG` in `gifProxyService.js` | Root | Useful product-safety toggle, but not urgent |
| Scheduled job visibility | package scripts and cron jobs | Admin read-only | Show last run, last success, next run, error state before adding manual reruns |

## Controls that should stay out of the admin portal

These should remain in Railway/env or the deploy pipeline, not become normal editable portal settings.

### Secrets

Keep out of the portal:
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL`
- `SUPABASE_JWT_SECRET`
- `RESEND_API_KEY`
- `LIVEKIT_API_SECRET`
- `SPOTIFY_CLIENT_SECRET`
- `GIPHY_API_KEY`
- `PEXELS_API_KEY`
- `EMBED_WORKER_TOKEN`
- `SESSION_SECRET`
- `PRIV_TOTP_ENCRYPTION_KEY`

Reason:
- these are credentials, not operator toggles
- they belong in secret management, not app-level settings UI

### Boot-time or routing config

Keep out of the portal:
- `PRIV_PORTAL_TOKEN`
- callback URLs
- frontend/backend origin URLs
- storage bucket wiring
- Redis and DB connectivity settings

Reason:
- these affect mount paths, trust boundaries, or deployment wiring
- changing them safely usually requires coordinated deploy behavior, not runtime UI mutation

### Debug and escape-hatch flags

Keep out of normal admin control:
- `OAUTH_DEBUG`
- `OAUTH_TRIPWIRE_ENABLED`
- `ACTIVITY_DEBUG`
- `RORA_ALLOW_MAIN_RUNTIME_FALLBACK`

Reason:
- these are diagnostic or fallback switches, not normal operator controls
- if any need runtime access, they should live behind a separate short-lived Root-only diagnostics workflow with TTL, not a persistent settings page

### Arbitrary migrations or SQL

Do not turn the portal into a generic migration runner or SQL console.

Better pattern:
- keep migrations in deploy or controlled maintenance workflows
- expose readiness checks in the portal
- expose narrow corrective actions only where they are intentionally designed and audited

Reason:
- arbitrary schema mutation is too powerful, too hard to validate, and too easy to misuse

## Best-fit implementation pattern

Use three patterns depending on the control type.

### Pattern 1: DB-backed runtime setting

Use for:
- enums
- booleans
- small strings
- operator-selected rollout modes

Examples:
- `waitlist_url`
- `backer_claim_mode`
- `email_sender_mode`

Store in:
- `system_settings`

### Pattern 2: Portal workflow wrapping an existing script/service

Use for:
- CSV imports
- batch processing
- one-off support actions
- scheduled maintenance reruns

Examples:
- username import/process
- reissue claim code
- backer code cleanup
- manual badge grant

Portal requirements:
- preview mode
- dry-run output where possible
- explicit confirmation
- audit log event with actor, inputs, and result summary

### Pattern 3: Health/readiness cards

Use for:
- secrets-backed integrations
- launch blockers
- schema prerequisites
- background worker availability

Examples:
- email configured/missing
- backer ads schema present/missing
- embed worker reachable/unreachable
- LiveKit configured/missing

## Suggested new portal action keys

If this is implemented in the current privilege framework, these are the most useful new action names to add:

- `configure_waitlist_url` → `root`
- `configure_backer_claim_mode` → `root`
- `configure_email_sender_mode` → `root`
- `send_test_email` → `root`
- `execute_username_import` → `admin`
- `execute_username_processing` → `admin`
- `view_username_reservations` → `admin`
- `reissue_username_claim_code` → `admin`
- `execute_username_confirmation_blast` → `root`
- `execute_username_reopen_blast` → `root`
- `execute_username_release_sweep` → `admin`
- `view_backer_fulfillment` → `admin`
- `generate_backer_code_batch` → `root`
- `revoke_backer_code` → `admin`
- `cleanup_backer_code_reservations` → `admin`
- `grant_backer_badge_manual` → `admin`
- `view_platform_health` → `admin`

## Final recommendation

Rora should expand the admin portal by moving operator-facing runtime state and fulfillment workflows into audited portal actions, not by exposing general env editing.

If I had to pick the highest-value build order:

1. Root runtime settings: waitlist URL, backer claim mode, email sender mode
2. Admin username operations: import, process, inspect, reissue
3. Root blast actions: confirmation send, reopen invite send
4. Admin backer operations: inspect, revoke, cleanup, manual grant
5. Admin/Root readiness dashboard for integrations and schema blockers

That path makes the admin portal meaningfully more powerful while preserving clean boundaries:
- Root owns launch and global blast controls
- Admin owns day-to-day ops and support workflows
- Mod stays out of platform operations
- secrets and migrations stay out of the portal
