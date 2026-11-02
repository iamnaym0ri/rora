// 071: live definition facts of verse_post_detail_v1 and the publication-hold trigger (catalog only). READ ONLY.
import { withReadOnly } from "../catalog/ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  detail: await q("detail", "SELECT p.proname, md5(p.prosrc) md5, position('visibility_state = ''visible''' in p.prosrc)>0 AS visible_only, position('p_user_id' in p.prosrc)>0 AS has_user FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('verse_post_detail_v1','rora_post_publication_hold_v1','get_verse_post')"),
  holdVis: await q("holdVis", "SELECT p.proname, (regexp_matches(p.prosrc, '''(soft_hidden|quarantined|visible)''', 'g'))[1] v FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='rora_post_publication_hold_v1'"),
}));
console.log(JSON.stringify(out, null, 1));
