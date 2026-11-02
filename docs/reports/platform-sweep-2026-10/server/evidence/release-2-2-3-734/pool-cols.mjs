// 734/071 audit: result columns of the two post-pool RPCs (catalog only). READ ONLY.
import { withReadOnly } from "../catalog/ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  cols: await q("cols", "SELECT p.proname, pg_get_function_result(p.oid) res FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('all_verse_posts_with_users_and_likes','all_verse_posts_with_users_and_likes_v2') ORDER BY 1"),
}));
console.log(JSON.stringify(out, null, 1));
