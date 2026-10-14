# Priority investigation — Rora connectivity and admin login

Recipients: server, iMac and Android. This is the same owner brief for all three roles. Feature work is paused. Consume published evidence directly on `server/feed-batch2`, `ios/feed-batch1-review`, and `android/feed-repair-batch2`; do not wait for routine owner relays. Server leads availability/authentication diagnosis. The external platform sessions own their plugged-in phones; repository publication does not claim they have already consumed this brief.

Rora reports “no internet connection” despite working Wi-Fi and an apparently running production server. The admin portal also rejects the owner’s usual credentials. Investigate these as availability/authentication problems; there is currently no evidence establishing a security breach.

**Goal:** identify the actual failing layer, restore access where existing authority permits, and preserve both phones’ sessions, drafts and pending work. Pause unrelated feature work.

## Server — lead the investigation

- Reproduce the public Rora and admin failures. Capture the actual request, status, response and timestamp behind each UI error. Distinguish an incorrect “offline” label from DNS, TLS, network, API, authentication or dependency failures.
- Check public frontend/API/admin routing and current deployed identities. A running process or passing health endpoint does not establish that authenticated requests work.
- Trace affected requests through API logs and their dependencies: database/private Tailscale route, Redis/session store and relevant authentication services. Compare with the last verified working configuration and deployment; identify any subsequent changes.
- For admin login, distinguish invalid credentials from account lockout, rate limiting, role rejection, missing account, incorrect database/environment, password-verification failure, cookie/CSRF/CORS issues or a failed dependency being presented as “wrong credentials.” Inspect available account and configuration history without exposing password hashes, secrets or tokens.
- Do not assume the earlier broken avatar hostname explains this outage. Check whether it shares a cause or is a separate issue.

## Android and iMac — investigate the plugged-in phones

- Inspect each phone independently, starting with its actual installed source, account/session and durable drafts/pending operations. R10 is the last reported installation; verify rather than assume.
- Capture the failing app request and underlying network/native error. Check API origin, DNS/TLS reachability, device clock, VPN/private-DNS/proxy settings, authentication responses and cookie/session handling.
- Compare the app with the same relevant public endpoint in that phone’s browser where useful. Determine whether the failure is app-only, device/network-specific or shared with the website.
- Trace why the app chooses “no internet connection.” Record whether it masks a server error, expired session, denied request or unavailable dependency.
- Send server the minimum useful evidence: timestamps, sanitized request paths, statuses, error codes and correlation IDs. Keep credentials, cookies, draft text and tokens out of published reports.

## Working rules

- Work concurrently and consume each other’s published evidence directly. Avoid repeated diagnosis and owner-mediated status loops.
- Use bounded checks and existing data. No synthetic sends, comments, calls or destructive operations.
- Do not log out, uninstall, clear storage, reset passwords, rotate secrets, disable authentication or weaken access controls to make a check pass. Avoid repeated login attempts that could lock the account.
- If credential entry is essential, ask the owner to enter it through the normal secure interface; never request credentials in a report.
- Correct scoped local/client defects and prepare any necessary server repair. Existing R10/S3 deployment approval does **not** authorize an unrelated production change. If a production restart, configuration change, deployment or credential reset is required, present one concrete action with evidence, expected impact and rollback for approval.
- Preserve the deployed website/Aesthetic, unrelated services and automatic-deployment guards. Do not replace either phone during active owner use.

**Return one concise coordinated result:** what fails on website/admin/Android/iPhone, whether the causes are shared, the supporting evidence, what was repaired, and any exact remaining action. Verify recovery through the affected user-facing path—not health checks alone. Report a concrete blocker immediately; otherwise continue the investigation without another readiness round.
