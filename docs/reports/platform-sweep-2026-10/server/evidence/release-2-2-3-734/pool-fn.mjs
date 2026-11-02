// 734 audit: do the post-pool RPCs filter moderation state? (catalog only, booleans). READ ONLY.
import { withReadOnly } from "../catalog/ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  pool: await q("pool", "SELECT p.proname, md5(p.prosrc) md5, position('moderation_subject_state' in p.prosrc)>0 AS reads_moderation, position('visibility_state' in p.prosrc)>0 AS tests_visibility_state FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('all_verse_posts_with_users_and_likes','all_verse_posts_with_users_and_likes_v2','verse_feed_candidates_v1','_vfc_candidates') ORDER BY 1"),
}));
console.log(JSON.stringify(out, null, 1));
