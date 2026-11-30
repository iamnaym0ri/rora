# Why "Media cleanup retry required" repeated (#2893, read-only; follow-up to the #2888 observation)

29 Nov 2026, read 03:01Z–03:06Z (UTC). Read-only. No deploy, environment change, migration, data change or manual
purge. Reads used the data VPS (`default_transaction_read_only=on`) and the Railway logs of API deployment `ceeadf55`.
No id, email or URL that identifies a person; account 30 (the store reviewer demo) is named, and nothing was done as 30.

**19c** (the one extra push, #2890) was sent in the previous turn: production `api.push.apple.com` accepted it at
03:00:26.355Z, apns-id prefix `8a65707b` (receipt `refine-2888-push-2026-11-29.md` §5).

## Verdict: EXPECTED (it cleared by itself at 02:58:18Z). Nothing was stuck.
- The repeats were the normal **two-pass, namespace-wide Cloudflare purge**, which a media-authority change triggers.
- This time the change was the **owner's own 4 push-switch saves** in Settings (02:55:23–02:55:45Z). Uploads and
  cleanup work played no part.
- Every warning carried `pending: 0` (no removal or cleanup item) and state `revoking`; none was `retrying`.
- 4 purges were accepted, and 0 failed.

## 1. Is it still repeating? No.
- **Episode:** 11 warn lines, first **02:55:33.133Z**, last **02:58:02.965Z** (about 2 min 45 s).
- **Since then:** "Media cleanup heartbeat" lines with `completed 0, pending 0, invalidationPending false,
  invalidationState complete`. The first was 02:58:18Z (logged 02:58:23Z), and there were 31 of them up to 03:05:48Z
  (`timeline-0255.txt`).
- **History** on this deployment since 27 Nov 08:50Z (`episodes.txt`):
  - 13 episodes, 288 warn lines, 106 purges accepted;
  - every episode was `revoking` with 0 pending items, and every one cleared;
  - 9 of them were on 28 Nov between 00:07Z and 01:09Z, and 3 on 29 Nov between 00:04Z and 00:49Z (the busiest
    hours);
  - the longest lasted 20 min (29 Nov, 00:04–00:24Z).

## 2. What was pending (`queue-state.txt`)
- **Pending removals:** none.
  - Open `media_removal_steps`: 0. Open `media_object_cleanup`: 0.
  - None were requested since 02:50Z, and neither table has an error in the last 7 days.
  - `media_upload_stages` since 02:00Z: 0 (the owner uploaded nothing).
- **CDN invalidation:** this was the only thing pending. `media_cache_invalidation` (the single `media` row) now shows:
  - generation = processed (12751), not claimed, `last_error_code` none;
  - last raised at **02:55:45.254Z**, the moment of the 4th settings save.
- **Oldest age:** about 2 min 45 s, from the first warning to complete.
- **Attempts:** the counter is cumulative (4800 claims over the system's life), not per item. This episode made 4
  accepted purge calls.
- **Cloudflare purge errors: none.** `last_error_code` is null, and no line was "purge failed" or `retrying`. The token
  was never read.

## 3. Cause
The chain, from the live catalog (`definitions.txt`):
- `rora_main_settings` has the row trigger `media_cache_invalidation` (AFTER INSERT/UPDATE/DELETE), which calls
  `media_authority_change_v2()`.
  - Any change except the ignored counters runs `enqueue_media_invalidation_v1()`, which raises the generation by 1.
  - 32 tables carry this trigger: settings, posts, profiles, blocks, friends, messages, verses and others.
- A settings save that only flips `notifications.push` still changes the row, so the trigger fires.

What happened (`timeline-0255.txt`):

| UTC | Event |
|---|---|
| 02:55:23, :26, :31 | `Settings updated` (changedKeys `notifications.push`), 3 bumps |
| 02:55:32.99 | Purge pass 1 accepted (entire namespace, 1 prefix): state `draining`, next pass at least 60 s later |
| 02:55:45 | 4th save, which raised the generation past the claimed one |
| 02:56:47.93 | Pass 2 accepted, and the claimed generation was processed. The 4th bump was still open |
| 02:57:02.92 | New cycle: pass 1 |
| 02:58:17.97 | Pass 2 accepted, and the state became `complete` (02:58:18.12) |

- **The iPhone's 20 `GET /media/delivery-status` calls** (02:55:24–02:57:02Z) were its own progress receipts for those
  saves. Any write that raises the generation gets an `X-Rora-Media-Delivery` receipt, and the client polls it.
  - They were not 2 uploads; the 2 receipts belong to 2 of the saves.
  - The client stopped polling at 02:57:02Z, when the phone went idle.
- **The older episodes** are the same mechanism under normal activity: every authority change during a drain starts
  another two-pass cycle.

## 4. The operator alert
- **How it works:** `createMediaOperatorAlert` fires when work is still pending after 120 s, at most once per 15 min
  per process. It sends one email through `sendTransactionalEmail` (Resend), subject "Rora media removal needs
  attention", to the configured operator inbox `RORA_MEDIA_ALERT_EMAIL` (the value wasn't read). It never goes to a
  user.
- **This episode:** pending from 02:55:33.13Z. The tick at 02:57:47.96Z was 134.8 s in, so **it fired once, at about
  02:57:48Z**.
- **It was delivered to the provider.** A success isn't logged, but every failure path throws: route not configured,
  log mode, a provider error or a non-2xx answer. The scheduler would then log the error "Media operator notification
  failed; review directly".
  - There are 0 such lines and 0 `media_cleanup_sweep_failed` since 27 Nov 08:50Z.
  - The deployment's only error lines are 13, none of them media.
  - So the provider accepted the email.
- **It is noise:** each earlier episode over 2 min very likely sent one too (8 of the 13 lasted longer than 2 min; the
  15-min throttle applies). Whether a person received them can't be seen from the server.

## 5. Impact on users and App Review: none
- **HTTP, 02:50:01–03:04:01Z** (`http-0250.txt`):
  - 280 requests, **0 5xx**;
  - all 20 `delivery-status` answers were **200** (the client shows a toast only on `unconfirmed`);
  - no `/media/*` byte request reached the origin in the window;
  - the only non-2xx/3xx were 3 × 499 (the client closed a messages request).
- **Serving does not wait for the purge.** The `/media` boundary checks that removal protection is installed:
  `media_cache_runtime_ready_v1()` is true. A purge only empties the CDN cache, so the next view of an image comes
  from the origin.
- **Account 30, the reviewer path** (read-only rows; nobody signed in as 30):
  - 2 posts, both public, with media, and both `visible` / `clean` in moderation;
  - 29 live media objects, all 29 present in storage; 0 withheld; 0 content restrictions;
  - active references: posts 2, profile 2, messages 22, verse sub-account 1.
- **Not done (read-only scope):** a live image fetch through the CDN. It needs a signed media reference minted in
  the container.

## 6. Proposals only (applied nothing; each needs a coordinator or owner decision and an API release)
1. **Quieter alert and log (smallest; code; low risk). Recommended.**
   - Change: treat `invalidationPending` with `invalidationState === 'revoking'` and `pending === 0` as normal drain.
     Log it at info ("Media purge draining"), and alert only on `pending > 0`, `retrying` or a sweep failure.
     Alternatively, keep `revoking` but give it a 15–20 min threshold instead of 2 min.
   - Files: `backend-logic/mediaArch/mediaRuntime.js` and `mediaOperatorAlert.js`, plus their tests.
   - Risk: a purge that never finishes would alert later.
   - Who acts: server (code), then an API release.
2. **Fewer purges (DB; sensitive; not recommended now).** Let `media_authority_change_v2` skip `rora_main_settings`
   updates that change only non-visibility keys (for example `notifications.*`).
   - This touches media removal and authority semantics, which are moderation- and legal-adjacent.
   - Under the repository rules it is a sensitive migration: it needs the owner's word.
3. No env change and no data fix is needed.

## Evidence (`docs/reports/refine-2893-media-cleanup-2026-11-29/`)
- `timeline-0255.txt`: the scheduler results, purges and settings saves (02:55–02:58:35Z);
- `episodes.txt`: all 13 episodes since 27 Nov;
- `queue-state.txt`: the invalidation row, the queues and account 30's media state;
- `definitions.txt`: the live trigger and function definitions;
- `http-0250.txt`: the HTTP statuses since 02:50Z.
