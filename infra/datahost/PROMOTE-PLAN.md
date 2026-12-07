# Promote plan: write-freeze and cut-over (installer v2)

**When:** a quiet hour. It must avoid the 04:15Z recovery job (up to 04:22Z) and the ~10:22Z retention run.
In the 14 days to 6 Dec, the quietest hours were 06Z-07Z and 14Z-16Z.

**Before:**
- The candidate passed `install` with its receipt.
- The owner's key is still on the new host.
- The owner has flipped the candidate's tag in the admin console: Machines, `rora-data-candidate`, the `...`
  menu, **Edit ACL tags...**, remove `tag:rora-data-candidate`, add `tag:rora-data-host`, **Save**. (Or a
  host-tagged key is at `/root/rora-secrets/tailnet-authkey-host`.) The name stays `rora-data-candidate`, so the
  bridges, which dial `rora-data-vps`, still reach the old host only.
- The API `/health` reports Supabase and the session store healthy.

| # | Step | Where | Outage | Typical |
|---|------|-------|--------|---------|
| 0 | kit on both hosts, status; new host carries `tag:rora-data-host` (waits up to 10 min); the bridges answer the new host over the tailnet (latency recorded); API health | both | no | 1 min |
| 1 | **freeze**: tailnet packets to :8000/:6543 dropped in `raw PREROUTING` (comment `rora-freeze`), envoy and supavisor restarted to cut open connections; uptime timer paused. Proved from rora-dev: both ports reachable before, unreachable after, or abort | old | **starts** | ~1 min |
| 2 | fresh point: `rora-recovery.service` (sealed, copied off-site, verified) | old | yes | 1 min 47 s (6 Dec 04:16Z run) |
| 3 | wipe, fetch exactly that point, decrypt, census, configure, images, restore-db | new | yes | ~1.5 min (install 6 Dec: fetch 18 s, decrypt 10 s, census 7 s, db 42 s) |
| 4 | verifiers old to new; stack up; storage re-upload; verify | new | yes | ~2 min (storage 42 s, verify 40 s) |
| 5 | catalog fingerprint equal; **exact counts of every table equal** (old is frozen) | both | yes | ~1 min |
| 6 | old: timers off, stack stopped (not removed), freeze lifted, renamed `rora-data-old` | old | yes | ~1 min |
| 7 | new: production role (its tag is already there from step 0) and the name `rora-data-vps` | new | yes | ~1 min |
| 8 | API `/health`: Supabase and session store healthy through the bridges | API | **ends** | ~1 min |
| 9 | new: timers on; decrypted point and the owner's secrets shredded | new | no | 1 min |
| 9a | new: its own recovery job makes one point (sealed, copied off-site, verified by download); **the run reports done only if it succeeds** (#2989). A failure stops the run without a rollback: fix the point on the new host, then `rora-datahost first-point <new>` | new | no | ~4 min (7 Dec: 85 s point, copy and download check) |
| 10 | smoke: login, feed, image post, DM, Verse entry, realtime, the observer, uptime (account 28 only) | API | no | ~10 min |

Smoke notes (6 Dec): post the image as 28 into its channel-hub Verse with `visibility: "private"`; 28's
invite-only test Verse is a Reader, which refuses a generic image post (`READER_METADATA_REQUIRED`). Deleting a
post removes its bytes at once; the purge record closes within about 3 minutes, once the CDN revocation is
confirmed. `messages/send` answers 201 without a top-level message id, so delete the test DM by its row
(thread 214, sender 28, since the send). Message delete is a hard delete.

**Outage length** (steps 1 to 8): about 9 minutes expected; reserve 30. Measured on 6 Dec: restore and verify
3 min 27 s with cached images, plus the old host's point at 1 min 47 s. **Promote on 6 Dec (#2980): 7 min 25 s**,
from the freeze at 19:02:52Z to a healthy API on the new host at 19:10:17Z.

**During the outage:** the API answers, but every database call fails. Apps show their error toasts. No write
is accepted, so nothing is lost.

**Abort before step 6:** the freeze is lifted and the old host serves again. The new host stays a candidate.

**Abort at or after step 6:** run `rollback`. The old host takes the name back and starts again.

**Railway:** nothing changes. The bridges' `TARGET_ADDR` is `rora-data-vps.tail3e8e6b.ts.net:{8000,6543}`
(read 6 Dec), and that name moves to the new host.
