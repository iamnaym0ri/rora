import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.env") });

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false }});

async function probe(name, args) {
  for (let i = 0; i < 3; i++) {
    const { data, error } = await supabase.rpc(name, args);
    if (error) {
      if (String(error.message).startsWith("TypeError")) {
        await new Promise(r => setTimeout(r, 800));
        continue;
      }
      return { ok: false, error: error.message, hint: error.hint || null, code: error.code || null };
    }
    return { ok: true, rows: (data || []).length };
  }
  return { ok: false, error: "fetch failed after retries" };
}

console.log("== v2 RPC final probe ==");
console.log("filter='aesthetics':", JSON.stringify(await probe("all_verse_posts_with_users_and_likes_v2", { p_user_id: 39, p_verse_subaccount_id: 8, p_verse_id_filter: "aesthetics" })));
console.log("filter='1':         ", JSON.stringify(await probe("all_verse_posts_with_users_and_likes_v2", { p_user_id: 39, p_verse_subaccount_id: 8, p_verse_id_filter: "1" })));
console.log("filter=null:        ", JSON.stringify(await probe("all_verse_posts_with_users_and_likes_v2", { p_user_id: 39, p_verse_subaccount_id: 8, p_verse_id_filter: null })));

console.log("\n== legacy RPC sanity ==");
console.log("legacy:", JSON.stringify(await probe("all_verse_posts_with_users_and_likes", { p_user_id: 39, p_verse_subaccount_id: 8 })));

console.log("\n== verse_memberships sample for user=214 verse_id=1 ==");
const { data: m, error: mErr } = await supabase
  .from("verse_memberships")
  .select("id, user_id, verse_id, subaccount_id, status, role, joined_at")
  .eq("user_id", 214)
  .eq("verse_id", 1);
console.log(JSON.stringify(m || mErr?.message));

console.log("\n== membership counts ==");
const { count: memTotal } = await supabase.from("verse_memberships").select("*", { count: "exact", head: true });
console.log("verse_memberships total:", memTotal);
const { count: memActiveAesth } = await supabase
  .from("verse_memberships")
  .select("*", { count: "exact", head: true })
  .eq("verse_id", 1)
  .eq("status", "active");
console.log("verse_memberships active for verse_id=1:", memActiveAesth);
const { count: memWithSub } = await supabase
  .from("verse_memberships")
  .select("*", { count: "exact", head: true })
  .eq("verse_id", 1)
  .eq("status", "active")
  .not("subaccount_id", "is", null);
console.log("  …of which subaccount_id IS NOT NULL:", memWithSub);
const { count: memNoSub } = await supabase
  .from("verse_memberships")
  .select("*", { count: "exact", head: true })
  .eq("verse_id", 1)
  .eq("status", "active")
  .is("subaccount_id", null);
console.log("  …of which subaccount_id IS NULL:", memNoSub);

console.log("\nDone.");
