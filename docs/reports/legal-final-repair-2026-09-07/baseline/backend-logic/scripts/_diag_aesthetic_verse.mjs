// Aesthetic Verse data outage diagnosis (v2 — correct table names)
// Read-only inspection of the live database.

import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in backend-logic/.env");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

function fmt(label, val) {
  const v = typeof val === "object" ? JSON.stringify(val) : String(val);
  console.log(`  ${label.padEnd(42)} ${v}`);
}

async function countWhere(table, filter = {}, nullFilters = []) {
  let q = supabase.from(table).select("*", { count: "exact", head: true });
  for (const [k, v] of Object.entries(filter)) q = q.eq(k, v);
  for (const k of nullFilters) q = q.is(k, null);
  const { count, error } = await q;
  if (error) return { count: null, error: error.message };
  return { count, error: null };
}

async function section(title) {
  console.log("\n" + "=".repeat(72));
  console.log(title);
  console.log("=".repeat(72));
}

async function main() {
  await section("1. rora_posts — Aesthetic Verse post pool");

  fmt("total rows", (await countWhere("rora_posts")).count);
  fmt('verse_id = "aesthetics"', (await countWhere("rora_posts", { verse_id: "aesthetics" })).count);
  fmt('verse_type = "aesthetics"', (await countWhere("rora_posts", { verse_type: "aesthetics" })).count);
  fmt("verse_id IS NULL", (await countWhere("rora_posts", {}, ["verse_id"])).count);
  fmt("verse_type IS NULL (main-feed posts)", (await countWhere("rora_posts", {}, ["verse_type"])).count);

  // Cross-tabulate: aesthetic verse_id + verse_type null/not-null
  fmt('  verse_id="aesthetics" AND verse_type="aesthetics"',
    (await countWhere("rora_posts", { verse_id: "aesthetics", verse_type: "aesthetics" })).count);
  fmt('  verse_id="aesthetics" AND verse_type IS NULL',
    (await countWhere("rora_posts", { verse_id: "aesthetics" }, ["verse_type"])).count);

  // Latest 5 aesthetic posts — for sanity
  const { data: latest, error: lerr } = await supabase
    .from("rora_posts")
    .select("id, user_id, post_subaccount_id, verse_id, verse_type, created_at")
    .eq("verse_id", "aesthetics")
    .order("created_at", { ascending: false })
    .limit(5);
  if (lerr) fmt("latest 5 aesthetic posts err", lerr.message);
  else {
    console.log("  latest 5 aesthetic posts:");
    for (const p of latest || []) console.log(`     id=${p.id} user=${p.user_id} subacc=${p.post_subaccount_id} verse_type=${p.verse_type ?? "<null>"} created=${p.created_at}`);
  }

  await section("2. verse_sub_accounts — Aesthetic subaccounts (real table)");

  fmt("total", (await countWhere("verse_sub_accounts")).count);
  fmt('versetype = "aesthetics"', (await countWhere("verse_sub_accounts", { versetype: "aesthetics" })).count);
  fmt('versetype = "aesthetic" (old)', (await countWhere("verse_sub_accounts", { versetype: "aesthetic" })).count);

  const { data: aSubs, error: asErr } = await supabase
    .from("verse_sub_accounts")
    .select("id, user_id, versetype, verse_id, created_at, deactivated_at")
    .eq("versetype", "aesthetics")
    .limit(10);
  if (asErr) fmt("aesthetic subaccount sample err", asErr.message);
  else {
    console.log(`  ${(aSubs || []).length} aesthetic subaccount rows (first 10):`);
    for (const s of aSubs || []) console.log(`     id=${s.id} user=${s.user_id} verse_id=${s.verse_id ?? "<null>"} deact=${s.deactivated_at ?? "<null>"}`);
  }

  // Distinct versetype breakdown
  const { data: typeSample, error: tsErr } = await supabase
    .from("verse_sub_accounts")
    .select("versetype, verse_id, deactivated_at")
    .limit(2000);
  if (tsErr) fmt("versetype sample err", tsErr.message);
  else {
    const counts = new Map();
    for (const r of typeSample || []) {
      const tag = `${r.versetype ?? "<null>"} | verse_id=${r.verse_id ?? "<null>"} | deact=${r.deactivated_at ? "Y" : "N"}`;
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
    console.log("  versetype / verse_id / deactivated distribution (first 2k):");
    for (const [k, n] of sorted) console.log(`     ${k.padEnd(60)} ${n}`);
  }

  await section("3. Feed RPC — all_verse_posts_with_users_and_likes");

  // Try the legacy predefined path with a real aesthetic subaccount
  if (aSubs && aSubs.length) {
    const s = aSubs[0];
    fmt("test subacc id", s.id);
    fmt("test user_id", s.user_id);
    const { data: rpcData, error: rpcErr } = await supabase.rpc(
      "all_verse_posts_with_users_and_likes",
      { p_user_id: s.user_id, p_verse_subaccount_id: s.id }
    );
    if (rpcErr) {
      fmt("legacy RPC error", rpcErr.message);
    } else {
      fmt("legacy RPC rows returned", (rpcData || []).length);
      if ((rpcData || []).length) {
        const sample = rpcData[0];
        fmt("  sample row keys", Object.keys(sample || {}).slice(0, 14).join(","));
        fmt("  sample row id", sample.id ?? sample.post_id ?? "?");
        fmt("  sample row verse_id", sample.verse_id);
        fmt("  sample row verse_type", sample.verse_type);
      }
    }

    // Try v2 RPC too with verse_id_filter = "aesthetics"
    const { data: rpcV2, error: rpcV2Err } = await supabase.rpc(
      "all_verse_posts_with_users_and_likes_v2",
      { p_user_id: s.user_id, p_verse_subaccount_id: s.id, p_verse_id_filter: "aesthetics" }
    );
    if (rpcV2Err) fmt("v2 RPC w/ 'aesthetics' err", rpcV2Err.message);
    else fmt("v2 RPC w/ 'aesthetics' rows", (rpcV2 || []).length);
  } else {
    fmt("skipped — no aesthetic subaccount", "fix subacc presence first");
  }

  await section("4. rora — users table (PROFILE_USER_SELECT path)");

  fmt("total", (await countWhere("rora")).count);
  const { data: recentUsers, error: ruErr } = await supabase
    .from("rora")
    .select("id, username, created_at")
    .order("created_at", { ascending: false })
    .limit(5);
  if (ruErr) fmt("recent users err", ruErr.message);
  else {
    console.log("  5 most-recent users:");
    for (const u of recentUsers || []) console.log(`     id=${u.id} @${u.username} created=${u.created_at}`);
  }

  await section("5. Profile-post path — rora_posts where verse_type IS NULL (per user)");

  if (recentUsers && recentUsers.length) {
    for (const u of recentUsers) {
      const { count: total, error: tErr } = await supabase
        .from("rora_posts")
        .select("*", { count: "exact", head: true })
        .eq("user_id", u.id);
      const { count: mainOnly, error: mErr } = await supabase
        .from("rora_posts")
        .select("*", { count: "exact", head: true })
        .eq("user_id", u.id)
        .is("verse_type", null);
      const { count: aestheticOnly } = await supabase
        .from("rora_posts")
        .select("*", { count: "exact", head: true })
        .eq("user_id", u.id)
        .eq("verse_type", "aesthetics");
      console.log(`  user ${u.id} @${u.username}: total=${total ?? tErr?.message} mainFeed(verse_type NULL)=${mainOnly ?? mErr?.message} aestheticVerse=${aestheticOnly ?? "?"}`);
    }
  }

  await section("6. rora_verse_feed_user_profiles (taste vec / feed user profile)");

  fmt("total", (await countWhere("rora_verse_feed_user_profiles")).count);

  await section("7. rora_verse_feed_post_features (post embeddings/features)");

  fmt("total", (await countWhere("rora_verse_feed_post_features")).count);
  fmt('  verse_type = "aesthetics"', (await countWhere("rora_verse_feed_post_features", { verse_type: "aesthetics" })).count);

  await section("8. Aesthetic builder seeds (emergent aesthetics)");

  // Probe expected table — verseModel.getActiveEmergentAesthetics likely reads a builder/seed table
  const seedTables = ["rora_verse_aesthetic_seeds", "rora_aesthetic_seeds", "verse_aesthetic_seeds", "aesthetic_seeds", "verse_emergent_aesthetics"];
  for (const t of seedTables) {
    const { count: c, error: e } = await supabase.from(t).select("*", { count: "exact", head: true });
    if (!e) fmt(`${t} total`, c);
  }

  await section("9. SUMMARY — likely root cause check");

  // The critical question: does each known aesthetic subaccount return posts via the RPC?
  if (aSubs && aSubs.length) {
    let withPosts = 0;
    let withoutPosts = 0;
    for (const s of aSubs.slice(0, 5)) {
      const { data, error } = await supabase.rpc(
        "all_verse_posts_with_users_and_likes",
        { p_user_id: s.user_id, p_verse_subaccount_id: s.id }
      );
      if (error) {
        console.log(`     subacc ${s.id}: RPC ERROR — ${error.message}`);
      } else {
        const n = (data || []).length;
        if (n > 0) withPosts++; else withoutPosts++;
        console.log(`     subacc ${s.id} (user ${s.user_id}, verse_id=${s.verse_id ?? "<null>"}, deact=${s.deactivated_at ? "Y" : "N"}): RPC returned ${n} posts`);
      }
    }
    console.log(`  -> ${withPosts} subaccounts return data, ${withoutPosts} return empty`);
  }

  console.log("\nDone.\n");
}

main().catch((e) => {
  console.error("Diagnostic crashed:", e);
  process.exit(1);
});
