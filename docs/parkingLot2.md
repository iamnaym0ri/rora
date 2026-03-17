# Rora — Admin Portal UI: Frontend Agent Handoff Report

**Prepared for:** UI Frontend Agent  
**Date:** 2026-03-16 (revised to match route manifest)  
**Project:** Hidden admin portal UI for the Rora moderation and privilege tier system  

> **Note on sources:** This document is the single source of truth for the frontend build. All endpoint paths, request bodies, and response shapes have been reconciled with the confirmed route manifest. Do not reference earlier versions of this document.

---

## Your Job

You are building the frontend for Rora's hidden administrative portal. This is a completely separate, standalone web application from the main Rora product. It shares no routes, no components, no design system, and no visual identity with Rora Main or Verse. It is accessed through a secret path that is not linked from anywhere in the product.

The backend is already built. Your job is to build the UI that connects to its privileged API endpoints. Every action triggers a secured backend call — you do not implement policy logic, you do not make moderation decisions, and you do not manage session security. You display data, surface controls, and fire API calls.

---

## Critical Context Before You Start

### This portal is hidden

There is no link to this portal anywhere in the regular Rora product. Users access it by navigating directly to a secret URL structured as `/p/[long-random-token]`. Your frontend should be built as a **separate frontend bundle**, completely isolated from the main app's routing and build pipeline. It communicates exclusively with privileged API endpoints mounted under that same portal base path.

All endpoints below are **relative to the portal base path** `/p/[token]`. The token itself is never hardcoded in the frontend — it is injected at build time or runtime via an environment variable. The bundle must not contain the literal token string in any discoverable form.

### Three tiers, three different experiences

The portal has three access tiers — Mod, Admin, and Root. On login, the backend returns the authenticated account's full object including tier. Store tier in memory (not localStorage) and use it to conditionally render nav items and action buttons. The backend enforces what each tier can actually execute — the UI gating is purely UX.

### Aesthetic direction

This is an internal power tool, not a consumer product.

- **Dark-mode first** — operators use this under low light, often for long stretches
- **Clinical and precise** — no playfulness, no soft rounded UI, no marketing aesthetics
- **Data-dense but scannable** — tight tables with clear hierarchy, monospace for IDs, timestamps, IP addresses, reason codes, confidence scores
- **Serious and institutional** — think security operations dashboard

Avoid: gradients, illustrations, animations beyond functional transitions, bright accent colors, rounded-everything patterns, any element that references Rora's main product design. Use: sharp or very subtly rounded edges, muted dark backgrounds, a single accent color for actionable elements, clear typographic hierarchy.

---

## CSRF — Do This First on Every Page Load

The backend uses a double-submit CSRF pattern on a separate cookie domain from the main Rora app. Before any state-changing request can be made, the frontend must fetch a CSRF token.

**Bootstrap call (before login, before anything else):**

```
GET /csrf
Auth: none
Response: { ok: true, token: string }
Side effect: sets priv_csrf cookie (httpOnly: false)
```

Store the returned `token` value in memory. On every `POST`, `PATCH`, or `DELETE` request, include it as the `x-priv-csrf-token` header. The backend compares the cookie value against the header using timing-safe comparison. Any mismatch returns 403.

Do this on every full page load, not just once at app start.

---

## Authentication

Portal auth is completely separate from the main Rora user session. It uses its own cookie (`priv_session`), its own CSRF token (`priv_csrf`), and its own credential domain (username + password + TOTP).

### The Gate Screen

When a user navigates to the portal path, the first and only thing they see is the Gate Screen.

**Appearance:**
- Minimal. Near-empty. No logo, no branding, no product copy.
- A single form: Username, Password, TOTP Code (6-digit rotating code from their authenticator app).
- One submit button.
- No "forgot password" link. No "create account" link. No link back to the main product.
- One subtle line of text beneath the form is acceptable: "Authorized personnel only." Nothing more.

**Behavior:**
- Fetch CSRF token first (`GET /csrf`), then submit.
- On submit, send `POST /auth/login`. Enforce a minimum 300ms response delay in the UI before rendering any result — do not let timing differences reveal whether the backend is doing a DB lookup or failing immediately.
- On success: the backend sets the `priv_session` HttpOnly cookie. Redirect to the dashboard (`/dashboard`).
- On failure: show exactly one generic message — "Invalid credentials." Never distinguish between wrong username, wrong password, wrong TOTP, or non-existent account.
- After 5 failed attempts in the frontend session, display: "Account temporarily locked." Show no timer or countdown.

**Endpoint:**
```
POST /auth/login
Body: { username: string, password: string, totpCode: string }

Success 200:
{
  account: {
    id: string,           // uuid
    username: string,
    tier: "root" | "admin" | "mod",
    status: "active" | "suspended" | "revoked",
    ip_allowlist: string[] | null,
    last_login_at: string | null,
    created_at: string
  },
  tier: "root" | "admin" | "mod"
}

Error 401: { error: "Invalid credentials" }
```

### Session Validation

On every page load within the portal, before rendering any screen, call:

```
GET /auth/me
Auth: session required
Response: {
  account: PrivilegedAccount,
  availableActions: string[]
}
```

`availableActions` is the complete list of action keys the current tier can perform. Use this array to gate all action buttons and nav items — check against it rather than hard-coding tier comparisons in component logic where possible.

If this call returns 401, clear all local state and redirect to the Gate Screen immediately.

**Session expiry:** Sessions expire server-side. Root and Admin sessions hard-expire after 8 hours; Mod sessions after 4 hours. There is no renewal endpoint — when a session expires, the user re-authenticates. Show a countdown in the sidebar when fewer than 30 minutes remain (calculate from session creation time returned in `availableActions` metadata if available, otherwise track locally from login time).

### Logout

```
POST /auth/logout
Auth: session required
Response: { ok: true }
Side effect: invalidates server-side session, clears cookie
```

On response, clear all local state and redirect to the Gate Screen.

### Step-Up Authentication

Several high-impact actions require the operator to re-authenticate mid-session, even if already logged in. The flow is:

1. Operator attempts a step-up-required action.
2. UI shows a re-auth prompt (see per-screen specifications for how this is presented).
3. Operator submits password + TOTP code.
4. Frontend calls `POST /auth/step-up`.
5. On success, receive a single-use token valid for 5 minutes.
6. Include that token as `stepUpToken` in the body of the follow-up request.

```
POST /auth/step-up
Auth: session required
Body: { password: string, totpCode: string }

Success 200: { stepUpToken: string, expiresIn: 300 }
Error 401: { error: "Step-up verification failed" }
```

The `stepUpToken` is single-use. If the follow-up request fails for any reason, the token is consumed and a new step-up flow must be initiated.

**Actions requiring step-up (check `availableActions` for the ★ flagged keys):**
- All emergency controls
- Activating or creating a policy version
- Promoting or revoking an Admin account
- Configuring portal path or IP allowlists
- Mass session revocation
- Exporting audit data

---

## Portal Shell Layout

Persistent left navigation sidebar + main content area. No top navigation bar. No bottom navigation.

**Sidebar navigation items:**

| Nav Item | Mod | Admin | Root |
|---|---|---|---|
| Dashboard | ✓ | ✓ | ✓ |
| Review Queue | ✓ | ✓ | ✓ |
| Reports | ✓ | ✓ | ✓ |
| User Management | ✓ (limited) | ✓ | ✓ |
| Audit Log | own only | mod log | full |
| Account Management | — | Mods only | All tiers |
| Platform Policy | — | view + adjust | full control |
| Emergency Controls | — | — | ✓ |
| Settings | ✓ | ✓ | ✓ |

**Persistent sidebar elements:**
- Current account username
- Tier badge — color-coded: Mod = neutral/grey, Admin = amber, Root = red
- Session expiry countdown (visible when < 30 minutes remain)
- Logout button

**Emergency Controls nav item** has a distinct visual treatment when shown to Root — a subtle red accent on the icon or label to signal its severity. It should feel like a warning even before the screen loads.

---

## Screens

---

### Dashboard

**Route:** `/dashboard`  
**Available to:** All tiers

A simple landing screen shown immediately after login. Surfaces a live count of items needing attention.

**Endpoint:**
```
GET /stats
Auth: session required, min tier: Mod
Response: { pendingReview: number, flagged: number }
```

**Layout:** Two large stat cards side by side — "Pending Review" and "Flagged." Clicking either card navigates to the Review Queue with the relevant tab pre-selected. Beneath the cards, a short message identifying the logged-in account and tier, and the time of last login.

---

### Review Queue

**Route:** `/queue`  
**Available to:** Mod, Admin, Root

The primary work surface. Shows content that has been flagged by the automated system and needs a human decision.

**Layout:** Tab bar at the top switching between two views — **Pending** (decision required) and **Flagged** (auto-flagged, not yet in formal review). Below the tab bar, a filter bar. Below that, the content table.

**Endpoints:**
```
GET /queue/pending
Query params: ?limit=50&offset=0&subjectType=post (all optional)
Response: { items: ModerationSubjectState[], count: number }

GET /queue/flagged
Query params: ?limit=50&offset=0
Response: { items: ModerationSubjectState[], count: number }
```

**ModerationSubjectState shape:**
```ts
{
  id: number,
  subject_type: SubjectType,
  subject_id: string,
  origin_architecture: "main" | "verse",
  verse_type: string | null,
  owner_user_id: number,
  owner_subaccount_id: number | null,
  visibility_state: "visible" | "soft_hidden" | "quarantined" | "removed",
  decision_state: "clean" | "flagged" | "pending_review" | "actioned",
  reason_codes: string[],
  confidence_scores: Record<string, number>,
  policy_version: string | null,
  actioned_by: string | null,
  created_at: string,
  updated_at: string
}
```

**Filter bar:**
- Subject type (All / Post / Comment / DM / Chat / Profile)
- Origin (All / Main / Verse)
- Reason code
- Sort by: time in queue, confidence score

**Table columns:**
- Type badge
- Origin (Main or Verse + verse name if applicable)
- Reason codes (tag badges)
- Confidence score
- Time in queue
- Action buttons

**Row actions:**

| Action | Mod | Admin | Root |
|---|---|---|---|
| View Detail | ✓ | ✓ | ✓ |
| Clear | ✓ | ✓ | ✓ |
| Soft-hide | ✓ | ✓ | ✓ |
| Quarantine | — | ✓ | ✓ |
| Remove | — | ✓ | ✓ |
| Escalate to Admin | ✓ | — | — |

**Action endpoints (all use request body, not path params):**
```
POST /actions/clear
Body: { subjectType: string, subjectId: string }
Response: { updated: ModerationSubjectState }

POST /actions/soft-hide
Body: { subjectType: string, subjectId: string, reasonCodes?: string[] }
Response: { updated: ModerationSubjectState }

POST /actions/quarantine     ← Admin+ only
Body: { subjectType: string, subjectId: string, reasonCodes?: string[] }
Response: { updated: ModerationSubjectState }

POST /actions/remove         ← Admin+ only
Body: { subjectType: string, subjectId: string, reasonCodes?: string[] }
Response: { updated: ModerationSubjectState }

POST /actions/restore        ← Admin+ only
Body: { subjectType: string, subjectId: string }
Response: { updated: ModerationSubjectState }
```

Quarantine and Remove must show an **inline confirmation** before firing — not a modal. An expandable row beneath the item: "This will [action] this content platform-wide. [Confirm] [Cancel]." Reason code selection is required for Remove and Quarantine before the Confirm button becomes active.

---

### Content Detail View

**Route:** `/queue/item/:subjectType/:subjectId`  
**Available to:** Mod, Admin, Root  
**Also reachable from:** Reports screen (clicking a report row)

**Endpoint:**
```
GET /queue/item/:subjectType/:subjectId
Auth: session required, min tier: Mod
Response: {
  modState: ModerationSubjectState,
  rawContent: NormalizedSubject | null,
  auditTrail: ModerationEvent[],
  reports: ContentReport[]
}
```

**NormalizedSubject shape:**
```ts
{
  subject_type: SubjectType,
  subject_id: string,
  origin_architecture: "main" | "verse",
  verse_type: string | null,
  user_id: number,
  verse_subaccount_id: number | null,
  content_kind: string,
  text_payload: string | null,
  media_payload: any[] | null,
  metadata_snapshot: object,
  created_at: string
}
```

**ModerationEvent shape:**
```ts
{
  id: number,
  subject_type: SubjectType,
  subject_id: string,
  event_type: string,
  actor_type: "system" | "user" | "mod" | "admin" | "root",
  actor_id: string | null,
  previous_state: { visibility: string, decision: string } | null,
  new_state: { visibility: string, decision: string } | null,
  reason_codes: string[],
  policy_version: string | null,
  ip_address: string | null,
  session_id: string | null,
  created_at: string
}
```

**ContentReport shape:**
```ts
{
  id: number,
  reporter_user_id: number,
  reporter_subaccount_id: number | null,
  subject_type: SubjectType,
  subject_id: string,
  origin_architecture: "main" | "verse",
  verse_type: string | null,
  reason_code: ReasonCode,
  details: string | null,
  status: "open" | "under_review" | "resolved_action" | "resolved_no_action" | "escalated",
  resolved_by: string | null,
  resolved_at: string | null,
  created_at: string
}
```

**Layout — two panels:**

Left/main panel:
- Raw content body (text, media thumbnail)
- Creation timestamp, origin architecture, verse name if applicable, author user ID
- Current visibility state badge + decision state badge
- Reason codes and confidence scores

Right/secondary panel:
- All reports attached to this content
- Full event history from `auditTrail` — chronological, actor type + timestamp + reason codes per event

**Action bar:** Same actions as queue row, full-width. Reason code selection required for Quarantine and Remove. Admin+ also see a "Restore" button when content is in any non-visible state. All use the same `/actions/*` endpoints above.

---

### Reports

**Route:** `/reports`  
**Available to:** Mod, Admin, Root

**Endpoints:**
```
GET /reports
Query params: ?status=open&limit=50&offset=0 (all optional)
Valid status values: open | under_review | resolved_action | resolved_no_action | escalated
Response: { reports: ContentReport[] }

GET /reports/:reportId
Response: { report: ContentReport }
Error 404: { error: "Report not found" }

POST /reports/:reportId/resolve
Body: { action: "action" | "no_action" }
Response: { report: ContentReport }
Effect: sets status to resolved_action or resolved_no_action, stamps resolved_by and resolved_at

POST /reports/:reportId/escalate   ← Mod only
Body: {}
Response: { report: ContentReport }
Effect: sets status to escalated
```

**Table columns:**
- Reason code badge
- Subject type and ID
- Current moderation state of the reported content
- Status badge
- Created at

**Filter bar:** reason code, subject type, status

**Row actions:**

| Action | Mod | Admin | Root |
|---|---|---|---|
| View Detail | ✓ | ✓ | ✓ |
| Resolve — Action Taken | ✓ | ✓ | ✓ |
| Resolve — No Action | ✓ | ✓ | ✓ |
| Escalate to Admin | ✓ | — | — |

Clicking a row opens the Content Detail View for the reported item. The report context (reason, details, status) pre-loads into the right panel.

---

### User Management

**Route:** `/users`  
**Available to:** Mod (limited), Admin, Root

> **Note:** A `GET /users/search` endpoint is required here but was not included in the route manifest. Before building the search interaction, confirm this route exists in the backend. The action endpoints below are confirmed.

**Layout:** Search bar at top. On result, a user card appears showing username, account creation date, current restriction status, ban status. Below it, action controls and moderation history.

**Confirmed action endpoints:**
```
POST /users/:userId/restrict
Body: { duration: number, restrictions?: { reasons: string[] } }
Note: duration is in hours. ≤24h = Mod+. >24h = Admin+ (backend enforces)
Response: { restricted: true, durationHours: number }

POST /users/:userId/ban          ← Admin+ only
Body: { reason?: string }
Response: { banned: true }
Effect: sets user_profile visibility → removed, decision → actioned

POST /users/:userId/lift-ban     ← Admin+ only
Body: {}
Response: { banLifted: true }
Effect: sets user_profile visibility → visible, decision → clean
```

**Actions per tier:**

| Action | Mod | Admin | Root |
|---|---|---|---|
| View moderation history | ✓ | ✓ | ✓ |
| Temp restrict ≤24h | ✓ | ✓ | ✓ |
| Temp restrict >24h | — | ✓ | ✓ |
| Permanent ban | — | ✓ | ✓ |
| Lift ban | — | ✓ | ✓ |

Permanent ban and long-duration restrictions require inline confirmation with reason code selection before the action fires.

---

### Audit Log

**Route:** `/audit`  
**Available to:** Mod (own actions only), Admin (full mod log), Root (all tiers)

**Endpoints:**
```
GET /audit
Query params: ?limit=100&offset=0&since=2026-03-16T00:00:00Z (all optional)
Response: { events: AuditEvent[] }
Note: backend automatically scopes results to the caller's tier visibility

GET /audit/export       ← Root only, step-up required
Response: CSV or JSON file download
```

**AuditEvent shape:**
```ts
{
  id: number,
  actor_account_id: string,
  actor_tier: "root" | "admin" | "mod",
  action_type: string,
  target_type: string | null,
  target_id: string | null,
  payload: object | null,
  ip_address: string | null,
  session_id: string | null,
  step_up_verified: boolean,
  created_at: string
}
```

**Table columns:**
- Timestamp (monospace)
- Actor username + tier badge
- Action type badge
- Target
- IP address (Admin+ only — hide column entirely for Mod)
- Step-up verified indicator (Root only)
- Expand row → full payload JSON

**Filters:**
- Action type
- Date range
- Target type
- Actor tier filter (Root only)

For Mods the filter bar is simplified — actor tier filter is not shown, the backend handles scoping.

**Export button** (Root only): triggers step-up flow first, then fires `GET /audit/export`.

---

### Account Management

**Route:** `/accounts`  
**Available to:** Admin (Mods only), Root (all tiers)

**Layout:** Tab bar — Mods / Admins / Root. Root tab is only rendered for Root tier.

**Endpoints:**
```
GET /accounts
Query params: ?tier=mod|admin|root (optional)
Response: { accounts: PrivilegedAccount[] }
Note: Admin only sees Mod accounts regardless of tier param. Root sees all.

POST /accounts/create
Min tier: Admin (can create Mod), Root (can create Admin — step-up required)
Body: {
  username: string,
  password: string,       ← min 16 chars, uppercase + lowercase + number + symbol
  tier: "mod" | "admin",
  ipAllowlist?: string[]
}
Success 201: {
  account: { id, username, tier },
  totpSecret: string      ← shown ONCE, never retrievable again
}
Error 400: { error: string, code?: string }

POST /accounts/:accountId/suspend
Min tier: Admin (Mods only), Root (anyone)
Body: { stepUpToken?: string }
Response: { suspended: true }

POST /accounts/:accountId/revoke
Min tier: Admin (Mods only), Root (anyone — step-up required for Admin targets)
Body: { stepUpToken?: string }
Response: { revoked: true }

POST /accounts/:accountId/reactivate
Min tier: Admin (Mods only), Root (anyone)
Body: { stepUpToken?: string }
Response: { reactivated: true }

POST /accounts/:accountId/reset-credentials
Min tier: Admin (Mods only), Root (anyone)
Body: { newPassword?: string, resetTotp?: boolean, stepUpToken?: string }
Response: {
  passwordReset: boolean,
  totpReset: boolean,
  newTotpSecret?: string   ← present only if resetTotp: true. Show once.
}
```

**Table columns per tier tab:**
- Username
- Status badge (active / suspended / revoked)
- Promoted by (username)
- Created at
- Last login at
- Action buttons

**Create Account flow:**
A minimal form — username, password, tier (pre-selected based on which tab is active). On success, the `totpSecret` string is returned in the response. Display it immediately as a QR code that the operator scans into their authenticator app. Show a clear "You will not see this again" warning. The QR code view must be dismissible only with an explicit confirmation button. There is no separate TOTP setup endpoint — the secret comes from the create response.

---

### Platform Policy

**Route:** `/policy`  
**Available to:** Admin (view + adjust thresholds), Root (full control)

**Endpoints:**
```
GET /policy/active
Min tier: Admin
Response: { policy: PolicyVersion }

GET /policy/versions     ← Root only
Response: { versions: PolicyVersion[] }

POST /policy/create      ← Root only, step-up required
Body: { version: string, policyConfig: object, stepUpToken: string }
Success 201: { policyVersion: PolicyVersion }
Error 403: { error: "Step-up required", code: "step_up_required" }

POST /policy/:policyId/activate   ← Root only, step-up required
Body: { stepUpToken: string }
Response: { activated: PolicyVersion }
Error 403: { error: "Step-up required", code: "step_up_required" }
Side effect: deactivates all other versions, invalidates policy cache

PATCH /policy/thresholds    ← Admin+
Body: { threshold_key: string, value: any }
Response: (updated policy state)
```

**PolicyVersion shape:**
```ts
{
  id: number,
  version: string,
  policy_config: {
    classifiers: {
      textPatternMatching: { enabled: boolean },
      mediaScanning: { enabled: boolean },
      rateLimitAbuse: { enabled: boolean }
    },
    autoFlagThresholds: {
      reportCount: number,
      confidenceScore: number
    },
    autoQuarantineThresholds: {
      reportCount: number,
      confidenceScore: number
    },
    rateLimits: {
      postsPerHour: number,
      commentsPerHour: number,
      messagesPerMinute: number
    },
    textBlocklist: string[],
    autoRemovePatterns: string[]
  },
  is_active: boolean,
  created_by: string | null,
  activated_at: string | null,
  created_at: string
}
```

**Layout:**

Section 1 — Active Policy (Admin+): version string, activation date, structured read-only view of `policy_config`. For Admin: an "Adjust Thresholds" panel that uses `PATCH /policy/thresholds`.

Section 2 — Policy Version History (Root only): table of all versions with expand-row for full config. "Create New Version" button opens a JSON editor with schema validation. Save creates an inactive version. "Activate" button on each inactive version triggers the step-up flow before calling `POST /policy/:policyId/activate`.

**Step-up UI for policy activation:** An inline re-auth form that appears inline on the policy screen (not a full overlay). Password + TOTP fields, "Confirm" button. On failure, show error inline and allow retry.

---

### Emergency Controls

**Route:** `/emergency`  
**Available to:** Root only

Dedicated sidebar nav item with a distinct red/warning visual treatment.

**Endpoint — get current state:**
```
GET /emergency/state
Min tier: Root
Response: {
  state: {
    id: 1,
    state: "normal" | "writes_disabled" | "full_lockdown",
    activated_by: string | null,
    activated_at: string | null,
    message: string | null,
    updated_at: string
  }
}
```

**Action endpoints (all Root only, all require step-up):**
```
POST /emergency/writes-disabled
Body: { message?: string, stepUpToken: string }
Response: { state: EmergencyState }
Effect: all non-GET requests to main app return 503. Portal stays accessible.

POST /emergency/full-lockdown
Body: { message?: string, stepUpToken: string }
Response: { state: EmergencyState }
Effect: ALL main app requests return 503. Portal stays accessible.

POST /emergency/deactivate
Body: { stepUpToken: string }
Response: { state: EmergencyState }
Effect: returns platform to normal state from either emergency mode.

POST /emergency/mass-revoke-sessions
Body: { stepUpToken: string }
Response: { revoked: true, count: number }
Effect: invalidates all privileged sessions except the current one.
```

**Layout:** A stark, minimal screen. No decorative elements. Three control panels stacked vertically.

Panel 1 — Writes Disabled Mode:
- Title + description: "Disables all write operations platform-wide. Users can read content but cannot post, comment, send messages, or interact. Use during active attacks or content floods."
- Large status badge: INACTIVE (green) or ACTIVE (red)
- Activate or Deactivate button depending on current state

Panel 2 — Full Lockdown:
- Title + description: "Disables both reads and writes for all non-Root sessions. The platform becomes inaccessible to all users. Use only in extreme circumstances."
- Same status badge pattern
- Activate or Deactivate button

Panel 3 — Mass Session Revocation:
- Title + description: "Immediately invalidates all active privileged sessions except your current session. Use if privileged credentials are suspected to be compromised."
- "Revoke All Sessions" button
- After execution: show confirmation notice — "All active privileged sessions have been revoked."

**Step-up UI for Emergency Controls:** Unlike the policy screen's inline form, emergency controls use a **full-panel overlay** that locks the rest of the UI behind it. The overlay contains:
- The action name
- A plain-language statement of what will happen
- An explicit acknowledgment checkbox ("I understand this will [effect]")
- Password field + TOTP Code field
- "Confirm and Execute" button
- "Cancel" button

On cancel: overlay closes, nothing happens. On step-up failure: show error inside the overlay, keep it open. After 3 failed step-up attempts on any single emergency action within a session, lock that action for the remainder of the session and show: "Too many failed attempts. This action is locked for this session." The backend also writes an audit event on lockout.

---

### Own Account Settings

**Route:** `/settings`  
**Available to:** All tiers

> **Note:** These `/settings/*` endpoints were not included in the route manifest. Confirm with the backend that the following routes exist before building this screen. The features below are the intended scope.

**Intended endpoints (confirm before use):**
```
POST /settings/password
Body: { current_password: string, new_password: string }

POST /settings/totp/regenerate
Body: { current_password: string, totpCode: string }
Response: { newTotpSecret: string }   ← show once for re-enrollment

GET /settings/sessions
Response: list of active privileged_sessions for this account

DELETE /settings/sessions/:sessionId
Effect: revokes a specific session other than the current one
```

**Features:**
- Change password (requires current password)
- Regenerate TOTP secret (requires current password + current TOTP code — shows new secret once)
- View own active sessions
- Revoke a specific session (not the current one)

---

## Enums Reference

**SubjectType**
`"post"` | `"comment"` | `"main_dm_message"` | `"verse_dm_message"` | `"verse_chat_message"` | `"user_profile"` | `"verse_profile"`

**VisibilityState**
`"visible"` | `"soft_hidden"` | `"quarantined"` | `"removed"`

**DecisionState**
`"clean"` | `"flagged"` | `"pending_review"` | `"actioned"`

**ReasonCode**
`"illegal_content"` | `"csam"` | `"credible_threat"` | `"doxxing"` | `"targeted_harassment"` | `"spam"` | `"coordinated_abuse"` | `"self_harm"` | `"misinformation"` | `"adult_policy_violation"` | `"impersonation"` | `"copyright"` | `"other"`

**ReportStatus**
`"open"` | `"under_review"` | `"resolved_action"` | `"resolved_no_action"` | `"escalated"`

**EmergencyStateValue**
`"normal"` | `"writes_disabled"` | `"full_lockdown"`

**PrivilegeTier**
`"root"` | `"admin"` | `"mod"`

**AccountStatus**
`"active"` | `"suspended"` | `"revoked"`

---

## Error Convention

All errors follow this shape:
```json
{ "error": "Human-readable message", "code": "machine_code" }
```

`code` is only present when the frontend needs to branch on it (e.g. `"step_up_required"`).

| HTTP Status | Meaning |
|---|---|
| 401 | Bad or missing session / credentials |
| 403 | Authenticated but tier insufficient, or CSRF / step-up failure |
| 404 | Subject / report / account not found |
| 409 | Duplicate (e.g. already reported) |
| 503 | Platform emergency state active |
| 500 | Server error |

Handle 401 by redirecting to Gate Screen. Handle 403 by showing an inline "Not authorized" message — do not redirect. Handle 503 by showing a maintenance banner at the top of the portal shell.

---

## Connection Map

| Screen | Method | Confirmed endpoint |
|---|---|---|
| Dashboard | GET | `/stats` |
| Gate (login) | POST | `/auth/login` |
| Session check | GET | `/auth/me` |
| Logout | POST | `/auth/logout` |
| Step-up auth | POST | `/auth/step-up` |
| CSRF bootstrap | GET | `/csrf` |
| Review Queue — Pending | GET | `/queue/pending` |
| Review Queue — Flagged | GET | `/queue/flagged` |
| Content Detail | GET | `/queue/item/:subjectType/:subjectId` |
| Clear content | POST | `/actions/clear` |
| Soft-hide content | POST | `/actions/soft-hide` |
| Quarantine content | POST | `/actions/quarantine` |
| Remove content | POST | `/actions/remove` |
| Restore content | POST | `/actions/restore` |
| Reports list | GET | `/reports` |
| Single report | GET | `/reports/:reportId` |
| Resolve report | POST | `/reports/:reportId/resolve` |
| Escalate report | POST | `/reports/:reportId/escalate` |
| Restrict user | POST | `/users/:userId/restrict` |
| Ban user | POST | `/users/:userId/ban` |
| Lift ban | POST | `/users/:userId/lift-ban` |
| Audit log | GET | `/audit` |
| Audit export | GET | `/audit/export` |
| List accounts | GET | `/accounts` |
| Create account | POST | `/accounts/create` |
| Suspend account | POST | `/accounts/:accountId/suspend` |
| Revoke account | POST | `/accounts/:accountId/revoke` |
| Reactivate account | POST | `/accounts/:accountId/reactivate` |
| Reset credentials | POST | `/accounts/:accountId/reset-credentials` |
| Active policy | GET | `/policy/active` |
| Policy versions | GET | `/policy/versions` |
| Create policy | POST | `/policy/create` |
| Activate policy | POST | `/policy/:policyId/activate` |
| Adjust thresholds | PATCH | `/policy/thresholds` |
| Emergency state | GET | `/emergency/state` |
| Writes disabled | POST | `/emergency/writes-disabled` |
| Full lockdown | POST | `/emergency/full-lockdown` |
| Deactivate emergency | POST | `/emergency/deactivate` |
| Mass revoke sessions | POST | `/emergency/mass-revoke-sessions` |
| User search | GET | `/users/search` ⚠️ confirm exists |
| Settings — password | POST | `/settings/password` ⚠️ confirm exists |
| Settings — TOTP | POST | `/settings/totp/regenerate` ⚠️ confirm exists |
| Settings — sessions | GET | `/settings/sessions` ⚠️ confirm exists |
| Settings — revoke session | DELETE | `/settings/sessions/:sessionId` ⚠️ confirm exists |

⚠️ = not confirmed in route manifest. Verify with backend before building.

---

## What You Do Not Need to Build

- Any moderation logic or policy rules
- Session security (HttpOnly cookies, CSRF generation, step-up enforcement — all backend)
- Any connection to Rora's main frontend, its components, or its design system
- Any public-facing pages
- Report buttons on Rora Main or Verse (those belong to the main frontend)
- The public report endpoint (`POST /rora/main/moderation/report`) — that is a main app route, not a portal route