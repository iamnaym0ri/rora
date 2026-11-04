# Release 2.2.5 — safe route patterns in completion logs

PLATFORM-SWEEP r3, server-fix-continue `server-mw1noyz2-smwqh`.
Base/input `ccf5f1f27b76228b1140c7aa1fd3c72cc52f6ab8`, server-work #1950
(`ea1491d6-14d5-4cab-b8af-557e24e7730a`). Source is the commit containing this report.

PS-MON-API-061 is proposed **fixed-unverified**. The historical production
aggregate remains evidence of the original failure; the new fix has source and
isolated local HTTP proof only. Independent review and release-bound live log
verification remain pending.

## Cause and result

The existing request serializer is safe but runs while pino-http creates its
request logger, before Express knows the route. That serialized child binding
cannot later acquire req.route. Historical evidence counted 1,835 route-less
completion lines. The exact-base HTTP fixture reproduces the missing field.

`shared/httpRequestLogging.js` now owns the existing pino options. Success and
error completion callbacks add a top-level `route` from the declared Express
`req.route.path`, passed through the existing request serializer. They preserve
pino's response, status, elapsed time and error fields, and the existing method,
internal request id and requestId bindings. Disconnects still yield one completion.
The server mounts this tested configuration at exactly the previous point.
The UUID client request-ID validation/echo, origin-lock ordering, child logger,
health/root auto-log suppression and shared privacy filters are unchanged.

The route is intentionally **router-relative**, for example `/messages/:id`.
It is not reconstructed from baseUrl, path, originalUrl or url: dynamic mounts
can contain user coordinates, invite tokens or a secret portal prefix. Equal
leaf patterns in different routers are not globally unique. An unmatched,
array, regexp or query/fragment-looking pattern is `null`; the existing serializer
also withholds optional patterns containing `?`. A last matched route can remain
on an Express request that later falls through or fails; this is a diagnostic
pattern, never evidence of successful handling. No routing or authorization
behavior is changed. There is no fallback to raw request data.

## Verification

- **C:** Context/directives/AGENTS read; clean exact base fetched, push dry-run
  passed, 14/14 supplied artifact hashes matched. One inbox read through #1951
  considered Android #1948/#1949 together and confirmed #1950 delivered.
  Android source `056354e822a4ec60c8a8ef541b72a5b729975a40` fetched. Its eight
  cumulative binding mismatches are not final; no intermediate fold applied.
- **I:** Before product edits, exact-base logging options:16fail/2pass in the
  first18 cases. Completed regression: **21fail/2pass across23 cases**. The
  baseline evaluates only the logging-options expression from git show of the
  exact fetched server.js; it does not start the production server or load .env.
- **I:** **51/51 Vitest tests in five files,23 new**. Actual Express, pino-http and
  shared logger with a captured sink and local HTTP only. Cases cover GET/POST/
  DELETE/HEAD, 200/201/204/403/409/500/503 outcomes, early401/429 and unmatched404,
  a client disconnect, nested parameter mounts, a short secret portal mount,
  unsupported patterns, privacy sentinels, method/status/requestId and health
  suppression. Existing invite-route privacy, error-tracker minimization and
  origin-lock ordering controls pass. Synthetic test credentials only.
- **C:** Production diff consists of the server's logger-options import/mount
  and a 25-line factory. No response, request, client or contract shape changes.
  Walkthrough.14 and all80 examples are byte-identical to the base.
- **C:** Only the server.js legal binding refreshed; all357 valid. Three Vercel
  guards and activationAllowed remain false. Legal readiness retains the same
  four issues. Scoped secret scan and final syntax/diff checks are recorded in
  evidence. No build needed or attempted, so no check_go action was requested.

Tests use the sanitized runner at
`evidence/release-2-2-5-media/run-tests.mjs` with requestCompletionLogs,
logPrivacy, errorLogging034, verseB6S2InviteLogPrivacy and originLock suites.
The runner blocks env-file reads and supplies inert synthetic configuration.

## Release entry and limits

Include server.js and shared/httpRequestLogging.js in the reviewed combined
2.2.5 release. No migration, variable, dependency or new operator command.
After the owner-granted release, a passive approved request with a UUID
X-Request-ID should correlate to one completion with its safe relative pattern,
method and status. Unmatched/early middleware refusals should show route:null.
Production verification must report aggregate presence/counts only; never copy
personal request values or secret route prefixes. Do not manufacture an outage
or replay a protected operation to demonstrate an error log.

The earlier suggestion to concatenate baseUrl is replaced by the deliberate
relative-pattern limit. Full mount-pattern attribution would need trusted mount
metadata and is not claimed here. Historical logs are not retroactively repaired.

Next: the call UI's server needs, then E2EE groundwork OFF. Completed metrics,
board/privacy, portal, W09 and other package chunks carry. C-PRIV live signed-in/
moderation proofs and the combined release/final phone parity remain open.

MAIN UI TOUCHED:none. SWEEP-SOCIAL ledger delta:0, no reversal. Skills used:none
applicable. No subagents, production reads/writes, env changes, deploys, phones,
installs, user email or backend .env access. Protected evidence preserved.

Report: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-request-logs.md
Evidence: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-request-logs/
Context: /home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md
