# Round 3, unit 1: production reads (read-only)

**Date:** 2026-10-20, from rora-Server.
- **Database:** every database read ran in `BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY … ROLLBACK`, with `SHOW transaction_read_only` = `on`.
- **Other reads:** health and deployments used `curl`, the Railway CLI (`deployment list`, explicit ids) and the Vercel CLI (`inspect`).
- Nothing was written, deployed or changed.

## Deployed state at round-3 start

| What | Read | Expected |
|---|---|---|
| `https://api.rorasocial.com/health` | `status: ok`, `deployedSha: 52412cee98a93b871658fb7da05a26f795028267` | `52412cee` |
| Railway | `446995f5-4a07-4577-b7b9-82fd507d8d3f` `SUCCESS`, commit `52412cee…`. The earlier deployments `8877da0d`, `19ff295a` and `cf3a490d` are `REMOVED` | `446995f5` |
| Vercel, `rorasocial.com` | `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` | the same |
| Vercel, `app.rorasocial.com` | `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` | the same |
| Branch trees | `server/main-batch5` fast-forwarded to `353dd5bf`. `rora-frontend/src`, `rora-frontend/ios`, `rora-frontend/android`, `rora-admin-portal` and `backend-logic` trees equal R3 `c61133d3`'s exactly | equal |

## Catalog read before D11 (AGENTS.md)

- **`verse_join_requests`:**
  - CHECK `status IN ('pending','approved','declined','cancelled')`, and the message CHECK (1–300 trimmed characters, or NULL);
  - foreign keys to `rora` (`requester_user_id`, cascade; `decided_by_user_id`, set null) and to `verses` (cascade);
  - indexes: the pkey, `verse_join_requests_pending_uniq (verse_id, requester_user_id) WHERE status = 'pending'`, `…_requester_idx`, `…_verse_idx (verse_id, status, created_at DESC)`;
  - RLS on (not forced); grants `authenticated` INSERT/SELECT/UPDATE, and `service_role`/`postgres` all; no triggers;
  - **0 rows.**
  - **No change needed.**
- **`inbox_events_valid_event_type`:** the full 25-value ANY array plus `OR event_type = 'direct_message_received'` (the TRACK_B addition). It is reproduced verbatim in `tests/mainBatch5R3JoinAccepted.pgproof.mjs`. No `verse_join_*` rows exist.
- **No other track:** the newest repository migrations naming either table are older than B5: Track B on 2026-10-05 (inbox conversations) and media safety on 2026-10-06/07. Both are already reflected in the live catalog, and nothing in the Verse lane on this branch names them. The live constraint is extended, not rewritten, so any other track's value survives.

## Verse descriptions and names (B5-3.01.5, B5-3.03.1)

- **Names:** 63 active Verses, **0 without `compiled_payload.name`**. Verse 303: name `MY LIBLARY`, slug `my-liblary`.
- **Canonical Verses:** `builder_config.description` equals the compiled `builderSurface.description` for all of them. The `tagline` differs on 2 (183 `myarchive`, 213 `anotherr-r`). No compiled name differs.
- **Rora's own Verses (`verse_metadata`):**

  | Key | Display name | Status |
  |---|---|---|
  | `aesthetics` | "Aesthetic Verse" | `beta` |
  | `tech` | "Tech Verse" | `coming_soon` |
  | `anime` | "Anime Verse" | `coming_soon` |
  | `car` | "Car Verse" | `coming_soon` |

  Each has a short built-in description. Their `verses.builder_config` has no description.
- **The owned list's database RPC (`get_my_verses`)** reads `builder_config->>'description'` and `->>'tagline'`.

## Message settings (B5-3.06.2), an aggregate only

Of 43 accounts, all with a `rora_main_settings` row, `privacy.directMessagePolicy` is:

| Value | Accounts |
|---|---|
| `friends` | 36 |
| `everyone` | 5 |
| `none` | 0 |
| not set | 2 (treated as friends only, by privacy repair A01–A10) |
