# Connectivity incident — recovery and active repair handoff

Owner update: the data VPS was down because a payment method was missing; the owner has resolved billing. This is owner-confirmed provider cause, consistent with independently observed host/route failure. No evidence establishes a breach. The owner now requests accurate errors, especially admin: a known database failure must say database; invalid credentials must not be guessed from an unavailable dependency. Publish the scoped repair back to the coordinator for subsequent briefs.

## Recovery boundary, 2026-10-14 17:04–17:05 UTC

The data VPS is online on Tailscale again. A read-only Postgres connection and SELECT 1 pass. API health is200 with database/session store/Redis healthy, still deployed S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`. Public GET `/rora/main/me` now returns the expected anonymous401 `not_authenticated` (request ID `937f6c0a-bd35-4d03-9e0c-7bccd339e1e6`), replacing the outage503. No API restart, deployment, environment change or SQL mutation was performed. These facts establish dependency recovery, not successful owner authentication. See `recovery-boundary.json`.

A bounded read-only admin history check finds the two configured privileged accounts active, no matching login/failure/suspension/reset audit events since00:00UTC, and no currently unexpired privileged sessions. No usernames, hashes, TOTP secrets, token values or raw payloads were selected. An absent audit row during an unavailable database does not show that no attempt happened. No password claim or reset is justified. See `admin-history-recovery.json`.

## Independent Android evidence consumed

Publication `8c5a2ca1a3b736fefdc584769a8788a073be0171`, `docs/reports/connectivity-2026-10-14/android/server-handoff.md`: exact installed R10/pr-21 confirmed by APK hash. At16:53:46UTC the actual authenticated GET `/rora/main/me` returned503 `database_unavailable`, request ID `32a8fa52-577a-4518-873a-a53b321e0932`, with valid TLS/CORS and accepted session cookie. Wi-Fi was validated and navigator.onLine=true. Current UI was “Can’t connect to Rora”; the database error code was not mapped to database-specific copy. Session fingerprint and all10 account30 drafts preserved;0 pending actions. Android owns that shared-client presentation correction. No replacement is requested.

iMac's publication `137799109e817c47efc7ff920360e6eb40423c30` relays the brief, but contains no fresh incident device result. Its earlier R10 installation receipt remains separate from current recovery evidence.

## Earlier failing layer and identity checks

At16:52–16:59UTC the public website and admin documents/assets loaded200 over HTTPS; public app auth path returned503 `database_unavailable`. Both private Railway bridges timed out reaching the same data VPS on6543/8000. Independent private REST/Postgres probes and public SSH timed out; Tailscale peer was offline since10:25:35UTC. Redis remained healthy. API deployment `dc6463c5-fd23-422d-9fe5-2532c212f4b4`, all service identities and106 API config bindings matched verified S3. Public website entry bytes matched preserved W `deddcfb937bbd2327cf7d319259a76a187b6f057`; admin bundle matched S3. Provider website metadata access was403, so byte identity is the fresh website evidence. The older avatar hostname DNS failure is a separate observed host and failure mode.

## Next ownership

- Server: finish scoped admin source correction and targeted isolated checks. Known database availability, genuine credential denial, rate limiting, CSRF, transport failure and session-confirmation uncertainty must stay distinct. Preserve valid cookies during unavailable validation, limiter/access checks and required audit. Publish source, compiled portal, legal binding and review/deployment boundary. Production remains S3; prior approval does not cover this new repair.
- Android/iMac: consume this concrete dependency recovery receipt, verify the existing signed-in affected app path at a safe stopping point and publish sanitized independent results. Preserve sessions/drafts/pending; no synthetic social actions, logout, account switch, storage clear or replacement. Do not infer successful owner authentication from the anonymous401 or health200.
- Coordinator: issue the next briefs from the completed server/client repair publications. Actual owner admin login remains untested; any eventual credential entry must be through the normal secure interface, never a report.

The identical original priority brief is `shared-brief.md`. Feature work stays paused. No source repair in this incident is deployed, and no phone replacement is requested. Historical media proofs, website/Aesthetic, unrelated services and automatic-deployment guards remain intact.
