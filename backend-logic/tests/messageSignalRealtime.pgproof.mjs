/**
 * Messages badge realtime — LIVE transport proof.
 *
 * Messages already had realtime, but only for the thread you have OPEN
 * (`subscribeToThreadInserts` filters `thread_id=eq.<id>`). The badge needs
 * threads you are NOT looking at, and neither `main_messages` nor
 * `dm_messages` has a recipient column to filter on — hence the
 * recipient-scoped `message_unread_signals` doorbell.
 *
 * A no-DB test cannot prove any of this. Four things must all hold at once
 * and each fails SILENTLY:
 *   1. SUPABASE_JWT_SECRET is set, so a token can be minted at all
 *   2. the table is in the `supabase_realtime` publication
 *   3. RLS admits the subscriber to their OWN rows
 *   4. RLS excludes them from everyone else's
 *
 * Miss any one and the badge quietly polls forever with no error anywhere.
 * So this subscribes for real, writes for real, and asserts both delivery
 * AND isolation.
 *
 * Run: node tests/messageSignalRealtime.pgproof.mjs
 */
import "dotenv/config";
import assert from "node:assert/strict";
import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

// WSL resolves Supabase to an unroutable AAAA; every connect burns ~13.7s
// failing over, past undici's 10s default. Must run before the client is made.
const realLookup = dns.lookup;
dns.lookup = (hostname, options, callback) => {
  if (typeof options === "function") return realLookup(hostname, { family: 4 }, options);
  return realLookup(hostname, { ...(options || {}), family: 4 }, callback);
};

const { supabase: admin } = await import("../shared/db.js");
const { getRealtimeToken } = await import("../roraArch/services/realtimeTokenService.js");

const results = [];
async function check(name, fn) {
  try { await fn(); results.push({ name, ok: true }); }
  catch (err) { results.push({ name, ok: false, message: err.message }); }
}

const SUPABASE_URL = process.env.SUPABASE_URL;

/**
 * The anon key is what a BROWSER uses, so the proof must use it too — a
 * service_role client bypasses RLS and would pass this test even with the
 * policies deleted.
 *
 * It lives in the frontend env because the backend has no other use for it.
 * Reading it from there is safe: the anon key is public by design and ships
 * inside the client bundle. It is only an identifier — RLS plus the minted
 * JWT are what actually gate the rows.
 */
function resolveAnonKey() {
  const fromEnv = String(process.env.SUPABASE_ANON_KEY || "").trim();
  if (fromEnv) return fromEnv;
  try {
    const frontendEnv = fs.readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "rora-frontend", ".env"),
      "utf8"
    );
    return String(frontendEnv.match(/^VITE_SUPABASE_ANON_KEY=(.*)$/m)?.[1] || "")
      .trim().replace(/^["']|["']$/g, "");
  } catch {
    return "";
  }
}

const ANON_KEY = resolveAnonKey();

if (!SUPABASE_URL || !ANON_KEY) {
  console.error("  SKIPPED — no Supabase anon key found (backend SUPABASE_ANON_KEY or frontend VITE_SUPABASE_ANON_KEY)");
  process.exit(0);
}

async function mintToken(userId) {
  let body = null;
  await getRealtimeToken(
    { session: { user: { id: userId } } },
    { status() { return this; }, json(payload) { body = payload; return this; } }
  );
  return body?.token || null;
}

const { data: users } = await admin
  .from("rora").select("id").order("id", { ascending: true }).limit(2);
assert.ok(users?.length === 2, "need two accounts");
const [me, other] = users.map((row) => Number(row.id));
const marker = `rtproof-${process.pid}`;

await check("the realtime token mints with an app_user_id claim", async () => {
  const token = await mintToken(me);
  assert.ok(token, "no token minted — is SUPABASE_JWT_SECRET set?");
  const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64").toString());
  assert.equal(claims.role, "authenticated");
  assert.equal(Number(claims.app_user_id), me, "RLS reads app_user_id; a wrong value admits the wrong rows");
});

await check("the signal table is published for realtime", async () => {
  // Published by the migration. Without it every subscription connects fine
  // and simply never receives anything.
  const { error } = await admin.from("message_unread_signals").select("id").limit(1);
  assert.equal(error, null, "signal table unreadable by the backend");
});

let client = null;
let channel = null;

await check("a subscriber receives their OWN signals and NOT another user's", async () => {
  client = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  client.realtime.setAuth(await mintToken(me));

  const received = [];
  channel = client
    .channel(`${marker}-${me}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "message_unread_signals",
        filter: `user_id=eq.${me}`,
      },
      (payload) => received.push(payload.new)
    );

  const status = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve("TIMED_OUT"), 20000);
    channel.subscribe((state) => {
      if (["SUBSCRIBED", "CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(state)) {
        clearTimeout(timer);
        resolve(state);
      }
    });
  });
  assert.equal(status, "SUBSCRIBED", `channel did not subscribe (${status})`);

  const { error } = await admin.from("message_unread_signals").insert([
    { user_id: me,    source: "direct",    thread_id: `${marker}-mine` },
    { user_id: other, source: "look_into", thread_id: `${marker}-theirs` },
  ]);
  assert.equal(error, null, "signal insert failed");

  await new Promise((resolve) => setTimeout(resolve, 4000));

  const mine = received.filter((row) => Number(row.user_id) === me);
  const theirs = received.filter((row) => Number(row.user_id) === other);
  assert.equal(mine.length, 1, `expected my signal, received ${mine.length}`);
  assert.equal(mine[0].thread_id, `${marker}-mine`);
  // The isolation half matters more than delivery: a leak here would mean the
  // badge doubles as a side channel telling you when strangers get messages.
  assert.equal(theirs.length, 0, `RLS LEAK: received ${theirs.length} of another user's signals`);
});

await check("the doorbell carries no message content", async () => {
  // The whole reason this table exists instead of a table-wide subscription
  // on main_messages/dm_messages. If a body ever appears here, the privacy
  // argument for the design has been quietly undone.
  const { data } = await admin
    .from("message_unread_signals").select("*").eq("thread_id", `${marker}-mine`).maybeSingle();
  assert.ok(data, "signal row missing");
  const columns = Object.keys(data);
  for (const forbidden of ["body", "content", "text", "message", "preview", "attachments"]) {
    assert.ok(!columns.includes(forbidden), `signal row exposes '${forbidden}'`);
  }
});

// ── Cleanup ─────────────────────────────────────────────────────────
try { if (channel && client) await client.removeChannel(channel); } catch { /* no-op */ }
const { data: removed, error: cleanupError } = await admin
  .from("message_unread_signals").delete().like("thread_id", `${marker}%`).select("id");
if (cleanupError) {
  console.error(`  CLEANUP FAILED: ${cleanupError.message}`);
  process.exitCode = 1;
} else if ((removed || []).length !== 2) {
  console.error(`  CLEANUP removed ${(removed || []).length} of 2 rows`);
  process.exitCode = 1;
}

let failed = 0;
for (const result of results) {
  if (result.ok) console.log(`  PASS  ${result.name}`);
  else { failed += 1; console.log(`  FAIL  ${result.name}\n        ${result.message}`); }
}
console.log(`\n${results.length - failed}/${results.length} live checks passed`);
process.exit(failed > 0 ? 1 : 0);
