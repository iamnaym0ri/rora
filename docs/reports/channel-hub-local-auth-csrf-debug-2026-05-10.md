# Channel Hub Local Auth / CSRF Debug Implementation Report

Date: 2026-05-10

Implemented the local auth/CSRF debug pass requested in `docs/parkingLot.md`.
The detailed recipe-scoped report is:

`docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_local_auth_csrf_debug_report.md`

Summary:

- Fixed the frontend local backend URL mismatch for Tailscale-direct mode.
- Kept default cookies production-compatible while allowing explicit local HTTP
  CSRF/session cookies to persist with `ALLOW_INSECURE_LOCAL_COOKIES=1`.
- Made Vite proxy `/rora`, `/verses`, `/api`, and `/uploads` to the local
  backend so browser requests stay on reachable port `5173`.
- Verified CORS preflight, CSRF cookie minting, and dummy login reaching
  credential lookup instead of failing CSRF.
- Real login remains a manual browser verification step because no real password
  was used.
