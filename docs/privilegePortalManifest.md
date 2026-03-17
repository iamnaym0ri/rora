# Privilege Portal — Route Manifest & Response Shapes

> **For:** Frontend agent building the admin portal UI
> **Backend mount:** Portal router at `/p/${PRIV_PORTAL_TOKEN}` (env secret)
> **Public report endpoint:** `/rora/main/moderation/report` (regular user auth)
> **All portal routes below are relative to the portal base path.**

---

## Auth & Session

Portal auth is **completely separate** from the main Rora user session. It uses its own cookie (`priv_session`), its own CSRF token (`priv_csrf` cookie + `x-priv-csrf-token` header), and its own credential domain (username + password + TOTP).

### CSRF Bootstrap

Every portal page load must fetch a CSRF token before any state-changing request.

| | |
|---|---|
| **Route** | `GET /csrf` |
| **Auth** | None |
| **Response** | `{ ok: true, token: string }` |
| **Side effect** | Sets `priv_csrf` cookie (httpOnly: false). Frontend must send this value as `x-priv-csrf-token` header on all POST/PATCH/DELETE requests. |

---

### Login

| | |
|---|---|
| **Route** | `POST /auth/login` |
| **Auth** | None (CSRF required) |
| **Body** | `{ username: string, password: string, totpCode: string }` |
| **Success 200** | `{ account: PrivilegedAccount, tier: "root" \| "admin" \| "mod" }` |
| **Error 401** | `{ error: "Invalid credentials" }` |
| **Side effect** | Sets `priv_session` HttpOnly cookie (Secure, SameSite=Strict). |

```ts
// PrivilegedAccount shape (returned from login and /auth/me)
{
  id: string,          // uuid
  username: string,
  tier: "root" | "admin" | "mod",
  status: "active" | "suspended" | "revoked",
  ip_allowlist: string[] | null,
  last_login_at: string | null,  // ISO
  created_at: string,  // ISO
}
```

---

### Session Check

| | |
|---|---|
| **Route** | `GET /auth/me` |
| **Auth** | Session required |
| **Response** | `{ account: PrivilegedAccount, availableActions: string[] }` |

`availableActions` is the complete list of action keys the logged-in tier can perform. Use this to gate UI elements.

---

### Logout

| | |
|---|---|
| **Route** | `POST /auth/logout` |
| **Auth** | Session required |
| **Response** | `{ ok: true }` |
| **Side effect** | Invalidates session row, clears cookie. |

---

### Step-Up Authentication

Required before destructive Root actions. The UI should show a re-auth modal (password + TOTP) and attach the returned token to the follow-up request.

| | |
|---|---|
| **Route** | `POST /auth/step-up` |
| **Auth** | Session required |
| **Body** | `{ password: string, totpCode: string }` |
| **Success 200** | `{ stepUpToken: string, expiresIn: 300 }` |
| **Error 401** | `{ error: "Step-up verification failed" }` |

**How to use the token:** Include it as `stepUpToken` in the JSON body of the follow-up request, OR as `x-step-up-token` header. Token is **single-use** and expires in **5 minutes**.

**Actions requiring step-up:**
- `platform_kill_switch` (all emergency controls)
- `activate_policy`
- `promote_admin`
- `revoke_admin`
- `configure_portal_path`
- `set_ip_allowlist`
- `mass_session_revoke`
- `export_audit`

---

## Review Queue

### List Pending Items

| | |
|---|---|
| **Route** | `GET /queue/pending` |
| **Auth** | Session required |
| **Min tier** | Mod |
| **Query params** | `?limit=50&offset=0&subjectType=post` (all optional) |
| **Response** | `{ items: ModerationSubjectState[], count: number }` |

### List Flagged Items

| | |
|---|---|
| **Route** | `GET /queue/flagged` |
| **Auth** | Session required |
| **Min tier** | Mod |
| **Query params** | `?limit=50&offset=0` |
| **Response** | `{ items: ModerationSubjectState[], count: number }` |

### Item Detail

| | |
|---|---|
| **Route** | `GET /queue/item/:subjectType/:subjectId` |
| **Auth** | Session required |
| **Min tier** | Mod |
| **Response** | `{ modState: ModerationSubjectState, rawContent: NormalizedSubject \| null, auditTrail: ModerationEvent[], reports: ContentReport[] }` |
| **Error 404** | `{ error: "Subject not found" }` |

```ts
// ModerationSubjectState (from moderation_subject_state table)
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
  actioned_by: string | null,    // privileged account id
  created_at: string,            // ISO
  updated_at: string,            // ISO
}

// NormalizedSubject (content snapshot for review)
{
  subject_type: SubjectType,
  subject_id: string,
  origin_architecture: "main" | "verse",
  verse_type: string | null,
  user_id: number,
  verse_subaccount_id: number | null,
  content_kind: string,          // "main_post", "verse_post", "comment", "main_dm", etc.
  text_payload: string | null,
  media_payload: any[] | null,
  metadata_snapshot: object,     // full row data from source table
  created_at: string,            // ISO
}

// ModerationEvent (from moderation_events table)
{
  id: number,
  subject_type: SubjectType,
  subject_id: string,
  event_type: ModEventType,
  actor_type: "system" | "user" | "mod" | "admin" | "root",
  actor_id: string | null,
  previous_state: { visibility: string, decision: string } | null,
  new_state: { visibility: string, decision: string } | null,
  reason_codes: string[],
  policy_version: string | null,
  ip_address: string | null,
  session_id: string | null,
  created_at: string,
}

// ContentReport (from content_reports table)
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
  created_at: string,
}
```

---

## Moderation Actions

All moderation actions return the updated `ModerationSubjectState` row. All generate audit log entries.

### Clear (mark as clean)

| | |
|---|---|
| **Route** | `POST /actions/clear` |
| **Min tier** | Mod |
| **Body** | `{ subjectType: string, subjectId: string }` |
| **Response** | `{ updated: ModerationSubjectState }` |
| **Effect** | Sets visibility → `visible`, decision → `clean`. |

### Soft Hide

| | |
|---|---|
| **Route** | `POST /actions/soft-hide` |
| **Min tier** | Mod |
| **Body** | `{ subjectType: string, subjectId: string, reasonCodes?: string[] }` |
| **Response** | `{ updated: ModerationSubjectState }` |
| **Effect** | Sets visibility → `soft_hidden`, decision → `actioned`. Content omitted from feeds but not shown as removed. |

### Quarantine

| | |
|---|---|
| **Route** | `POST /actions/quarantine` |
| **Min tier** | Admin |
| **Body** | `{ subjectType: string, subjectId: string, reasonCodes?: string[] }` |
| **Response** | `{ updated: ModerationSubjectState }` |
| **Effect** | Sets visibility → `quarantined`, decision → `pending_review`. Content hidden, shown as "under review" to owner. |

### Remove

| | |
|---|---|
| **Route** | `POST /actions/remove` |
| **Min tier** | Admin |
| **Body** | `{ subjectType: string, subjectId: string, reasonCodes?: string[] }` |
| **Response** | `{ updated: ModerationSubjectState }` |
| **Effect** | Sets visibility → `removed`, decision → `actioned`. Content fully stripped, replacement notice shown. |

### Restore

| | |
|---|---|
| **Route** | `POST /actions/restore` |
| **Min tier** | Admin |
| **Body** | `{ subjectType: string, subjectId: string }` |
| **Response** | `{ updated: ModerationSubjectState }` |
| **Effect** | Sets visibility → `visible`, decision → `clean`. Reverses any prior action. |

---

## Reports

### List Reports

| | |
|---|---|
| **Route** | `GET /reports` |
| **Min tier** | Mod |
| **Query params** | `?status=open&limit=50&offset=0` (all optional) |
| **Response** | `{ reports: ContentReport[] }` |
| **Valid status filters** | `open`, `under_review`, `resolved_action`, `resolved_no_action`, `escalated` |

### Get Single Report

| | |
|---|---|
| **Route** | `GET /reports/:reportId` |
| **Min tier** | Mod |
| **Response** | `{ report: ContentReport }` |
| **Error 404** | `{ error: "Report not found" }` |

### Resolve Report

| | |
|---|---|
| **Route** | `POST /reports/:reportId/resolve` |
| **Min tier** | Mod |
| **Body** | `{ action: "action" \| "no_action" }` |
| **Response** | `{ report: ContentReport }` |
| **Effect** | Sets status to `resolved_action` or `resolved_no_action`, stamps `resolved_by` and `resolved_at`. |

### Escalate Report

| | |
|---|---|
| **Route** | `POST /reports/:reportId/escalate` |
| **Min tier** | Mod |
| **Body** | `{}` (empty) |
| **Response** | `{ report: ContentReport }` |
| **Effect** | Sets status to `escalated`. |

---

## User Management

### Restrict User (temporary)

| | |
|---|---|
| **Route** | `POST /users/:userId/restrict` |
| **Min tier** | Mod (≤24h), Admin (>24h) |
| **Body** | `{ duration: number, restrictions?: { reasons: string[] } }` |
| **Response** | `{ restricted: true, durationHours: number }` |
| **Note** | `duration` is in hours. If >24, requires Admin tier. |

### Ban User

| | |
|---|---|
| **Route** | `POST /users/:userId/ban` |
| **Min tier** | Admin |
| **Body** | `{ reason?: string }` |
| **Response** | `{ banned: true }` |
| **Effect** | Sets user_profile visibility → `removed`, decision → `actioned`. |

### Lift Ban

| | |
|---|---|
| **Route** | `POST /users/:userId/lift-ban` |
| **Min tier** | Admin |
| **Body** | `{}` (empty) |
| **Response** | `{ banLifted: true }` |
| **Effect** | Sets user_profile visibility → `visible`, decision → `clean`. |

---

## Privileged Account Management

### List Accounts

| | |
|---|---|
| **Route** | `GET /accounts` |
| **Auth** | Session required |
| **Query params** | `?tier=mod` (optional) |
| **Response** | `{ accounts: PrivilegedAccount[] }` |
| **Visibility** | Root sees all accounts. Admin sees only Mod accounts. |

### Create Account

| | |
|---|---|
| **Route** | `POST /accounts/create` |
| **Min tier** | Admin (can create Mod), Root (can create Admin — **requires step-up**) |
| **Body** | `{ username: string, password: string, tier: "mod" \| "admin", ipAllowlist?: string[] }` |
| **Success 201** | `{ account: { id, username, tier }, totpSecret: string }` |
| **Error 400** | `{ error: string, code?: string }` |
| **Note** | `totpSecret` is shown **once** for the new account to set up their authenticator app. The UI must display this (ideally as QR code). |

**Password policy (enforced server-side):**
- Minimum 16 characters
- Must contain: uppercase, lowercase, number, symbol

### Suspend Account

| | |
|---|---|
| **Route** | `POST /accounts/:accountId/suspend` |
| **Min tier** | Admin (Mods only), Root (anyone) |
| **Body** | `{ stepUpToken?: string }` |
| **Response** | `{ suspended: true }` |

### Revoke Account

| | |
|---|---|
| **Route** | `POST /accounts/:accountId/revoke` |
| **Min tier** | Admin (Mods only), Root (anyone — **requires step-up** for Admin targets) |
| **Body** | `{ stepUpToken?: string }` |
| **Response** | `{ revoked: true }` |

### Reactivate Account

| | |
|---|---|
| **Route** | `POST /accounts/:accountId/reactivate` |
| **Min tier** | Admin (Mods only), Root (anyone) |
| **Body** | `{ stepUpToken?: string }` |
| **Response** | `{ reactivated: true }` |

### Reset Credentials

| | |
|---|---|
| **Route** | `POST /accounts/:accountId/reset-credentials` |
| **Min tier** | Admin (Mods only), Root (anyone) |
| **Body** | `{ newPassword?: string, resetTotp?: boolean, stepUpToken?: string }` |
| **Response** | `{ passwordReset: boolean, totpReset: boolean, newTotpSecret?: string }` |
| **Note** | `newTotpSecret` only present if `resetTotp: true`. Show once for re-enrollment. |

---

## Policy Management

### List Policy Versions

| | |
|---|---|
| **Route** | `GET /policy/versions` |
| **Min tier** | Admin |
| **Response** | `{ versions: PolicyVersion[] }` |

### Get Active Policy

| | |
|---|---|
| **Route** | `GET /policy/active` |
| **Min tier** | Admin |
| **Response** | `{ policy: PolicyVersion }` |

```ts
// PolicyVersion (from moderation_policy_versions table)
{
  id: number,
  version: string,         // semver, e.g. "1.0.0"
  policy_config: {         // JSONB — the full config
    classifiers: {
      textPatternMatching: { enabled: boolean },
      mediaScanning: { enabled: boolean },
      rateLimitAbuse: { enabled: boolean },
    },
    autoFlagThresholds: {
      reportCount: number,         // reports before auto-flag
      confidenceScore: number,     // classifier score threshold
    },
    autoQuarantineThresholds: {
      reportCount: number,
      confidenceScore: number,
    },
    rateLimits: {
      postsPerHour: number,
      commentsPerHour: number,
      messagesPerMinute: number,
    },
    textBlocklist: string[],
    autoRemovePatterns: string[],  // regex patterns for hard-policy removal
  },
  is_active: boolean,
  created_by: string | null,  // privileged account id
  activated_at: string | null,
  created_at: string,
}
```

### Create Policy Version

| | |
|---|---|
| **Route** | `POST /policy/create` |
| **Min tier** | Root |
| **Step-up** | Required |
| **Body** | `{ version: string, policyConfig: object, stepUpToken: string }` |
| **Success 201** | `{ policyVersion: PolicyVersion }` |
| **Error 403** | `{ error: "Step-up required", code: "step_up_required" }` |

### Activate Policy Version

| | |
|---|---|
| **Route** | `POST /policy/:policyId/activate` |
| **Min tier** | Root |
| **Step-up** | Required |
| **Body** | `{ stepUpToken: string }` |
| **Response** | `{ activated: PolicyVersion }` |
| **Error 403** | `{ error: "Step-up required", code: "step_up_required" }` |
| **Side effect** | Deactivates all other versions. Invalidates policy cache. |

---

## Emergency Controls

All emergency controls are **Root only** and require **step-up authentication**.

### Get Emergency State

| | |
|---|---|
| **Route** | `GET /emergency/state` |
| **Min tier** | Root |
| **Response** | `{ state: EmergencyState }` |

```ts
// EmergencyState (from platform_emergency_state table, single row)
{
  id: 1,
  state: "normal" | "writes_disabled" | "full_lockdown",
  activated_by: string | null,   // privileged account id
  activated_at: string | null,   // ISO
  message: string | null,
  updated_at: string,
}
```

### Activate Writes Disabled

| | |
|---|---|
| **Route** | `POST /emergency/writes-disabled` |
| **Min tier** | Root |
| **Step-up** | Required |
| **Body** | `{ message?: string, stepUpToken: string }` |
| **Response** | `{ state: EmergencyState }` |
| **Effect** | All non-GET requests to the main app return 503. Portal remains accessible. |

### Activate Full Lockdown

| | |
|---|---|
| **Route** | `POST /emergency/full-lockdown` |
| **Min tier** | Root |
| **Step-up** | Required |
| **Body** | `{ message?: string, stepUpToken: string }` |
| **Response** | `{ state: EmergencyState }` |
| **Effect** | ALL main app requests return 503. Portal remains accessible. |

### Deactivate (return to normal)

| | |
|---|---|
| **Route** | `POST /emergency/deactivate` |
| **Min tier** | Root |
| **Step-up** | Required |
| **Body** | `{ stepUpToken: string }` |
| **Response** | `{ state: EmergencyState }` |

### Mass Revoke User Sessions

| | |
|---|---|
| **Route** | `POST /emergency/mass-revoke-sessions` |
| **Min tier** | Root |
| **Step-up** | Required |
| **Body** | `{ stepUpToken: string }` |
| **Response** | `{ revoked: true, count: number }` |

---

## Audit Log

| | |
|---|---|
| **Route** | `GET /audit` |
| **Auth** | Session required |
| **Query params** | `?limit=100&offset=0&since=2026-03-16T00:00:00Z` (all optional) |
| **Response** | `{ events: AuditEvent[] }` |

**Visibility by tier:**
- **Root** (`view_full_audit`): Sees all audit events.
- **Admin** (`view_mod_audit`): Sees moderation events, excludes Root-level actions.
- **Mod** (`view_own_audit`): Sees only their own events.

```ts
// AuditEvent (from privilege_audit_log table)
{
  id: number,
  actor_account_id: string,      // privileged account uuid
  actor_tier: "root" | "admin" | "mod",
  action_type: string,           // see PRIV_AUDIT_ACTIONS below
  target_type: string | null,    // "privileged_account" | "user" | "content" | "policy" | "platform" | "session"
  target_id: string | null,
  payload: object | null,        // action-specific details
  ip_address: string | null,
  session_id: string | null,
  step_up_verified: boolean,
  created_at: string,
}
```

---

## Dashboard Stats

| | |
|---|---|
| **Route** | `GET /stats` |
| **Min tier** | Mod |
| **Response** | `{ pendingReview: number, flagged: number }` |

---

## Public Report Endpoint (Regular Users)

This is NOT on the portal router. It's mounted on the main app at `/rora/main/moderation/report`.

| | |
|---|---|
| **Route** | `POST /rora/main/moderation/report` |
| **Auth** | Regular Rora session (requireAuth) |
| **Body** | `{ subject_type: string, subject_id: string, origin_architecture: "main" \| "verse", verse_type?: string, reason_code: string, details?: string, subaccount_id?: number }` |
| **Success 201** | `{ reportId: number, status: "open", autoActioned: boolean }` |
| **Error 400** | `{ error: "Missing required fields: ..." }` |
| **Error 409** | `{ error: "Already reported" }` |

---

## Enums Reference

### SubjectType
`"post"` | `"comment"` | `"main_dm_message"` | `"verse_dm_message"` | `"verse_chat_message"` | `"user_profile"` | `"verse_profile"`

### VisibilityState
`"visible"` | `"soft_hidden"` | `"quarantined"` | `"removed"`

### DecisionState
`"clean"` | `"flagged"` | `"pending_review"` | `"actioned"`

### ReasonCode
`"illegal_content"` | `"csam"` | `"credible_threat"` | `"doxxing"` | `"targeted_harassment"` | `"spam"` | `"coordinated_abuse"` | `"self_harm"` | `"misinformation"` | `"adult_policy_violation"` | `"impersonation"` | `"copyright"` | `"other"`

### ReportStatus
`"open"` | `"under_review"` | `"resolved_action"` | `"resolved_no_action"` | `"escalated"`

### EmergencyStateValue
`"normal"` | `"writes_disabled"` | `"full_lockdown"`

### PrivilegeTier
`"root"` | `"admin"` | `"mod"`

### AccountStatus
`"active"` | `"suspended"` | `"revoked"`

### AuditActionType
`"login"` | `"logout"` | `"session_revoked"` | `"account_created"` | `"account_promoted"` | `"account_demoted"` | `"account_suspended"` | `"account_revoked"` | `"content_cleared"` | `"content_soft_hidden"` | `"content_quarantined"` | `"content_removed"` | `"content_restored"` | `"decision_overridden"` | `"user_restricted"` | `"user_banned"` | `"user_ban_lifted"` | `"report_resolved"` | `"report_escalated"` | `"policy_version_created"` | `"policy_activated"` | `"policy_threshold_adjusted"` | `"portal_path_changed"` | `"ip_allowlist_changed"` | `"platform_kill_switch_activated"` | `"platform_kill_switch_deactivated"` | `"session_force_revoked"` | `"step_up_auth_completed"` | `"step_up_auth_failed"` | `"export_requested"`

---

## Action → Tier Matrix

| Action | Mod | Admin | Root |
|--------|-----|-------|------|
| review_queue | yes | yes | yes |
| clear_content | yes | yes | yes |
| soft_hide_content | yes | yes | yes |
| quarantine_content | — | yes | yes |
| remove_content | — | yes | yes |
| restore_content | — | yes | yes |
| handle_reports | yes | yes | yes |
| escalate_report | yes | yes | yes |
| resolve_report | yes | yes | yes |
| temp_restrict_user_short (≤24h) | yes | yes | yes |
| temp_restrict_user_long (>24h) | — | yes | yes |
| ban_user | — | yes | yes |
| lift_ban | — | yes | yes |
| view_own_audit | yes | yes | yes |
| view_mod_audit | — | yes | yes |
| view_full_audit | — | — | yes |
| view_moderation_stats | yes | yes | yes |
| adjust_policy_thresholds | — | yes | yes |
| create_policy_version | — | — | yes ★ |
| activate_policy | — | — | yes ★ |
| manage_mods | — | yes | yes |
| promote_admin | — | — | yes ★ |
| revoke_admin | — | — | yes ★ |
| platform_kill_switch | — | — | yes ★ |
| mass_session_revoke | — | — | yes ★ |
| configure_portal_path | — | — | yes ★ |
| set_ip_allowlist | — | — | yes ★ |
| export_audit | — | — | yes ★ |

★ = requires step-up authentication

---

## Error Convention

All errors follow the same shape:

```json
{ "error": "Human-readable message", "code": "machine_code" }
```

- `code` is optional, only present when the frontend needs to branch on it (e.g., `"step_up_required"`).
- HTTP 401 = bad/missing credentials
- HTTP 403 = authenticated but insufficient tier, or CSRF/step-up failure
- HTTP 404 = subject/report/account not found
- HTTP 409 = duplicate (e.g., already reported)
- HTTP 500 = server error

---

## CSRF Flow Summary

1. `GET /csrf` → receive `{ token }` + `priv_csrf` cookie is set
2. On every POST/PATCH/DELETE, send `x-priv-csrf-token: <token>` header (value from step 1)
3. Backend compares cookie vs header using timing-safe comparison

---

## Session Flow Summary

1. `POST /auth/login` with `{ username, password, totpCode }` → sets `priv_session` cookie
2. All subsequent requests carry the cookie automatically
3. `GET /auth/me` to verify session + get `availableActions`
4. Session auto-expires: Root/Admin 8h max / 4h inactivity, Mod 4h max / 2h inactivity
5. For step-up actions: `POST /auth/step-up` → get `stepUpToken` → include in next request body
