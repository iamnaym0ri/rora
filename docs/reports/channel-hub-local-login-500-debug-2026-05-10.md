# Channel Hub Local Login 500 Debug Implementation Report

Date: 2026-05-10

Executed the current `docs/parkingLot.md` pass for the local
`/rora/main/login` 500 after the CSRF/proxy fix.

Detailed report:

`docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_local_login_500_debug_report.md`

Summary:

- Captured the backend 500 stack from visible `npm run dev` logs.
- Root cause is local upstream Supabase HTTPS connectivity:
  `TypeError: fetch failed` / `UND_ERR_CONNECT_TIMEOUT` to
  `tsghhaohnxlbdsrawsbc.supabase.co:443`.
- Confirmed the same local blocker with bounded `curl -I` probes to the
  Supabase host, which timed out during resolution/connect.
- Verified CSRF and same-origin Vite proxying still work.
- Verified wrong-password login reaches auth when Supabase connectivity is
  available.
- Set ignored local `backend-logic/.env` `REDIS_URL=` to stop attempts to reach
  the Railway-internal Redis hostname during local dev.
- Added a narrow login hardening guard for missing `user_profiles` rows; it does
  not bypass password verification or CSRF.

Real browser login is not marked fixed because the local backend still needs
reliable DNS/HTTPS egress to the Supabase project.
