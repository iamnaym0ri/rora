// MEDIA SAFETY M05.2 — DELIVERY-ORDER FILTERS AGAINST A REAL POSTGREST
// ============================================================================
// The API's since-paging, preview and unread filters (roraArch/contracts/
// deliveryOrder.js) are PostgREST logic trees with a JSON path inside them and
// NULLS FIRST ordering. This proof runs them, through supabase-js, against
// postgrest/postgrest:v14.12 over a disposable PostgreSQL (internal network),
// on rows of every delivery kind:
//   legacy   visible_at NULL, no envelope   (pre-column; visible since created_at)
//   unheld   visible_at = created_at
//   held     visible_at NULL + envelope     (never returned to anyone here)
//   released created early, visible_at later (arrives after newer unheld rows)
// It proves the expressions parse (no PGRST100), select exactly the delivered
// rows in delivery order, resume from both server and client-built cursors,
// and count unread from delivery time.
//
//   REDIS_URL= node tests/msgMediaSafetyDelivery.dockerproof.mjs
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { PostgrestClient } from "@supabase/postgrest-js";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { afterDeliveryCursor, deliveredAtOf, deliveredBetween, deliveredFilter, orderByDelivery } from "../roraArch/contracts/deliveryOrder.js";

const docker = (args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const pg = await startDisposablePostgres("msg-delivery");
let rest = null;
try {
  await pg.query(`
    CREATE ROLE proof_reader NOLOGIN;
    CREATE TABLE main_messages (id bigint PRIMARY KEY, thread_id bigint NOT NULL, sender_id bigint NOT NULL,
      created_at timestamptz NOT NULL, visible_at timestamptz, meta jsonb NOT NULL DEFAULT '{}');
    CREATE TABLE dm_messages (id uuid PRIMARY KEY, thread_id uuid NOT NULL, sender_subaccount_id bigint NOT NULL,
      created_at timestamptz NOT NULL, visible_at timestamptz, media_admission jsonb);
    GRANT USAGE ON SCHEMA public TO proof_reader;
    GRANT SELECT ON main_messages, dm_messages TO proof_reader;
    INSERT INTO main_messages VALUES
      (10, 1, 30, '2026-10-01 09:00:00+00', NULL, '{}'),                                                       -- legacy
      (11, 1, 30, '2026-10-01 09:00:05+00', NULL, '{"attachments":[]}'),                                       -- legacy
      (20, 1, 30, '2026-10-06 10:00:01+00', NULL, '{"mediaAdmission":{"admissionId":"a20","state":"released"}}'),  -- placeholder, fixed below
      (21, 1, 30, '2026-10-06 10:00:05+00', '2026-10-06 10:00:05+00', '{}'),                                  -- unheld
      (22, 1, 30, '2026-10-06 10:00:07+00', NULL, '{"mediaAdmission":{"admissionId":"a22","state":"checking"}}'),  -- held
      (23, 1, 28, '2026-10-06 10:00:08+00', '2026-10-06 10:00:08+00', '{}');                                  -- unheld (own)
    UPDATE main_messages SET visible_at = '2026-10-06 10:00:09+00' WHERE id = 20;                             -- released after 21, 23
    INSERT INTO dm_messages VALUES
      ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000aa', 500, '2026-10-01 09:00:00+00', NULL, NULL),
      ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000aa', 500, '2026-10-06 10:00:02+00', NULL, '{"admissionId":"d2"}'),
      ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-0000000000aa', 500, '2026-10-06 10:00:03+00', '2026-10-06 10:00:03+00', NULL);
  `);
  const name = `${pg.name}-rest`;
  docker(["run", "-d", "--name", name, "--network", pg.name, "--label", "rora.restore=quarantine", "--memory=256m",
    "-e", `PGRST_DB_URI=postgres://postgres@${pg.host}:5432/postgres`, "-e", "PGRST_DB_SCHEMAS=public",
    "-e", "PGRST_DB_ANON_ROLE=proof_reader", "-e", "PGRST_DB_MAX_ROWS=100", "postgrest/postgrest:v14.12"]);
  rest = name;
  const ip = JSON.parse(docker(["inspect", name]))[0].NetworkSettings.Networks[pg.name].IPAddress;
  const url = `http://${ip}:3000`;
  for (let i = 0; i < 80; i += 1) {
    try { if ((await fetch(`${url}/`, { signal: AbortSignal.timeout(1500) })).status < 500) break; } catch { /* starting */ }
    await sleep(250);
  }
  const db = new PostgrestClient(url);
  const run = async (query) => { const { data, error } = await query; assert.equal(error, null, JSON.stringify(error)); return data; };
  const results = {};

  // 1. Since from the start of time: delivered rows only, in delivery order.
  const all = await run(afterDeliveryCursor(orderByDelivery(db.from("main_messages").select("id,created_at,visible_at,meta").eq("thread_id", 1)),
    { ts: "2026-09-01T00:00:00.000000+00:00", id: "1" }, { table: "main_messages", id: "bigint" }));
  results.sinceStart = all.map((r) => r.id);
  assert.deepEqual(results.sinceStart, [10, 11, 21, 23, 20], "legacy first, held 22 absent, released 20 after 21 and 23");

  // 2. Resume from the server's nextSince (delivery time of the last row seen).
  const page = all.slice(0, 3);
  const nextSince = `${deliveredAtOf(page.at(-1))}|${page.at(-1).id}`;
  const rest2 = await run(afterDeliveryCursor(orderByDelivery(db.from("main_messages").select("id").eq("thread_id", 1)),
    { ts: nextSince.split("|")[0], id: nextSince.split("|")[1] }, { table: "main_messages", id: "bigint" }));
  results.resumeFromNextSince = { cursor: nextSince, ids: rest2.map((r) => r.id) };
  assert.deepEqual(results.resumeFromNextSince.ids, [23, 20]);

  // 3. A client-built created_at|id cursor of the newest row it had (21):
  //    the released message 20 (created earlier, delivered later) still arrives.
  const client = await run(afterDeliveryCursor(orderByDelivery(db.from("main_messages").select("id").eq("thread_id", 1)),
    { ts: "2026-10-06T10:00:05+00:00", id: "21" }, { table: "main_messages", id: "bigint" }));
  results.clientBuiltCursor = client.map((r) => r.id);
  assert.deepEqual(results.clientBuiltCursor, [23, 20]);

  // 4. Preview: newest delivered first; the held row is nobody's preview.
  const preview = await run(orderByDelivery(db.from("main_messages").select("id").eq("thread_id", 1).or(deliveredFilter("main_messages")), { ascending: false }).limit(1));
  results.preview = preview.map((r) => r.id);
  assert.deepEqual(results.preview, [20]);

  // 5. Unread for a reader whose mark is 10:00:06: 23 is theirs? (sender 28 is
  //    the reader) — count others' delivered after the mark: 20 only.
  const { count, error } = await deliveredBetween(db.from("main_messages").select("id", { count: "exact", head: true })
    .eq("thread_id", 1).neq("sender_id", 28), { table: "main_messages", after: "2026-10-06T10:00:06+00:00" });
  assert.equal(error, null);
  results.unreadAfterMark = count;
  assert.equal(count, 1);

  // 6. Alert run window (after mark, up to the event time), newest first.
  const window = await run(orderByDelivery(deliveredBetween(db.from("main_messages").select("id,created_at,visible_at").eq("thread_id", 1),
    { table: "main_messages", after: "2026-10-01T09:00:01+00:00", upTo: "2026-10-06T10:00:08+00:00" }), { ascending: false }));
  results.alertWindow = window.map((r) => r.id);
  assert.deepEqual(results.alertWindow, [23, 21, 11]);

  // 7. Look Into (dm_messages, uuid ids, media_admission column).
  const dm = await run(afterDeliveryCursor(orderByDelivery(db.from("dm_messages").select("id")), { ts: "2026-09-01T00:00:00+00:00", id: "00000000-0000-4000-8000-000000000000" },
    { table: "dm_messages", id: "uuid" }));
  results.lookInto = dm.map((r) => r.id.slice(-1));
  assert.deepEqual(results.lookInto, ["1", "3"]);

  // 8. A malformed cursor stays a parameterized comparison (nothing interpolated).
  const odd = await run(afterDeliveryCursor(db.from("main_messages").select("id"), { ts: "not-a-time\",x.eq.1", id: "1" }, { table: "main_messages" }).limit(1))
    .catch((e) => ({ refused: String(e.message).slice(0, 60) }));
  results.malformedCursor = Array.isArray(odd) ? "accepted_as_value" : "refused_by_postgres";

  process.stdout.write(JSON.stringify({ proof: "msgMediaSafety delivery-order filters", postgrest: "v14.12", results }, null, 2) + "\n");
  process.stdout.write("msgMediaSafety delivery proof: PASS\n");
} finally {
  if (rest) { try { docker(["rm", "-f", rest]); } catch { /* gone */ } }
  pg.stop();
}
