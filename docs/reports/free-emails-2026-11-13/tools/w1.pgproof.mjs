// Proof for W1 (w1-wipe-owned-verses.sql) on a disposable PostgreSQL carrying the LIVE production schema
// (schema-only dump; synthetic rows only). Nothing touches production.
//   V1 rehearsal (no flag) rolls back: nothing changes
//   V2 with the flag: the target Verse WITHOUT Config Core history is deleted; the one WITH it is erased in place
//      (ownerless, archived, payload cleared, slug released, history kept); all their members, personas, posts,
//      comments, likes, chat, DMs among their personas, resources, analytics and favourites are gone
//   V3 nothing else changes: a bystander's Verse with the same kinds of rows, 28's Main post, 28's Aesthetic
//      membership and persona, another account's favourites
//   V4 a re-run changes nothing
//   V5 a Verse owned by someone else in the list, a predefined Verse, or a legal hold on 28 refuses the run
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { startDisposablePostgres } from "../../../../backend-logic/tests/helpers/disposablePostgres.mjs";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return [a.slice(2, i), a.slice(i + 1)]; }));
const here = (p) => new URL(p, import.meta.url);
const W1 = readFileSync(here("../sql/w1-wipe-owned-verses.sql"), "utf8");
const PRE = readFileSync(here("./proof-schema.mjs"), "utf8").split("const PREAMBLE = `")[1].split("`;")[0];
const db = await startDisposablePostgres("fe-w1", { dataTmpfsMb: 768 });
const psql = (sql, vars = {}) => execFileSync("sh", ["-c", `docker exec -i ${db.name} psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 ${Object.entries(vars).map(([k, v]) => `-v ${k}='${v}'`).join(" ")} 2>&1`], { input: sql, encoding: "utf8" });
const tryPsql = (sql, vars) => { try { return { ok: true, out: psql(sql, vars) }; } catch (e) { return { ok: false, out: String(e.stdout || e.message) }; } };
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const one = async (sql, p = []) => (await q(sql, p))[0];
// Insert a row filling every NOT NULL column without a default with a type-appropriate value.
const colsCache = new Map();
async function ins(table, values) {
  if (!colsCache.has(table)) colsCache.set(table, await q(`SELECT column_name c, data_type t, udt_name u FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND is_nullable='NO' AND column_default IS NULL AND is_identity='NO' AND is_generated='NEVER'`, [table]));
  const row = { ...values };
  for (const { c, t, u } of colsCache.get(table)) {
    if (c in row) continue;
    row[c] = t === "uuid" ? (await one("SELECT gen_random_uuid() g")).g : /int|numeric|double|real/.test(t) ? 1 : t === "boolean" ? false
      : /timestamp|date/.test(t) ? new Date().toISOString() : t === "jsonb" || t === "json" ? "{}" : t === "ARRAY" ? (u === "_text" ? "{}" : "{}") : `x-${c}`;
  }
  const keys = Object.keys(row);
  const res = await q(`INSERT INTO public.${table} (${keys.map((k) => `"${k}"`).join(",")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`, keys.map((k) => row[k]));
  return res[0];
}
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
const fingerprint = async () => {
  const tables = (await q(`SELECT table_name t FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY 1`)).map((r) => r.t);
  const out = {};
  for (const t of tables) { const r = await one(`SELECT count(*)::int n, coalesce(md5(string_agg(x::text, '|' ORDER BY x::text)), '') h FROM public."${t}" x`); if (r.n) out[t] = r; }
  return out;
};
try {
  psql(PRE);
  execFileSync("sh", ["-c", `docker exec -i ${db.name} psql -U postgres -d postgres -X -q -v ON_ERROR_STOP=0 >/dev/null 2>&1`], { input: readFileSync(opts.dump, "utf8"), maxBuffer: 256 << 20 });
  for (const id of [28, 30, 104]) {
    await db.query(`INSERT INTO rora(id, username, name, password, email_enc, email_bidx, email_verified, age_band, is_minor, birth_date_enc)
      VALUES ($1::int, 'u' || $1::text, 'n', '$2b$10$x', 'v1.email.x' || $1::text, 'b' || $1::text, true, '25_34', false, 'v1.birthday.x')`, [id]);
  }
  // Predefined Aesthetic (1) with 28's legacy persona and membership; targets 501 (28, history) and 502 (30, none);
  // bystander 503 (104).
  const verse = async (id, owner, slug, predefined = false) => ins("verses", { id, verse_id: id, owner_user_id: owner, slug, compiled_payload: { title: slug }, template_key: predefined ? "aesthetics" : "aesthetic_club", is_predefined: predefined, status: "active" });
  await verse(1, null, "aesthetics", true); await verse(501, 28, "target-a"); await verse(502, 30, "target-b"); await verse(503, 104, "bystander");
  const h64 = "a".repeat(64);
  await ins("verse_configs", { verse_id: 501, schema_version: 1, config: {}, config_hash: h64, effective_hash: h64, config_authority: "canonical" });
  await ins("verse_events", { verse_id: 501, event_type: "created", privacy_class: "internal" });
  const aestheticPersona = await ins("verse_sub_accounts", { user_id: 28, versetype: "aesthetics", verse_id: null, profiledata: {}, acc_settings: {} });
  await ins("verse_memberships", { verse_id: 1, user_id: 28, role: "member", status: "active", subaccount_id: aestheticPersona.id });
  const mainPost = await ins("rora_posts", { user_id: 28, verse_id: null, post_type: "post", text_content: "main", media: [], content_family: "text_only" });
  const world = {};
  for (const [vid, owner, member] of [[501, 28, 30], [502, 30, 28], [503, 104, 28]]) {
    const po = await ins("verse_sub_accounts", { user_id: owner, versetype: "aesthetic_club", verse_id: vid, profiledata: {}, acc_settings: {} });
    const pm = await ins("verse_sub_accounts", { user_id: member, versetype: "aesthetic_club", verse_id: vid, profiledata: {}, acc_settings: {} });
    await ins("verse_memberships", { verse_id: vid, user_id: owner, role: "owner", status: "active", subaccount_id: po.id });
    await ins("verse_memberships", { verse_id: vid, user_id: member, role: "member", status: "active", subaccount_id: pm.id });
    const post = await ins("rora_posts", { user_id: owner, verse_subaccount_id: po.id, verse_id: String(vid), post_type: "verse_post", text_content: "p", media: [], content_family: "text_only" });
    await ins("rora_comments", { post_id: post.id, user_id: member, verse_subaccount_id: pm.id, text: "c" });
    await ins("rora_post_likes", { post_id: post.id, user_id: member, verse_subaccount_id: pm.id });
    const room = await ins("verse_chat_rooms", { verse_id: vid, name: "r", created_by: owner, status: "active" });
    const channel = await ins("verse_chat_channels", { verse_id: vid, room_id: room.id, slug: `c${vid}`, name: "c", status: "active", created_by: owner, write_policy: "members", read_policy: "members", posting_mode: "free" });
    await ins("verse_chat_messages", { verse_type: "aesthetic_club", channel_key: `c${vid}`, sender_subaccount_id: pm.id, content: "m", room_id: room.id, channel_id: channel.id });
    const thread = await ins("dm_threads", { verse_type: "aesthetic_club", created_by_subaccount_id: po.id });
    await ins("dm_members", { thread_id: thread.id, subaccount_id: po.id }); await ins("dm_members", { thread_id: thread.id, subaccount_id: pm.id });
    await ins("dm_messages", { thread_id: thread.id, sender_subaccount_id: pm.id, content: "d" });
    await ins("verse_resources", { verse_id: vid, resource_type: "link", url: "https://example.test/r", title: "t", created_by_user_id: owner, status: "active", moderation_status: "clean", visibility: "members", storage_access_mode: "public" });
    // Hub analytics are guarded by the account's learning setting; the seed bypasses triggers for this one row.
    psql(`SET session_replication_role = replica; INSERT INTO public.verse_hub_events(user_id, verse_key, event_type, surface, context) VALUES (${member}, '${vid === 503 ? "bystander" : `target-${vid === 501 ? "a" : "b"}`}', 'enter', 'hub', '{}');`);
    await ins("verse_invites", { verse_id: vid, token: `tok-${vid}` });
    world[vid] = { po, pm, post, room, channel, thread };
  }
  await ins("rora_main_settings", { user_id: 28, settings: { verses: { defaultVerse: "aesthetics", favouriteVerses: ["aesthetics", "target-a", "bystander"], favouriteVerseIds: [501, 503], favouriteVerseOrder: ["verse:501", "predefined:aesthetics", "verse:503"], favouriteVerseTimestamps: { "verse:501": 1, "verse:503": 2 } } } });
  await ins("rora_main_settings", { user_id: 104, settings: { verses: { defaultVerse: "bystander", favouriteVerses: ["bystander"], favouriteVerseIds: [503] } } });
  const ids = "{501,502}";

  await check("V1 a rehearsal rolls back: nothing changes", async () => {
    const before = await fingerprint();
    const out = psql(W1, { verse_ids: ids });
    assert.match(out, /W1 REHEARSAL ROLLED BACK/);
    assert.deepEqual(await fingerprint(), before);
  });
  let afterBystander;
  await check("V2 with the flag: 502 deleted, 501 erased in place, all their rows gone", async () => {
    const out = psql(W1, { verse_ids: ids, apply: "wipe-28-30-verses" });
    assert.match(out, /W1 COMMITTED/, out);
    assert.equal((await q(`SELECT 1 FROM verses WHERE verse_id=502`)).length, 0);
    const shell = await one(`SELECT owner_user_id, status, slug, compiled_payload, governance FROM verses WHERE verse_id=501`);
    assert.deepEqual([shell.owner_user_id, shell.status, shell.slug, shell.compiled_payload, shell.governance], [null, "archived", "erased-501", {}, {}]);
    assert.equal((await one(`SELECT count(*)::int n FROM verse_events WHERE verse_id=501`)).n, 1);
    for (const [t, c] of [["verse_memberships", "verse_id"], ["verse_sub_accounts", "verse_id"], ["verse_chat_rooms", "verse_id"], ["verse_chat_channels", "verse_id"], ["verse_resources", "verse_id"], ["verse_invites", "verse_id"]]) {
      assert.equal((await one(`SELECT count(*)::int n FROM ${t} WHERE ${c} IN (501,502)`)).n, 0, t);
    }
    assert.equal((await one(`SELECT count(*)::int n FROM rora_posts WHERE verse_id IN ('501','502')`)).n, 0);
    for (const vid of [501, 502]) {
      const w = world[vid];
      assert.equal((await one(`SELECT count(*)::int n FROM rora_comments WHERE post_id=$1`, [w.post.id])).n, 0);
      assert.equal((await one(`SELECT count(*)::int n FROM verse_chat_messages WHERE channel_id=$1`, [w.channel.id])).n, 0);
      assert.equal((await one(`SELECT count(*)::int n FROM dm_threads WHERE id=$1`, [w.thread.id])).n, 0);
    }
    assert.equal((await one(`SELECT count(*)::int n FROM verse_hub_events WHERE verse_key LIKE 'target-%'`)).n, 0);
    const s28 = (await one(`SELECT settings->'verses' v FROM rora_main_settings WHERE user_id=28`)).v;
    assert.deepEqual([s28.favouriteVerses, s28.favouriteVerseIds, s28.favouriteVerseOrder, s28.favouriteVerseTimestamps],
      [["aesthetics", "bystander"], [503], ["predefined:aesthetics", "verse:503"], { "verse:503": 2 }]);
  });
  await check("V3 nothing else changes (bystander Verse, 28's Main post, Aesthetic membership and persona, other settings)", async () => {
    const w = world[503];
    assert.equal((await one(`SELECT status, slug FROM verses WHERE verse_id=503`)).slug, "bystander");
    assert.equal((await one(`SELECT count(*)::int n FROM verse_memberships WHERE verse_id=503`)).n, 2);
    assert.equal((await one(`SELECT count(*)::int n FROM verse_sub_accounts WHERE verse_id=503`)).n, 2);
    assert.equal((await one(`SELECT count(*)::int n FROM rora_comments WHERE post_id=$1`, [w.post.id])).n, 1);
    assert.equal((await one(`SELECT count(*)::int n FROM verse_chat_messages WHERE channel_id=$1`, [w.channel.id])).n, 1);
    assert.equal((await one(`SELECT count(*)::int n FROM dm_messages WHERE thread_id=$1`, [w.thread.id])).n, 1);
    assert.equal((await one(`SELECT count(*)::int n FROM verse_hub_events WHERE verse_key='bystander'`)).n, 1);
    assert.equal((await one(`SELECT count(*)::int n FROM rora_posts WHERE id=$1`, [mainPost.id])).n, 1);
    assert.equal((await one(`SELECT count(*)::int n FROM verse_memberships WHERE verse_id=1 AND user_id=28`)).n, 1);
    assert.equal((await one(`SELECT count(*)::int n FROM verse_sub_accounts WHERE id=$1`, [aestheticPersona.id])).n, 1);
    assert.deepEqual((await one(`SELECT settings->'verses' v FROM rora_main_settings WHERE user_id=104`)).v, { defaultVerse: "bystander", favouriteVerses: ["bystander"], favouriteVerseIds: [503] });
    assert.deepEqual((await q(`SELECT id FROM rora ORDER BY id`)).map((r) => r.id), [28, 30, 104]);
    afterBystander = await fingerprint();
  });
  await check("V4 a re-run changes nothing", async () => {
    psql(W1, { verse_ids: ids, apply: "wipe-28-30-verses" });
    assert.deepEqual(await fingerprint(), afterBystander);
  });
  await check("V5 a foreign owner, a predefined Verse or a legal hold on 28 refuses the run", async () => {
    let r = tryPsql(W1, { verse_ids: "{503}", apply: "wipe-28-30-verses" }); assert.equal(r.ok, false); assert.match(r.out, /free_emails_w1_foreign_owner/);
    r = tryPsql(W1, { verse_ids: "{1}", apply: "wipe-28-30-verses" }); assert.equal(r.ok, false); assert.match(r.out, /free_emails_w1_predefined/);
    await verse(504, 28, "held-target");
    await db.query(`INSERT INTO child_safety_known_content_pending(evidence_id, vendor_test, uploader_user_id, preserve_until, operation) VALUES (gen_random_uuid(), false, 28, clock_timestamp() + interval '1 year 1 day', '{}'::jsonb)`);
    r = tryPsql(W1, { verse_ids: "{504}", apply: "wipe-28-30-verses" }); assert.equal(r.ok, false); assert.match(r.out, /free_emails_w1_legal_hold/);
    assert.equal((await one(`SELECT status FROM verses WHERE verse_id=504`)).status, "active");
  });
  process.stdout.write(`${cells.length}/5 PASS\n`);
} finally { db.stop(); }
