
## Follow-up after release 2.2.19v (23 Nov, 00:3xZ)

Live after 2.2.19v the touches went to 0, but whole-session saves continued about every 30 s per active session.
Cause: a third bookkeeping stamp this report missed, `requireAuth`'s 30 s account-block verdict
(`_accountBlockState/_accountBlockUserId/_accountBlockAt` written into the session). Fixed on `server/refine`, not
yet released:

- `backend-logic/middlewares/requireAuth.js`: the "clean" verdict is kept in a process `Map` keyed by SHA-256 of the
  session id, same 30 s window; a found ban clears it; a read error still falls back only to a clean verdict within
  the window (else 503 `account_status_unavailable`). A verdict stamped in the session by the earlier version is
  still honoured within its window (read only, never written), so in-flight sessions and existing fixtures behave
  as before. `shared/legal/release.json`: its source hash re-recorded.
- Tests: `tests/accountBlockVerdict.test.mjs` (new) 4/4: one read per 30 s per session and the session unmodified;
  per session and per account; a ban found after the window is refused (403); read error past the window is 503;
  the old in-session verdict honoured, never written. `npx vitest related middlewares/requireAuth.js --run`: 57 files,
  1154/1154. Legal integrity PASS; Command Panel freeze 9813/9813.
- Expected after its release: at most about 6 Postgres session writes per active session-hour (the 10-minute
  activity stamp), touches 0 while the session is active.
