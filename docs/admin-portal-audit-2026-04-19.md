# Admin Portal Functional Audit — 2026-04-19

## Purpose of this document

This is an audit of the **rora admin portal** (`/home/iamnaym0ri/projects/rora/rora-admin-portal`) assessing functional completeness, consistency, and how much real control it exercises over the rora platform. It is written so a future reader with zero context can pick it up and act.

The audit was done on commit `4d726f5d` (branch `main`). It was triggered by the question "as a whole, is the portal in its best shape?"

**Methodology note:** findings below were produced in two passes — an exploration pass by a subagent, and a verification pass where I spot-checked the subagent's claims by reading the actual files. Where the subagent was wrong, I note that so the same mistake isn't re-introduced into future docs. Claims below are tagged **[verified]** or **[unverified]** accordingly.

---

## Executive summary

The portal covers the full happy-path for the core moderation and platform-control workflows. User discipline (ban, restrict, suspend, erase), account lifecycle (suspend/revoke/reactivate), emergency controls, policy versioning, fulfillment (backer codes + reservations), and the moderation queue are all wired end-to-end. Auth is CSRF-protected, permissions are server-driven, and step-up auth is enforced on the most destructive surfaces (policy activation, emergency state, credential resets).

Where it falls short is **operational scale and UX consistency**, not capability. The biggest issues are:

1. **Pagination is hard-coded off** on every list screen — `limit: 50, offset: 0` with no "load more." Unusable past the first page.
2. **One real dead column** — `PerformanceScreen.jsx:108` literally renders `formatDurationMinutes(null)`, so "Avg time to decision" is always blank.
3. **Destructive-action confirmation is inconsistent** — some paths use proper step-up overlays, others use `window.confirm()` / `window.prompt()` (4 call sites).
4. **No manual refresh / auto-refresh** on list screens; data is stale until a user navigates away and back.

None of these block shipping, but they will cause operator pain once there is real volume.

---

## Scope of the portal

### Screens present (24 total)
Location: `rora-admin-portal/src/screens/`

| Screen | Capability |
| --- | --- |
| `DashboardScreen` | Top-line counters + shortcuts |
| `QueueScreen` | Moderation queue: filter, sort, batch/single actions, assign |
| `ReportsScreen` | Reports list + resolve/escalate |
| `AppealsScreen` / `AppealDetailScreen` | Appeals list + uphold/overturn/escalate |
| `UsersScreen` / `UserDetailScreen` | Search privileged user history + restrict/suspend/ban/erase/purge |
| `AccountsScreen` | Create mod/admin/root accounts; suspend, revoke, reset credentials |
| `AuditScreen` | Audit log viewer |
| `PolicyScreen` | Policy versioning, activation (step-up required) |
| `SystemScreen` | Signup mode, waitlist URL, backer claim mode, email sender config |
| `BackerCodesScreen` | Generate/revoke backer codes, manually grant backer badge |
| `ReservationsScreen` | Username reservations, CSV import, confirmation/reopen email blasts |
| `PerformanceScreen` | Mod performance metrics (partly broken — see Finding #2) |
| `TransparencyScreen` | Moderation transparency reports, JSON/CSV export |
| `EmergencyScreen` | Writes-disabled / full lockdown / mass revoke sessions (step-up) |
| `ReadinessScreen` | Platform health snapshot (read-only) |
| `SettingsScreen` | Root-only appearance personalization |
| `BugReportsScreen` / `BugReportDetailScreen` | Triage bugs — assign, comment, override severity, resolve |
| `FeedbackScreen` / `FeedbackDetailScreen` | Triage feedback — respond, assign, close |
| `ContentDetailScreen` | Single content item moderation |
| `GateScreen` | Login + TOTP + brute-force lockout |

### Permission model [verified]
`rora-admin-portal/src/portal/PortalContext.jsx` loads `availableActions` from `/auth/me`. Screens gate UI with `can("action_name")` or `hasAnyAction([...])`. Action names are listed in `PortalShell.jsx:8-35` for the nav, and inside each screen for button visibility.

- **Strength:** server-driven. Client cannot fabricate permissions.
- **Weakness:** flat list of action names — no role hierarchy, no scope, no action-level expiry. Step-up is enforced per-screen (policy, emergency, credential reset) rather than being tied to a "destructive" flag on the action itself.

### Backend control surface reached [verified via grep of `axios.*` calls]
~40 live endpoints. Auth, queue/actions, reports, appeals, users (incl. restrict/ban/suspend/erase — confirmed wired), accounts (incl. suspend/revoke/reset-credentials — confirmed wired), audit, policy, emergency, system settings, mail test-send, fulfillment (backer codes + reservations), platform readiness, bug reports, feedback.

**Correction to an earlier sub-audit claim:** a preliminary scan suggested `UserDetailScreen` showed ban/restrict UI but never called the backend ("dead UI, URGENT"). That is **wrong.** `UserDetailScreen.jsx:208, 242, 261, 298` all call `api.post(...)` against the correct endpoints. Same story for `AccountsScreen.jsx:139, 155, 177` (suspend/revoke/reset-credentials all wired). Do not act on the "dead UI" claim — it does not exist.

---

## Verified findings (act on these)

### Finding 1 — Pagination is hard-coded off [verified]
**Impact:** high (breaks as soon as there's real volume)
**Files/lines:**
- `ReportsScreen.jsx:29-30` — `{ limit: 50, offset: 0 }` hard-coded.
- `AuditScreen.jsx:63-64` — `{ limit: 100, offset: 0 }` hard-coded.
- Same pattern in `AppealsScreen`, `FeedbackScreen`, `BugReportsScreen`, `AccountsScreen` (need to confirm line numbers when acting, but the pattern is consistent).

Nothing caps the offset at a user-visible control; no "next page" button, no infinite scroll, no cursor. After N+1 items, operators are blind.

**What to do:** add a simple offset-based paginator (prev/next + page size selector), or move to cursor-based if the backend supports it. Do not invent a new component per screen — add one shared `<Paginator />` in `components/` and use across all list screens.

### Finding 2 — PerformanceScreen's "Avg time to decision" column is hard-coded to null [verified]
**Impact:** medium (column is always blank; it's noise on the UI)
**Files/lines:** `PerformanceScreen.jsx:108` renders `{formatDurationMinutes(null)}`.

The backend response shape probably includes a field for avg decision time that was never wired up to the table row, or the column was a placeholder for a not-yet-computed metric.

**What to do:** either (a) plumb through the real value from the backend `/accounts/performance` response, or (b) remove the column until the metric is computed. Do not ship a visible column that renders empty.

### Finding 3 — Destructive confirmations use `window.prompt` / `window.confirm` in 4 places [verified]
**Impact:** medium (UX inconsistency; unstyled native dialogs look unprofessional on a privileged tool and are easy to misclick)
**Files/lines:**
- `FeedbackDetailScreen.jsx:215` — `window.confirm("Close this feedback thread?")`
- `AccountsScreen.jsx:132` — `window.confirm(`Suspend ${entry.username}?`)`
- `AccountsScreen.jsx:388` — `window.confirm(`Revoke ${entry.username}?`)`
- `BackerCodesScreen.jsx:179` — `window.prompt("Reason for revoking this code (optional):", "")`

Meanwhile, `UserDetailScreen.jsx` uses proper inline confirmation panels with reason code pickers, and Emergency/Policy screens use `InlineStepUpPanel.jsx`. Standardize on the latter.

**What to do:** replace each `window.confirm`/`window.prompt` with the existing inline confirmation overlay pattern (see `UserDetailScreen.jsx:189-272` for a template). For anything irreversible or account-level, require step-up auth, not just a confirmation.

### Finding 4 — No refresh / auto-refresh on list screens [unverified but high-confidence based on the screens I read]
**Impact:** medium
No obvious "refresh" button on `QueueScreen`, `ReportsScreen`, `AppealsScreen`. Data loads on mount and only reloads on navigation away/back. In a multi-operator environment, one mod's action is invisible to another until they remount the page.

**What to do:** add a lightweight manual refresh control on each list screen. Do not auto-poll by default — the network overhead is real. If polling is wanted later, add it behind an explicit toggle in Settings.

### Finding 5 — Audit screen can never page forward [verified, but subset of Finding 1]
**Files/lines:** `AuditScreen.jsx:63-64` shows `limit: 100, offset: 0`.
Surfaced separately because the audit log is the operator's source of truth for "what happened" — losing older entries is a real investigative handicap. Fixing Finding 1 fixes this too.

---

## Claims from an earlier sub-audit that I checked and could NOT confirm

Keeping these here so a future reader doesn't re-introduce them into the action list.

- **"UserDetailScreen ban/restrict/suspend/erase UI is dead / not wired."** **False.** All four call backend endpoints at the lines cited above.
- **"AccountsScreen cannot suspend/revoke/reset-credentials."** **False.** All three are wired at lines 139, 155, 177.
- **"CSRF token refresh UI is missing."** Not a defect — CSRF refresh is an automatic concern of the axios client, not something that needs a UI.
- **"Permissions are a client-side info leak because `PortalContext` exposes `availableActions` directly."** That's how server-driven permission lists are supposed to work. The client needs to know what it can render. The actual gate is on the backend.

---

## Lower-priority / nice-to-have items

These are real but neither blocking nor urgent.

- **Bulk actions only exist on the queue.** `ReportsScreen` and `AppealsScreen` would benefit from batch resolve/escalate.
- **Search depth varies.** Users: username/ID only. Reservations: multi-field. No global search or content-by-ID lookup.
- **Error messages are generic.** "Unable to load X" with no error code. Hard to debug when something goes wrong in prod.
- **Selection state is ephemeral.** Queue checkboxes don't survive navigation.
- **No per-item status in batch results.** Backend returns aggregate counts; portal doesn't surface which items failed in a partial-success case.
- **PerformanceScreen has no drill-in.** Clicking a mod row doesn't show what actions they took (even though AuditScreen would support it if linked).

---

## Action plan (prioritized)

Do these in this order. Each item is scoped and independent.

1. **[Finding 2] Fix or remove the blank `Avg time to decision` column in PerformanceScreen.** Single line change if the backend already returns the metric; otherwise delete the `<th>` + `<td>` until it does.
2. **[Finding 3] Replace the 4 `window.confirm`/`window.prompt` sites with the existing inline confirmation pattern.** Template is in `UserDetailScreen.jsx`. For account-level actions (suspend/revoke in `AccountsScreen`), consider requiring step-up.
3. **[Finding 1 + 5] Add a shared `<Paginator />` component and wire it into `ReportsScreen`, `AppealsScreen`, `FeedbackScreen`, `BugReportsScreen`, `AccountsScreen`, `AuditScreen`, and `UsersScreen`.** Drive `limit`/`offset` from component state, not hard-coded values.
4. **[Finding 4] Add a manual refresh button on each list screen.** Small, low-risk. No auto-polling by default.
5. **Optional but cheap:** generalize bulk action bar to work across Reports and Appeals the same way it works in the Queue.

---

## What NOT to change

- **Permission model.** It's clean. Don't over-engineer it into RBAC-with-scopes unless there's a real need.
- **Step-up auth flow.** Works, is correctly gated server-side. Reuse it for new destructive paths rather than inventing something new.
- **Axios client + CSRF plumbing.** Boring and correct. Leave alone.
- **The iPad drawer layout** just added in this same session (`PortalShell.jsx` + iPad media query in `index.css`). It's scoped to `(pointer: coarse) and (max-width: 1399px)` so desktop is untouched.

---

## Related docs in this repo

- `docs/portalControlsImplementationReport.md` — implementation history of the control surface.

The original audit also named `docs/privilegePortalManifest.md` and
`docs/full-system-gap-check-2026-03-18.md`, but neither file is present in the
repository or the known external archives. Those two references are retained as
an audit mismatch, not represented as available evidence.

If you're re-reading this doc later and want to re-verify any claim, every finding above has a file path + line number — open the file and check. Do not trust a summary without cross-checking the cited lines.
