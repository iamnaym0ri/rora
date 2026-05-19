// Probe: is all_verse_posts_with_users_and_likes_v2 actually deployed?
// What does the path do when verseId=1 is passed?

import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

function log(label, val) {
  const v = typeof val === "object" ? JSON.stringify(val) : String(val);
  console.log(`  ${label.padEnd(42)} ${v}`);
}

async function main() {
  console.log("\n=== A. Probe v2 RPC existence (multiple call shapes) ===\n");

  // Shape 1: with verse_id_filter = "aesthetics"
  let res = await supabase.rpc("all_verse_posts_with_users_and_likes_v2", {
    p_user_id: 39,
    p_verse_subaccount_id: 8,
    p_verse_id_filter: "aesthetics",
  });
  log("v2 RPC, filter='aesthetics'", res.error ? `ERR: ${res.error.message}` : `${(res.data || []).length} rows`);

  // Shape 2: with verse_id_filter = "1"
  res = await supabase.rpc("all_verse_posts_with_users_and_likes_v2", {
    p_user_id: 39,
    p_verse_subaccount_id: 8,
    p_verse_id_filter: "1",
  });
  log("v2 RPC, filter='1'", res.error ? `ERR: ${res.error.message}` : `${(res.data || []).length} rows`);

  // Shape 3: with verse_id_filter = null
  res = await supabase.rpc("all_verse_posts_with_users_and_likes_v2", {
    p_user_id: 39,
    p_verse_subaccount_id: 8,
    p_verse_id_filter: null,
  });
  log("v2 RPC, filter=null", res.error ? `ERR: ${res.error.message}` : `${(res.data || []).length} rows`);

  console.log("\n=== B. verse_memberships state for aesthetic subaccount users ===\n");

  const { data: aSubs } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, verse_id, deactivated_at")
    .eq("versetype", "aesthetics")
    .is("deactivated_at", null)
    .limit(8);

  for (const s of aSubs || []) {
    const { data: m, error: mErr } = await supabase
      .from("verse_memberships")
      .select("id, user_id, verse_id, subaccount_id, status")
      .eq("user_id", s.user_id)
      .eq("verse_id", s.verse_id);
    if (mErr) {
      console.log(`     user=${s.user_id} subacc=${s.id} verse_id=${s.verse_id}: memberships ERR=${mErr.message}`);
    } else {
      console.log(`     user=${s.user_id} subacc=${s.id} verse_id=${s.verse_id}: memberships=${(m || []).length} sample=${JSON.stringify((m || [])[0] || null)}`);
    }
  }

  console.log("\n=== C. Verify Mode-2 path works via fetchSubAccountUser logic ===\n");

  // Simulate what fetchSubAccountUser(userId, "aesthetics", 1) does
  if (aSubs && aSubs.length) {
    const s = aSubs[0];
    const { data: mem, error: memErr } = await supabase
      .from("verse_memberships")
      .select("*")
      .eq("user_id", s.user_id)
      .eq("verse_id", 1)
      .eq("status", "active")
      .maybeSingle();
    log(`Mode-2 membership for user=${s.user_id} verse=1`, memErr ? `ERR=${memErr.message}` : JSON.stringify(mem));

    if (mem && mem.subaccount_id) {
      const { data: sa } = await supabase
        .from("verse_sub_accounts")
        .select("id, versetype, verse_id")
        .eq("id", mem.subaccount_id)
        .maybeSingle();
      log("Mode-2 subaccount resolved", JSON.stringify(sa));
    } else if (mem) {
      log("Mode-2 membership.subaccount_id IS NULL", "Phase 10B fence would refuse");
    } else {
      log("Mode-2 result", "no active membership row → 404");
    }
  }

  console.log("\n=== D. The verses table — what is verse_id=1 ===\n");
  const { data: v1, error: vErr } = await supabase
    .from("verses")
    .select("*")
    .eq("verse_id", 1)
    .maybeSingle();
  if (vErr) log("verses verse_id=1 err", vErr.message);
  else log("verses verse_id=1", JSON.stringify(v1));

  // Also probe by id column
  const { data: v1b } = await supabase
    .from("verses")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  log("verses id=1", JSON.stringify(v1b));

  console.log("\n=== E. Migration tracking — is there a migrations table? ===\n");
  for (const t of ["schema_migrations", "supabase_migrations", "_migrations", "migrations"]) {
    const { count, error } = await supabase
      .from(t)
      .select("*", { count: "exact", head: true });
    if (!error) log(`${t} (rows)`, count);
  }

  console.log("\nDone.\n");
}

main().catch((e) => {
  console.error("Crashed:", e);
  process.exit(1);
});
