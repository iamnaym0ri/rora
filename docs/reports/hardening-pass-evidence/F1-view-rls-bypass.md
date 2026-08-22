# F1 — `verse_builder_feature_sources` launders two working RLS policies

Measured 2026-08-21, from outside the database, holding only VITE_SUPABASE_ANON_KEY.

| Target | anon GET /rest/v1/… | Meaning |
|---|---|---|
| `rora_posts` | `200 []` | RLS policy refuses anon — working as designed |
| `verse_seed_assets` | `200 []` | RLS policy refuses anon — working as designed |
| `verse_feed_post_features` | `200` + rows | EXPOSED (in the 35) |
| **`verse_builder_feature_sources`** | **`206`, content-range `0-999/5696`** | **The view returns 5,696 rows including `rora_posts.text_content` and media URLs** |

Catalog: `relkind='v'`, owner `postgres` (`rolbypassrls = true`), `reloptions = NULL`
→ `security_invoker` is NOT set, so the view executes with the OWNER's rights and
base-table RLS is never consulted. `anon` and `authenticated` hold
`SELECT,INSERT,UPDATE,DELETE,REFERENCES,TRIGGER,TRUNCATE` on it.

Sample leaked payload (member-authored, joined from `rora_posts`):
`caption_raw`: "Miss Makima is the best character in chainsaw man…", plus
`image_url` pointing at the public storage bucket, plus authored timestamps.

**Why it matters to this pass specifically:** closing `verse_feed_post_features`
under §3.4 would NOT close this path. The repair would read as complete and the
data would still be served. The view is the only view in `public`.

Only repo consumer: `backend-logic/verseArch/seedAssetModel.js:206`
(`.from("verse_builder_feature_sources")`) through `shared/db.js` → `service_role`.
Zero browser consumers.
