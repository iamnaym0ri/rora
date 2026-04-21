# Admin Portal — Audit Resolution + Operational Control Expansion
**Date:** 2026-04-19
**Scope:** Acts on the findings in `docs/admin-portal-audit-2026-04-19.md` and adds additional operational controls so the portal can replace manual file/DB interventions.

---

## Summary

All 5 verified findings from the audit are resolved. One sub-audit claim listed as "verified but should ship a fix" (avg time to decision) was retired rather than patched — the audit explicitly permitted this path. Three additional controls were added on top of the audit's action plan to reduce the need for manual operator work: reactivate suspended privileged accounts, include-inactive visibility, and Dashboard refresh.

Build: `npm run build` in `rora-admin-portal/` — **pass** (460 KB js bundle emitted to `backend-logic/priv-portal-dist/`).

---

## What was fixed (audit findings)

### Finding 1 + 5 — Pagination hard-coded off on list screens → **fixed**
**How:** Added a shared `components/Paginator.jsx` (prev/next + per-page size selector). Pagination is heuristic: "Next" enables when the server returned `limit` items (likely more available). The backend doesn't return totals, so we avoid faking one.

Wired into:
- `ReportsScreen.jsx` (label: "reports", default 50)
- `AppealsScreen.jsx` (label: "appeals", default 50)
- `FeedbackScreen.jsx` (label: "feedback items", default 50)
- `BugReportsScreen.jsx` (label: "bug reports", default 50)
- `AuditScreen.jsx` (label: "events", default 100)

Skipped on purpose:
- `UsersScreen.jsx` — search result UI; single-page result is conventional.
- `AccountsScreen.jsx` — backend `/accounts` has no `limit/offset` params; the account list is small by design (mod/admin/root). Reactivate-visibility was the bigger gap there and is addressed below.
- `QueueScreen.jsx` — already had working Prev/Next. Adding the shared component would just churn working code; added a Refresh button instead (Finding 4).

**Page-filter coupling:** each screen now resets offset to 0 when filters change (status/category/tab). Previously the screens already reset implicitly because they only loaded page 0.

CSS: new `.paginator`, `.paginator__info`, `.paginator__controls`, `.paginator__size`, `.table-meta__actions` blocks added to `src/index.css`.

### Finding 2 — PerformanceScreen blank "Avg time to decision" column → **fixed (removed)**
**How:** Removed the column, its header, and dropped the `formatDurationMinutes` import. The backend `/accounts/performance` response does not include a decision-time field, so option (b) from the audit was chosen ("remove the column until the metric is computed").

Plumbing the real metric would require joining `moderation_events` against the originating `content_reports` / queue item to get a queue-entry timestamp. That is a non-trivial backend change and is out of scope for this pass — flagged below under **Deferred**.

### Finding 3 — `window.confirm` / `window.prompt` on 4 sites → **fixed**
**How:** New reusable `components/InlineConfirmPanel.jsx`. Takes `title`, `description`, `tone` (warning/danger/accent), optional `reasonLabel` for simple text reason capture, and a `busy` prop so parent state drives the button disabled state. Uses existing `.inline-confirm` CSS hooks — no new styling except what `Paginator` introduced.

Replaced the 4 call sites cited by the audit:
- `FeedbackDetailScreen.jsx:214` — close feedback thread
- `AccountsScreen.jsx:132` — suspend privileged account
- `AccountsScreen.jsx:388` — revoke non-admin privileged account (admin revoke still routes to `InlineStepUpPanel`)
- `BackerCodesScreen.jsx:179` — revoke backer code (reason field preserved as optional text input inside the panel)

No new step-up was added — the audit called that out as a consideration rather than a requirement, and the existing step-up flow on admin revoke remains the stronger gate.

### Finding 4 — No manual refresh on list screens → **fixed**
**How:** Added a dedicated Refresh button (reusing `button button--ghost`) in the `table-meta` row of every list screen that was missing one. Consistent "Refresh…" / "Refreshing…" label per `disabled={loading}`.

Wired:
- `ReportsScreen`, `AppealsScreen`, `FeedbackScreen`, `BugReportsScreen`, `AuditScreen`, `AccountsScreen`, `QueueScreen`, `DashboardScreen`.

Auto-polling was not added. Reason: per audit's guidance, network cost is real and a per-user toggle is better than default-on. Deferred unless there's an explicit ask later.

---

## Additional controls added (beyond the audit)

These address the user's ask to reduce manual-file/DB intervention. Each is small, backward-compatible, and reuses existing permission checks.

### A. Reactivate suspended privileged accounts (previously admin could only suspend)

**Problem:** `/accounts/:accountId/reactivate` existed on the backend (`privilegeManagementService.reactivateAccount`) but the portal had no way to (1) see suspended accounts or (2) trigger reactivation. To get a suspended mod back, an admin had to hit the DB directly.

**Change:**
1. Backend `privilegeRouter.js` — `GET /accounts` now accepts `includeInactive=true`, piped through to the existing `listAccounts({ includeInactive })` service that already supported it. Default behaviour is unchanged (active-only).
2. Frontend `AccountsScreen.jsx` — new "Include inactive" checkbox in the table meta row. When enabled, suspended and revoked accounts appear with their status badge, and the action column swaps:
   - Suspended row → **Reactivate** button (accent tone) that confirms through `InlineConfirmPanel`.
   - Revoked row → no action buttons (revocation is terminal; Reset credentials disabled).
   - Active row → unchanged (Suspend / Revoke / Reset credentials).
3. `runReactivate()` posts to `/accounts/:accountId/reactivate` and reloads the list.

**Permission:** Inherits existing `manage_mods` / `manage_admins` checks on the backend. No new action name needed.

**Audit trail:** The backend already records `account_reactivated` via `recordAuditEvent`, visible in the existing Audit screen.

### B. DashboardScreen manual refresh + last-refreshed timestamp
Small QoL: the dashboard counters now have a Refresh button and a "Last refreshed HH:MM:SS" footnote. Previously the only way to get fresh counts was to navigate away and back. This was technically covered by Finding 4's spirit but wasn't on the audit's numbered list; adding it keeps the pattern consistent everywhere counters are shown.

---

## What was NOT changed (with reasoning)

- **Permission model.** Kept flat server-driven action list. The audit explicitly flagged this as a "Do not change."
- **Step-up flow.** No new step-up gates were added. Existing gates on policy activation, emergency state changes, admin-tier revocation, and credential resets are sufficient.
- **QueueScreen's pagination.** Left as-is. Working code, would only be touched if converting to the shared Paginator — audit's plan allowed either.
- **Axios / CSRF plumbing.** Untouched.
- **iPad drawer layout.** Untouched.

---

## Deferred items (logged, not acted on)

These should live on the next sprint's list, not this one.

1. **Real "Avg time to decision" metric** for PerformanceScreen. Requires backend computation using the queue-entry timestamp; column was removed rather than faked. Low priority — other performance columns remain useful.
2. **Bulk resolve/escalate** on ReportsScreen and AppealsScreen. Audit's "optional but cheap"; skipping this pass to keep diff small.
3. **Per-item status in batch results.** Backend returns aggregate counts on `/actions/batch`; portal doesn't surface which items failed. Requires backend response shape change.
4. **Richer error surfacing** (error codes alongside messages). Current messages are user-friendly but opaque to debug. Out of scope here.
5. **Global search** (entity-by-ID cross-cutting lookup). Would need new backend capability; not part of this pass.
6. **Auto-polling for list screens**, gated behind a Settings toggle. Skipped by design.
7. **Paginator on `/accounts`.** Needs backend `limit`/`offset` support first; the account list is small enough that this isn't biting operators yet.

---

## Files changed

### Frontend (portal)
- `rora-admin-portal/src/components/Paginator.jsx` — **new**
- `rora-admin-portal/src/components/InlineConfirmPanel.jsx` — **new**
- `rora-admin-portal/src/screens/PerformanceScreen.jsx` — column removed
- `rora-admin-portal/src/screens/ReportsScreen.jsx` — paginator + refresh + paged fetch
- `rora-admin-portal/src/screens/AppealsScreen.jsx` — paginator + refresh + paged fetch
- `rora-admin-portal/src/screens/FeedbackScreen.jsx` — paginator + refresh + paged fetch
- `rora-admin-portal/src/screens/BugReportsScreen.jsx` — paginator + refresh + paged fetch
- `rora-admin-portal/src/screens/AuditScreen.jsx` — paginator + refresh + paged fetch
- `rora-admin-portal/src/screens/AccountsScreen.jsx` — inline confirm overlays, reactivate, include-inactive toggle, refresh
- `rora-admin-portal/src/screens/FeedbackDetailScreen.jsx` — inline confirm overlay on close
- `rora-admin-portal/src/screens/BackerCodesScreen.jsx` — inline confirm overlay on revoke
- `rora-admin-portal/src/screens/QueueScreen.jsx` — refresh button in table meta
- `rora-admin-portal/src/screens/DashboardScreen.jsx` — refresh button + last-refreshed
- `rora-admin-portal/src/index.css` — paginator + table-meta action CSS

### Backend
- `backend-logic/moderationArch/privilege/privilegeRouter.js` — `GET /accounts` accepts `includeInactive=true` (forwarded to existing service). No behavior change when the flag is absent.

No migrations. No new env vars. Response contracts unchanged (the `/accounts` GET still returns `{ accounts: [...] }` with the same row shape).

---

## Verification

- `npm run build` in `rora-admin-portal/` — pass, bundle emitted to `backend-logic/priv-portal-dist/` (the server's static-serve dir), so the build was effectively deployed locally.
- Spot-checked each modified file for: correct imports, no orphaned variables, no `window.confirm`/`window.prompt` remaining in the 4 audit sites (grep `window.confirm\|window.prompt` against `rora-admin-portal/src/screens` → 0 results).
- Backend route change is a permissive query-param add; no existing callers are affected.

Not verified (requires running app + live data):
- Visual/UX smoke of each list screen in a browser.
- End-to-end reactivate flow against a suspended account.
- Backer-code revoke with a reason posted to the backend.

These are standard next-session verifications once the portal is re-deployed.

---

## Related docs

- `docs/admin-portal-audit-2026-04-19.md` — the audit this report answers.
- `docs/portalControlsImplementationReport.md` — historical control-surface implementation log.
- `docs/privilegePortalManifest.md` — portal charter.
