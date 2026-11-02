// 071: result signature of get_verse_post and verse_post_detail_v1 (catalog only). READ ONLY.
import { withReadOnly } from "../catalog/ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  sig: await q("sig", "SELECT p.proname, pg_get_function_result(p.oid) res, pg_get_function_arguments(p.oid) args FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('get_verse_post')"),
  body: await q("body", "SELECT position('moderation_subject_state' in p.prosrc)>0 mod, position('visibility' in p.prosrc)>0 vis, length(p.prosrc) len FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='get_verse_post'"),
}));
console.log(JSON.stringify(out, null, 1));
