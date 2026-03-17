# Rora — Global Moderation + Privilege Tier System: Full Implementation Brief

**Prepared for:** Claude Code  
**Date:** 2026-03-16  
**Project:** Platform-wide content moderation system + privilege tier access system across Rora Main and all Verses  
**Supersedes:** rora-moderation-implementation-brief.md (2026-03-14)

---

## Overview

You are building two deeply intertwined systems that must be designed and implemented together:

1. **The Global Moderation System** — a platform-wide content enforcement layer that sits underneath both Rora Main and every Verse simultaneously. It intercepts content at write time, filters it at read time, and manages the full lifecycle of harmful content removal.

2. **The Privilege Tier System** — a hardened, hidden access control architecture that gives privileged human operators (Root, Admin, Mod) the ability to interact with, manage, and override the moderation system. These two systems are not separable. The moderation system produces state and queues that require human operators to act on them. The privilege system is the cockpit for that engine.

Both systems share a backend domain, share audit infrastructure, and expose a completely separate, hidden frontend portal that has no visible connection to the regular Rora product.

---

## Part 1: The Moderation System

### The Single Most Important Thing to Understand

Rora does **not** have two separate backends. It has **one Express app** (`backend-logic/server.js`) that mounts both architectures on the same process, the same session auth, and the same database.

Verse and Main both write to and read from the same tables:
- `rora_posts` — all posts, from both architectures
- `rora_comments` — all comments, from both architectures
- `rora_post_likes` — all likes

A moderation system that only lives inside the Verse layer, or only inside the Main layer, will be bypassed. Main reads Verse content directly. A hidden Verse post can re-surface in Main's joined-verse feed. Enforcement must live at the shared data layer, not at a route layer or UI layer.

The moderation core must live at:

```
backend-logic/moderationArch/
```

Both Main and Verse import from this domain. The privilege system lives here too:

```
backend-logic/moderationArch/moderation/      ← moderation engine
backend-logic/moderationArch/privilege/       ← privilege tier system
backend-logic/moderationArch/shared/          ← shared contracts, audit, utils
```

---

### Repo Structure Reference

#### Entry points

| File | Role |
|---|---|
| `backend-logic/server.js` | Single Express app. Shared session, CSRF, middleware |
| `backend-logic/routes.js` | Mounts `/rora/main` and `/verses` into same app |
| `backend-logic/roraArch/mainController.js` | Main backend entry |
| `backend-logic/verseArch/verseController.js` | Verse backend entry |

#### Verse backend (one set of files covers ALL verses)

| File | Role |
|---|---|
| `backend-logic/verseArch/verseService.js` | All verse operations |
| `backend-logic/verseArch/verseModel.js` | Verse data access |
| `backend-logic/shared/sharedModels.js` | Write helpers used by BOTH Main and Verse |

#### Main backend

| File | Role |
|---|---|
| `backend-logic/roraArch/services/mainContentService.js` | Main post creation/retrieval |
| `backend-logic/roraArch/services/messagingService.js` | Main DM send/receive |
| `backend-logic/roraArch/services/contentDeliveryService.js` | Joined-verse feed |
| `backend-logic/roraArch/services/feedInteractionService.js` | Feed interaction writes |
| `backend-logic/roraArch/services/lookIntoService.js` | Main view of Verse DMs |
| `backend-logic/roraArch/services/verseBridgeService.js` | Main ↔ Verse DM bridge |
| `backend-logic/roraArch/services/subaccountContentService.js` | Main overview of verse content |

#### Contracts

| File | Role |
|---|---|
| `backend-logic/roraArch/contracts/contentPacket.js` | Content packet for Main renderers |
| `backend-logic/roraArch/contracts/rendererRegistry.js` | Renderer selection |
| `backend-logic/roraArch/contracts/verseCapabilityGate.js` | Verse capability controls |

#### Existing related docs (read before starting)

- `docs/deepArchitechtureWork.md`
- `docs/rora-main-v2-step1-handoff.md`
- `docs/verse-settings-ui-handoff-2026-03-07.md`
- `docs/settings-beta-readiness-deep-scan-2026-03-07.md`

---

### What Already Exists (and What Doesn't)

**Exists — but is NOT moderation:**
- `user_blocks` — personal safety tool only
- Privacy/visibility controls — who can see, not what's allowed
- Per-post interaction policy — author preference, not enforcement

**Does not exist (you are building all of this):**
- Content reports
- Moderation queue and review workflow
- Automated harmful-content detection
- Quarantine / removal / soft-hide states
- Moderation audit history
- Privilege tiers and privileged access control
- Hidden admin portal
- Any platform-wide enforcement layer

---

### Moderation Database Tables

**`moderation_subject_state`** — canonical moderation record for every piece of content

```
id                    uuid, primary key
subject_type          enum: post | comment | main_dm_message | verse_dm_message | verse_chat_message | user_profile | verse_profile
subject_id            the row ID in the source table
origin_architecture   enum: main | verse
verse_type            nullable — which verse, if verse-origin
owner_user_id         fk → users
owner_subaccount_id   nullable, fk → verse_sub_accounts
visibility_state      enum: visible | soft_hidden | quarantined | removed
decision_state        enum: clean | flagged | pending_review | actioned
reason_codes          jsonb array
confidence_scores     jsonb object
policy_version        fk → moderation_policy_versions
actioned_by           nullable, fk → privileged_accounts
created_at
updated_at
```

**`content_reports`** — user-submitted reports

```
id                        uuid, primary key
reporter_user_id          fk → users
reporter_subaccount_id    nullable, fk → verse_sub_accounts
subject_type
subject_id
origin_architecture
verse_type
reason_code               enum (see reason codes below)
details                   text, nullable
status                    enum: open | under_review | resolved_action | resolved_no_action | escalated
resolved_by               nullable, fk → privileged_accounts
created_at
resolved_at               nullable
```

**`moderation_events`** — immutable audit log. Never update, only insert.

```
id                uuid, primary key
subject_type
subject_id
event_type        enum: auto_flagged | auto_removed | auto_quarantined | reported | reviewed | cleared | soft_hidden | quarantined | removed | escalated | appealed | restored | account_restricted | account_banned
actor_type        enum: system | user | mod | admin | root
actor_id          nullable — privileged_account id or user id depending on actor_type
previous_state    jsonb snapshot
new_state         jsonb snapshot
reason_codes      jsonb
ip_address        nullable, for privileged actor actions
session_id        nullable, for privileged actor actions
policy_version
created_at
```

**`moderation_policy_versions`** — versioned platform-wide policy config. Edited only by Root.

```
id               uuid, primary key
version          semver string
policy_config    jsonb — thresholds, classifier toggles, auto-action rules
created_by       fk → privileged_accounts (root tier only)
is_active        boolean
created_at
activated_at     nullable
```

**Reason code enum (use consistently across reports and events):**
```
illegal_content | csam | credible_threat | doxxing | targeted_harassment |
spam | coordinated_abuse | self_harm | misinformation | adult_policy_violation |
impersonation | copyright | other
```

---

### Moderation Modules to Build

| Module | Path | Responsibility |
|---|---|---|
| `moderationPolicyService` | `moderationArch/moderation/policyService.js` | Load active policy version, expose thresholds and rules |
| `moderationDecisionService` | `moderationArch/moderation/decisionService.js` | Evaluate a normalized subject, return a decision |
| `moderationRepository` | `moderationArch/moderation/repository.js` | All reads/writes to moderation tables |
| `moderationSubjectNormalizer` | `moderationArch/moderation/subjectNormalizer.js` | Convert any content type into canonical subject shape |
| `moderationReadFilter` | `moderationArch/moderation/readFilter.js` | Filter/annotate read responses by moderation state |
| `reportingService` | `moderationArch/moderation/reportingService.js` | Handle user-submitted reports, threshold checks |
| `moderationContracts` | `moderationArch/shared/contracts.js` | Shared type definitions used by Main, Verse, and privilege system |
| `moderationAudit` | `moderationArch/shared/audit.js` | Write-only audit event helper used across all moderation and privilege actions |

---

### Subject Normalization Model

Every content type is normalized into this shape before evaluation:

```
subject_type
subject_id
origin_architecture      (main | verse)
verse_type               (nullable)
user_id
verse_subaccount_id      (nullable)
content_kind             (post | comment | main_dm | verse_dm | verse_chat | profile)
text_payload
media_payload
metadata_snapshot
created_at
```

Subject type mapping:

| Source table | subject_type |
|---|---|
| `rora_posts` | `post` |
| `rora_comments` | `comment` |
| `main_messages` | `main_dm_message` |
| `dm_messages` | `verse_dm_message` |
| `verse_chat_messages` | `verse_chat_message` |
| root user profile row | `user_profile` |
| `verse_sub_accounts` profiledata | `verse_profile` |

---

### Write-Time Hooks (Enforcement on Content Creation)

Intercept these service functions **before or immediately after persistence**. Normalize the submission, call `moderationDecisionService`, and act on the result before returning to the caller.

**Highest priority:**

| Service | Function |
|---|---|
| `mainContentService` | `createContent` |
| `mainContentService` | `createInteraction` |
| `messagingService` | `sendMessage` |
| `verseService` | `createAestheticPost` |
| `verseService` | `updateAestheticPost` |
| `verseService` | `createVersePostComment` |
| `verseService` | `sendDmMessage` |
| `verseService` | `sendChatMessage` |

**Also hook (shared write layer):**

| File | Function |
|---|---|
| `sharedModels.js` | `createInteraction` |
| `sharedModels.js` | `createVersePost` |
| `verseBridgeService` | `replyToVerseDm` |
| `lookIntoService` | `sendLookIntoMessage` |

> **Warning:** `sharedModels.js` is called by both Main and Verse directly. Wrap these shared primitives so moderation cannot be bypassed via direct model imports.

---

### Read-Side Filtering

Every content retrieval path checks `moderation_subject_state` before returning content.

**Main read paths:**

| Service | Function |
|---|---|
| `mainContentService` | `listContent`, `getContent` |
| `contentDeliveryService` | `getJoinedVerseFeed` |
| `messagingService` | thread retrieval |
| `lookIntoService` | summary and thread retrieval |
| `verseBridgeService` | verse thread preview |
| `subaccountContentService` | overview content bridges |

**Verse read paths:**

| Service | Function |
|---|---|
| `verseService` | `getFeed`, `getFeedItem` |
| `verseService` | `getAestheticPost`, `getVersePostComments` |
| `verseService` | `getDmMessages`, `getChatMessages` |

**Visibility rules by state:**

| State | Normal viewer | Owner | Mod | Admin | Root |
|---|---|---|---|---|---|
| `removed` | Stripped body only | "Removed" notice | Full + audit | Full + audit | Full + audit |
| `quarantined` | Not returned | "Under review" notice | Full + audit | Full + audit | Full + audit |
| `soft_hidden` | Omitted from feeds/search | May see own content | Full + audit | Full + audit | Full + audit |
| `pending_review` | Not returned | "Under review" notice | Full + audit | Full + audit | Full + audit |

---

### Contract Extensions

Add these fields to `contentPacket`, Look Into contracts, and Overview contracts:

```
moderationState       (visible | soft_hidden | quarantined | removed)
reportable            (boolean — false if already reported by this viewer)
reportTarget          ({ subject_type, subject_id, origin_architecture, verse_type })
viewerVisibility      (what the current viewer is allowed to see)
removalReasonCode     (only sent to owner/moderator contexts)
```

---

### Synchronous vs Asynchronous Moderation

**Synchronous (inline at write time):**
- Text pattern matching and blocklist checks
- Rate and abuse heuristics
- Hard policy rules (CSAM patterns, illegal content signals)
- Report threshold checks

**Asynchronous (queued post-write):**
- Media scanning
- Higher-cost classifiers
- Human review queue (feeds `pending_review` state)

Content may be initially `visible` then transition to `quarantined` or `removed` after async review. The read-side filter catches it on every read regardless of when the state changed.

---

### Protect Recommendation Systems

Moderated content must not continue contributing to Verse's taste-learning and ranking infrastructure (`verse_feed_events`, `verse_feed_post_features`, `verse_feed_user_profiles`, embedding jobs) or Main's recommendation surfaces. Specifically:
- Removed or quarantined content must be excluded from feed ranking candidate pools
- Report volume should be available as a ranking dampener
- Moderated content must not generate downstream activity or inbox events

---

### Report UI Surface List

Add a report action (e.g. `...` menu → "Report") to:
- Main content cards and detail views
- Main message thread items
- Main joined-verse feed cards
- Verse post focus and feed items
- Verse comment items
- Verse DM messages
- Verse chat messages
- User profiles and verse subaccount profiles

The UI sends only: `{ subject_type, subject_id, origin_architecture, verse_type, reason_code, details }`. No policy logic in the frontend.

---

## Part 2: The Privilege Tier System

### Architecture Overview

The privilege system is a completely separate access control domain that coexists with Rora's regular user auth but never touches it. Privileged accounts are not regular Rora users with elevated permissions — they are a distinct account type stored in their own table, authenticated through their own flow, and managed entirely through their own session infrastructure.

The frontend entry point is a **hidden portal** — a secret path with no links to it anywhere in the regular product. Accessing it shows a completely separate login page. The path itself is configurable by Root and stored server-side. It should not be a guessable string.

```
backend-logic/moderationArch/privilege/
  privilegeAccountModel.js      ← privileged account storage and credential management
  privilegeAuthService.js       ← authentication, session, MFA
  privilegeSessionMiddleware.js ← per-request privilege session validation + tier enforcement
  privilegeAuditService.js      ← logs every privileged action with immutable records
  privilegePolicyGate.js        ← action-level tier enforcement (what each tier can do)
  privilegeManagementService.js ← CRUD for privileged accounts (Root only for Admin, Admin for Mods)
  emergencyService.js           ← platform kill switch and emergency controls (Root only)
```

---

### The Three Tiers

#### Root

The highest tier. Maximum of **3 accounts** — this limit is enforced at the database level with a constraint, not just in application logic. Root accounts are ideally held by 1 person and only expanded to 2-3 for continuity purposes.

Root can do **everything**, including things no other tier can touch:

- Full moderation control (review, action, restore, override any decision made by any tier)
- Promote users to Admin tier / demote or permanently revoke Admin accounts
- View and manage all Admin and Mod accounts
- Full audit log access including Admin and Root-level actions
- Platform kill switch — disable all writes platform-wide or initiate full lockdown (see Emergency Controls)
- Modify platform-wide moderation policy (`moderation_policy_versions`)
- Configure the hidden portal path
- Set IP allowlists for Root and Admin tiers
- Revoke any active privileged session including other Admin/Mod sessions
- Configure MFA requirements per tier
- Export full audit data
- Backfill moderation state on historical content
- Adjust privileged account credential policies

Root actions that affect platform state (kill switch, policy change, account promotion/demotion) require **step-up re-authentication**: the Root user re-enters their password and TOTP code at the moment of the action, even if already in an active session. This is enforced at the middleware level, not the UI level.

Root sessions expire after **4 hours** of inactivity. Hard maximum session duration of **8 hours** regardless of activity.

#### Admin

Accounts promoted by Root. No hard maximum count but should be kept small and deliberate. Admins have broad moderation authority but cannot touch platform infrastructure or other Admin accounts.

Admin can:

- Review and action any content in the moderation queue (clear, soft_hide, quarantine, remove)
- Reverse automated moderation decisions on any content
- Permanently ban users platform-wide
- Temporarily restrict user accounts (post rate limits, DM restrictions, verse access restrictions)
- Promote users to Mod tier / demote or revoke Mod accounts
- View full moderation audit log (moderation events only, not Admin/Root management events)
- View and assign the review queue to specific Mods
- Adjust policy thresholds within Root-defined bounds (cannot create new policy versions — that's Root only)
- Handle escalated reports from Mods
- Access platform-wide moderation stats and dashboards
- View any user's report history and moderation record

Admin **cannot**:
- Touch other Admin accounts
- Access platform kill switch or emergency controls
- Change the portal path or IP allowlists
- View Root-level audit actions
- Create or activate new policy versions

Admin sessions expire after **4 hours** of inactivity. Hard maximum of **8 hours**.

#### Mod

Accounts promoted by Admins. This is the frontline review tier — many accounts, limited scope.

Mod can:

- View the moderation review queue (their assigned subset or full queue, depending on Admin configuration)
- Action `pending_review` content: clear it (mark visible), soft_hide it, or escalate it to Admin
- Handle user reports: close as resolved with action, close as no action needed, or escalate to Admin
- Temporarily restrict users (short duration only — e.g. up to 24 hours, configurable by Admin)
- View audit events for content they have personally actioned
- View a limited content report history for context when reviewing

Mod **cannot**:
- Permanently ban users (escalate to Admin)
- Reverse decisions made by Admin or Root
- Access platform policy config
- View other Mods' action histories
- Access any Admin or Root-level functionality
- Promote or demote any privileged account

Mod sessions expire after **2 hours** of inactivity. Hard maximum of **4 hours**.

---

### Privilege Tier Capability Matrix

| Action | Mod | Admin | Root |
|---|---|---|---|
| Review pending content queue | ✓ | ✓ | ✓ |
| Clear flagged content | ✓ | ✓ | ✓ |
| Soft-hide content | ✓ | ✓ | ✓ |
| Quarantine content | — | ✓ | ✓ |
| Remove content | — | ✓ | ✓ |
| Escalate to Admin | ✓ | — | — |
| Handle user reports | ✓ | ✓ | ✓ |
| Temp restrict user (short) | ✓ | ✓ | ✓ |
| Temp restrict user (long) | — | ✓ | ✓ |
| Permanently ban user | — | ✓ | ✓ |
| Reverse automated decisions | — | ✓ | ✓ |
| Reverse Mod decisions | — | ✓ | ✓ |
| Reverse Admin decisions | — | — | ✓ |
| Promote/revoke Mods | — | ✓ | ✓ |
| Promote/revoke Admins | — | — | ✓ |
| View mod audit log | own actions | full | full |
| View admin/root audit log | — | — | ✓ |
| Adjust policy thresholds | — | within bounds | full |
| Create new policy version | — | — | ✓ |
| Platform kill switch | — | — | ✓ |
| Configure portal path | — | — | ✓ |
| Set IP allowlists | — | — | ✓ |
| Revoke privileged sessions | — | Mods only | all |
| Export audit data | — | — | ✓ |
| Backfill moderation state | — | — | ✓ |

---

### Privileged Account Database Tables

**`privileged_accounts`**

```
id                    uuid, primary key
username              unique, not the user's Rora username
password_hash         bcrypt with cost factor ≥ 14
totp_secret           encrypted at rest
tier                  enum: root | admin | mod
status                enum: active | suspended | revoked
linked_user_id        nullable — may optionally link to a Rora user account for identity context but confers NO privileges to that user account
ip_allowlist          jsonb array of CIDR ranges (used for root/admin tier enforcement)
promoted_by           nullable, fk → privileged_accounts
created_at
last_login_at         nullable
revoked_at            nullable
revoked_by            nullable, fk → privileged_accounts
```

**Constraint:** A database-level check enforces a maximum of 3 rows where `tier = 'root'` and `status = 'active'`. Attempting to create a 4th active Root account throws at the DB layer regardless of application logic.

**`privileged_sessions`** — completely separate from Rora user sessions

```
id                    uuid, primary key
account_id            fk → privileged_accounts
session_token         high-entropy random token, hashed before storage
tier_at_creation      snapshot of tier at login time
ip_address            IP at session creation
user_agent
created_at
last_activity_at
expires_at            enforced by the session middleware on every request
invalidated_at        nullable — set when session is manually revoked
```

**`privilege_audit_log`** — immutable, append-only. Never update rows. Separate from `moderation_events`.

```
id                    uuid, primary key
actor_account_id      fk → privileged_accounts
actor_tier            snapshot of tier at time of action
action_type           enum (see below)
target_type           nullable enum: privileged_account | user | content | policy | platform | session
target_id             nullable
payload               jsonb — full snapshot of what changed
ip_address
session_id            fk → privileged_sessions
step_up_verified      boolean — whether step-up auth was completed for this action
created_at
```

**Privilege audit action types:**
```
login | logout | session_revoked | account_created | account_promoted | account_demoted |
account_suspended | account_revoked | content_cleared | content_soft_hidden | content_quarantined |
content_removed | content_restored | decision_overridden | user_restricted | user_banned |
user_ban_lifted | report_resolved | report_escalated | policy_version_created | policy_activated |
policy_threshold_adjusted | portal_path_changed | ip_allowlist_changed | platform_kill_switch_activated |
platform_kill_switch_deactivated | session_force_revoked | step_up_auth_completed | step_up_auth_failed |
export_requested
```

---

### Security Design

This is the most security-critical part of the codebase. Treat it accordingly.

#### Hidden Portal

The portal path is a server-side secret. It must:
- Not be linked from anywhere in the regular Rora frontend
- Not appear in `routes.js` as a hardcoded string — load it from environment config or a secure server-side store
- Return a generic 404 for any request that doesn't present the correct path segment, giving no indication that a portal exists
- The path should be long, random, and periodically rotatable by Root

Recommended approach: store the portal path token in an environment variable (`PRIV_PORTAL_TOKEN`). The route is mounted as `/p/:token` and only proceeds if `token === process.env.PRIV_PORTAL_TOKEN`. Any mismatch returns a plain 404.

#### Authentication Flow

1. User navigates to the hidden portal path.
2. They see a minimal, styled login form — username, password, and TOTP code field. No Rora branding. No link back to the main product.
3. Backend validates: username exists, password matches bcrypt hash, TOTP code is valid against stored secret.
4. **For Root and Admin tier:** IP address is checked against the account's `ip_allowlist` if one is configured. If the IP is not on the list, authentication fails even with correct credentials. No error message distinguishes this from a normal auth failure.
5. On success, create a `privileged_sessions` row. Issue a session cookie that is:
   - `HttpOnly`
   - `Secure`
   - `SameSite=Strict`
   - Scoped to the portal path only (not the main app domain)
   - Short-lived with inactivity expiry enforced server-side
6. On failure, rate-limit by IP and by username (separate counters). After 5 failures within 15 minutes, lock the account temporarily and notify Root via the audit log.
7. Never reveal whether the username exists. All failure responses should be identical: "Invalid credentials."

#### Session Validation Middleware (`privilegeSessionMiddleware.js`)

Every request to any privileged route must pass through this middleware. It:
- Extracts the session token from the cookie
- Looks up the `privileged_sessions` row
- Checks `invalidated_at` is null
- Checks `expires_at` is in the future
- Checks `last_activity_at` is within the inactivity window for this tier
- Updates `last_activity_at` on success
- On any failure: destroys the cookie and returns 401 with no diagnostic information
- Attaches the resolved `privileged_account` and `tier` to `req.privilegedActor` for downstream use

#### Tier Enforcement (`privilegePolicyGate.js`)

Every privileged route and service function calls `privilegePolicyGate.assertCan(req.privilegedActor, action)` before executing. This is a backend check — it is not the UI's job to hide buttons. If an Admin somehow calls a Root-only endpoint, the gate rejects it. Every rejection is logged to `privilege_audit_log`.

#### Step-Up Authentication

For destructive or high-impact Root actions (platform kill switch, policy version activation, account promotion/revocation, portal path change), require the Root user to re-supply their password and TOTP code at the moment of the action. This is validated server-side and recorded in `privilege_audit_log` with `step_up_verified: true`. Actions that require step-up but don't present it are rejected entirely — not deferred.

#### Password and Credential Standards

- Passwords hashed with bcrypt at cost factor 14 minimum
- TOTP using TOTP standard (RFC 6238), 30-second window, max 1 step tolerance
- TOTP secrets encrypted at rest using AES-256 with a key stored outside the database (environment variable or secrets manager)
- Privileged account passwords must meet a strong policy: 16+ characters, mixed case, numbers, symbols
- Credential resets require Root approval (for Admin) or Admin approval (for Mod) and are logged

#### CSRF

Privileged endpoints get their own CSRF token separate from the main app's CSRF infrastructure. Double-submit cookie pattern or synchronizer token pattern — do not reuse the existing CSRF middleware from the main app.

#### No Cross-Contamination With User Auth

The `privileged_accounts` table and `privileged_sessions` table must have **zero foreign key dependencies on the regular user auth flow**. The `linked_user_id` field is informational only and confers no auth relationship. A compromised user account should never be a path to privileged access.

---

### Emergency Controls (Root Only)

`emergencyService.js` exposes a small set of drastic platform controls available exclusively to Root with step-up auth required on every invocation.

**Platform Kill Switch — Writes Disabled**
Sets a platform-wide flag in a `platform_emergency_state` table (or in-memory + persisted). The main app's shared middleware checks this flag on every write request and returns a 503 with a maintenance message. Reads still work. This is the lightest emergency mode — useful for stopping an active attack or content flood.

**Platform Kill Switch — Full Lockdown**
Disables both reads and writes for non-Root sessions. Effectively takes the platform offline for users while Root retains access to the portal and audit system.

**Mass Session Revocation**
Invalidates all active `privileged_sessions` rows except the current Root session. Used if a privileged credential is suspected to be compromised.

**Force Account Suspension**
Immediately suspends a specific privileged account and invalidates all its sessions. Available to Root for any tier, available to Admin for Mods only.

Every emergency action writes to `privilege_audit_log` with full payload and requires step-up verification. The audit record cannot be deleted.

---

### Privilege System Modules Summary

| Module | Responsibility |
|---|---|
| `privilegeAccountModel.js` | CRUD for `privileged_accounts`, credential hashing, TOTP secret management |
| `privilegeAuthService.js` | Login flow, credential validation, TOTP check, session creation, rate limiting |
| `privilegeSessionMiddleware.js` | Per-request session validation, inactivity check, tier attachment to request |
| `privilegePolicyGate.js` | Action-level tier enforcement. `assertCan(actor, action)` — throws if not permitted |
| `privilegeAuditService.js` | Write-only audit event writer for `privilege_audit_log` |
| `privilegeManagementService.js` | Promote/demote/suspend/revoke accounts, list accounts by tier |
| `emergencyService.js` | Kill switch, mass session revocation, emergency lockdown |

---

### Route Mounting

Add a new route mount to `backend-logic/routes.js`:

```javascript
// Hidden portal — path loaded from environment, not hardcoded
const portalToken = process.env.PRIV_PORTAL_TOKEN;
app.use(`/p/${portalToken}`, privilegeSessionMiddleware, privilegeRouter);
```

The `privilegeRouter` handles all privileged API endpoints. The portal frontend (served separately or as a protected static bundle) communicates only with these routes.

---

## Part 3: Build Order

Build in this sequence. Each phase is a stable deliverable before moving to the next.

### Phase 1 — Shared Infrastructure
1. Create all moderation tables (`moderation_subject_state`, `content_reports`, `moderation_events`, `moderation_policy_versions`)
2. Create all privilege tables (`privileged_accounts`, `privileged_sessions`, `privilege_audit_log`, `platform_emergency_state`)
3. Build `moderationContracts` and `moderationAudit` shared modules
4. Build `moderationSubjectNormalizer`

### Phase 2 — Moderation Engine
5. Build `moderationRepository`
6. Build `moderationPolicyService` with a seed policy version
7. Build `moderationDecisionService` (synchronous checks only first)
8. Build `moderationReadFilter`
9. Build `reportingService`

### Phase 3 — Moderation Integration
10. Hook write-time checks into the 8 highest-priority service functions
11. Hook write-time checks into shared model layer
12. Hook read-side filtering into all major read paths
13. Extend content packet contracts with moderation fields
14. Add report endpoints (`POST /moderation/report`)

### Phase 4 — Privilege System
15. Build `privilegeAccountModel` and seed the first Root account (environment-configured, not UI-created)
16. Build `privilegeAuthService` and hidden portal auth routes
17. Build `privilegeSessionMiddleware`
18. Build `privilegePolicyGate`
19. Build `privilegeAuditService`
20. Build `privilegeManagementService`
21. Build `emergencyService`
22. Mount privilege router at hidden portal path

### Phase 5 — Review Queue API
23. Build privileged API endpoints for the review queue (list pending, get item detail, action item)
24. Build privileged API endpoints for reports (list, resolve, escalate)
25. Build privileged API endpoints for user management (restrict, ban, lift)
26. Build privileged API endpoints for account management (promote, demote, suspend, revoke)
27. Build Root-only API endpoints (policy management, kill switch, audit export, portal config)

### Phase 6 — Feed and Recommendation Protection
28. Exclude moderated content from `verse_feed_events` and ranking candidate pools
29. Wire report volume into feed ranking dampener
30. Suppress downstream activity/inbox events for moderated content

### Phase 7 — Async Media Review
31. Build async media scan queue
32. Wire state transitions from async review results back to `moderation_subject_state`

### Phase 8 — Backfill
33. Backfill `moderation_subject_state` for existing content (set all to `clean` / `visible` as baseline)

---

## Hard Warnings

1. **Do not solve moderation only at the Verse layer.** Main reads Verse content directly. Verse-only enforcement will be bypassed.

2. **Do not treat `user_blocks` as moderation.** Block lists are personal safety tools, not a removal system.

3. **Do not attach enforcement only to content packets.** Packets carry moderation state — they are not the enforcement point.

4. **Watch `sharedModels.js`.** It is called directly by both Main and Verse. Wrap it so moderation cannot be bypassed via direct model imports.

5. **Never link to the portal from the regular frontend.** No anchor, no redirect, no client-side route. The path must be a server-side secret.

6. **All privilege checks are backend-enforced.** The UI is a display layer, not a security boundary. Every privileged action is gated by `privilegePolicyGate.assertCan` server-side.

7. **The `privilege_audit_log` and `moderation_events` tables are append-only.** No update or delete paths. No soft deletes. These are the source of truth for all accountability.

8. **Step-up auth is enforced at the service layer.** Not by the UI, not by the route, not by the middleware — by the service function itself before executing destructive actions.

9. **Root account seeding must happen through environment config, not through a UI flow.** The first Root account should be created via a one-time migration script that reads credentials from environment variables. There must never be an open "create first admin" flow reachable over HTTP.