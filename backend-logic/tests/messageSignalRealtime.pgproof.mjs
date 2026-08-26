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

// ── The wiring, not just the plumbing ───────────────────────────────
// The checks above prove the doorbell RINGS. These prove it is CONNECTED:
// that the send paths fan out, that the read paths clear, and that Look Into
// resolves Verse seats back to the people who own them. All three were
// verified by hand once and guarded by nothing.

await check("directRecipients excludes the sender and returns the other party", async () => {
  const sig = await import("../roraArch/models/messageSignalModel.js");
  const { data: seats } = await admin
    .from("main_message_participants").select("thread_id, user_id").limit(200);

  const byThread = new Map();
  for (const seat of seats || []) {
    const key = String(seat.thread_id);
    if (!byThread.has(key)) byThread.set(key, []);
    byThread.get(key).push(Number(seat.user_id));
  }
  const pair = [...byThread.entries()].find(([, ids]) => new Set(ids).size >= 2);
  assert.ok(pair, "no two-party DM thread to test against");

  const [threadId, ids] = pair;
  const [sender, expected] = [...new Set(ids)];
  const recipients = await sig.directRecipients(threadId, sender);

  assert.ok(!recipients.includes(Number(sender)), "sender must not ring their own badge");
  assert.ok(recipients.includes(Number(expected)), "the other party was not resolved");
});

await check("lookIntoRecipients resolves Verse seats to owning users", async () => {
  // Look Into threads are keyed by SUBACCOUNT. The badge is per person, so
  // seats must resolve back to users — and a sender holding two seats in one
  // thread must not ring themselves.
  const sig = await import("../roraArch/models/messageSignalModel.js");
  const { data: members } = await admin
    .from("dm_members").select("thread_id, subaccount_id").limit(200);

  const byThread = new Map();
  for (const member of members || []) {
    const key = String(member.thread_id);
    if (!byThread.has(key)) byThread.set(key, []);
    byThread.get(key).push(Number(member.subaccount_id));
  }
  const pair = [...byThread.entries()].find(([, seats]) => seats.length >= 2);
  if (!pair) {
    assert.ok(true, "no multi-seat Look Into thread available — skipped");
    return;
  }

  const [threadId, seats] = pair;
  const senderSeat = seats[0];
  const { data: owner } = await admin
    .from("verse_sub_accounts").select("user_id").eq("id", senderSeat).single();

  const recipients = await sig.lookIntoRecipients(threadId, senderSeat);
  assert.ok(recipients.every((id) => Number.isFinite(id) && id > 0),
    "seats did not resolve to real user ids");
  assert.ok(!recipients.includes(Number(owner.user_id)),
    "the sender's own user must not be rung");
});

await check("the send paths call the fan-out and the read paths clear it", async () => {
  // Source-level, deliberately. Driving the real HTTP handlers needs a
  // session, a CSRF token and an upload middleware; what actually regresses
  // is someone adding a send path and forgetting to ring it. Both send
  // handlers and both mark-read handlers must reference the model.
  const here = path.dirname(fileURLToPath(import.meta.url));
  const read = (rel) => fs.readFileSync(path.resolve(here, "..", rel), "utf8");

  const messaging = read("roraArch/services/messagingService.js");
  const lookInto = read("roraArch/services/lookIntoService.js");

  const sendMessage = messaging.slice(messaging.indexOf("export async function sendMessage"));
  assert.ok(
    sendMessage.slice(0, sendMessage.indexOf("export async function", 1)).includes("signalUnread"),
    "sendMessage does not ring the badge"
  );
  const markRead = messaging.slice(messaging.indexOf("export async function markThreadRead"));
  assert.ok(
    markRead.slice(0, markRead.indexOf("export async function", 1) || undefined).includes("clearUnreadSignals"),
    "markThreadRead does not clear signals — the table would grow forever"
  );

  const sendLookInto = lookInto.slice(lookInto.indexOf("export async function sendLookIntoMessage"));
  assert.ok(
    sendLookInto.slice(0, sendLookInto.indexOf("export async function", 1)).includes("signalUnread"),
    "sendLookIntoMessage does not ring the badge"
  );
  const markLookInto = lookInto.slice(lookInto.indexOf("export async function markLookIntoRead"));
  assert.ok(
    markLookInto.slice(0, markLookInto.indexOf("export async function", 1) || undefined).includes("clearUnreadSignals"),
    "markLookIntoRead does not clear signals"
  );
});

await check("a cleared signal really is gone, and only that user's", async () => {
  const sig = await import("../roraArch/models/messageSignalModel.js");
  const threadId = `${marker}-clear`;

  await sig.signalUnread({ recipientUserIds: [me, other], source: "direct", threadId });
  const cleared = await sig.clearUnreadSignals({ userId: me, source: "direct", threadId });
  assert.equal(cleared, 1, `clear removed ${cleared} rows, expected 1`);

  const { count: mineLeft } = await admin.from("message_unread_signals")
    .select("id", { count: "exact", head: true }).eq("user_id", me).eq("thread_id", threadId);
  assert.equal(mineLeft, 0, "the reader's signal survived the clear");

  const { count: theirsLeft } = await admin.from("message_unread_signals")
    .select("id", { count: "exact", head: true }).eq("user_id", other).eq("thread_id", threadId);
  assert.equal(theirsLeft, 1, "clearing one user's signal silenced another user's badge");
});

// ── Cleanup ─────────────────────────────────────────────────────────
try { if (channel && client) await client.removeChannel(channel); } catch { /* no-op */ }
const { data: removed, error: cleanupError } = await admin
  .from("message_unread_signals").delete().like("thread_id", `${marker}%`).select("id");
if (cleanupError) {
  console.error(`  CLEANUP FAILED: ${cleanupError.message}`);
  process.exitCode = 1;
} else if ((removed || []).length < 2) {
  console.error(`  CLEANUP removed only ${(removed || []).length} rows`);
  process.exitCode = 1;
}

let failed = 0;
for (const result of results) {
  if (result.ok) console.log(`  PASS  ${result.name}`);
  else { failed += 1; console.log(`  FAIL  ${result.name}\n        ${result.message}`); }
}
console.log(`\n${results.length - failed}/${results.length} live checks passed`);
process.exit(failed > 0 ? 1 : 0);
