# SWEEP-SOCIAL ledger: server

The server role performs no phone or account social actions. The portal pass's own actions are logged here.

| Time (UTC) | Account | Action | Target | Content ID | Reversed (proof) |
|---|---|---|---|---|---|
| 28 Oct | sweep portal account (admin) | portal login, read-only views (reports, held media, cases, appeals, audit), logout | none (no decision, no release, no report change) | — | Nothing to reverse: the session was signed out and the audit trail shows the login and logout (`evidence/catalog/portal-audit-check-results.json`) |
