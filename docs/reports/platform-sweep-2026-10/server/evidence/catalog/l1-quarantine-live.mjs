// CHILD-SAFETY-L1 chunk 2 (read-only): is the ban-hides-content layer live, so a
// removed user_profile with no readable end hides the account's existing content
// and media? Function presence and whether each reader calls the ban predicate.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  predicates: await q("ban predicates present", `SELECT p.proname, p.prosecdef FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('account_is_banned_v1','account_content_hidden_v1') ORDER BY 1`),
  readers: await q("readers that call account_content_hidden_v1", `SELECT p.proname,
      (length(pg_get_functiondef(p.oid)) - length(replace(pg_get_functiondef(p.oid), 'account_content_hidden_v1(', ''))) / length('account_content_hidden_v1(') calls
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('lifecycle_hidden_existing_subjects','media_account_unavailable_v1','media_verse_is_available_v1','lifecycle_hidden_subjects') ORDER BY 1`),
  heartbeat: await q("platform heartbeat tables", `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname ILIKE '%heartbeat%' ORDER BY 1`),
}));
fs.writeFileSync(new URL("./l1-quarantine-live-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
