# SWEEP-SOCIAL ledger: server

The server role performs no phone or account social actions. The portal pass's own actions are logged here.

| Time (UTC) | Account | Action | Target | Content ID | Reversed (proof) |
|---|---|---|---|---|---|
| 28 Oct | sweep portal account (admin) | portal login, read-only views (reports, held media, cases, appeals, audit), logout | none (no decision, no release, no report change) | — | Nothing to reverse: the session was signed out and the audit trail shows the login and logout (`evidence/catalog/portal-audit-check-results.json`) |
| 29 Oct 02:21:33Z | sweep portal account (admin) | portal login (one session, TOTP generated locally, never printed) | — | — | Session signed out at 02:21:40Z (logout 200) |
| 29 Oct 02:21:36Z | sweep portal account (admin) | triage, then **soft-hide** (reason spam, `[sweep-test]` note) | report `7b819c68-2ede-4e19-b566-132a852236f9` (28 reported 30's DM) | `main_dm_message:336` (owner 30) | **Restored** at 02:21:37Z: visible/clean (audit `content_soft_hidden`, `content_restored`; moderation events `soft_hidden`, `restored`). Residue: the state row keeps reason code `spam` while visible/clean |
| 29 Oct 02:21:37Z | sweep portal account (admin) | **closed** the report (decide keep → `resolved_no_action`) | report `7b819c68-…` | — | Closure is the intended end state (audit `report_resolved`) |
| 29 Oct 02:21:39Z | sweep portal account (admin) | triage, then **soft-hide** (reason spam, `[sweep-test]` note) | report `6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73` (30 reported 28's DM) | `main_dm_message:337` (owner 28) | **Restored** at 02:21:40Z: visible/clean (audit and moderation events as above). Same residue |
| 29 Oct 02:21:40Z | sweep portal account (admin) | **closed** the report (decide keep → `resolved_no_action`) | report `6d6a1ae2-…` | — | Closure is the intended end state (audit `report_resolved`) |

**Portal action pass, 29 Oct:**
- **Scope:** both SWEEP-SOCIAL test reports only. The read-only preflight confirmed that reporter and subject owner are both in {28, 30}; the only other open report (6 Oct) was not touched, and it is still the one open report.
- **Appeal path:** an appeal can be filed only by the content owner from the app (`POST /moderation/appeal`). The portal can only uphold or overturn one, and no appeal existed for either subject. The server never acts as a user, so the appeal step was not exercised. Exercising it needs an owner-account appeal from a phone, then a portal overturn.
- **Evidence:**
  - `evidence/portal/portal-action-pass.mjs` and `portal-action-pass-output.json`;
  - `evidence/catalog/portal-pass-preflight.mjs` with its results;
  - `evidence/catalog/portal-pass-postcheck.mjs` with its results.

  All reads ran in BEGIN TRANSACTION READ ONLY.
- **The phones may now unsend DMs 336 and 337.**
