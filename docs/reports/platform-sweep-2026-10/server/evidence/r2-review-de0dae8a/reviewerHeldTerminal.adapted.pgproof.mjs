// Reviewer defect proof; exact candidate SQL/store, isolated Postgres, no production.
// PLATFORM-SWEEP migration 11 (PS-SAFE-API-011 hold tier): public.held_texts on
// a disposable PostgreSQL 17, then the REAL held-text store
// (moderationArch/textSafety/heldTextService.js) through the backend's runtime
// role (service_role, BYPASSRLS as live) via tests/helpers/pgRestSubset.mjs
// (not PostgREST). Synthetic ids; only the nonsense canary as text.
//
//   node tests/heldTexts.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= (await import("../shared/protectedData.js")).generateKeyMaterial();
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "proof";
const held = await import("../moderationArch/textSafety/heldTextService.js");
pg.types.setTypeParser(1184, (v) => v);
const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-10-30_11_held_texts.sql"), ROLLBACK = SQL("PLATFORM_SWEEP_2026-10-30_11_held_texts.rollback.sql");
const box = await startDisposablePostgres("held-texts", { image: "postgres:17" });
const admin = new pg.Client({ connectionString: box.connectionString }), runtime = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
// Keyed verifier digests (the column CHECKs require the verifier format).
const VFY = (c) => `vfy.v1.held-text.k1.${c.repeat(43)}`;
const HASH = `vfy.v1.held-operation.k1.${"h".repeat(43)}`;
const denied = async (client, sql, params = []) => { try { await client.query(sql, params); return false; } catch (e) { return e.code; } };
const fakeReq = (over = {}) => ({ method: "POST", route: { path: "/messages/send" }, params: {}, body: { threadId: 2, text: "[sweep-test] zqxv-canary-hold" },
  headers: { "idempotency-key": "11111111-2222-4333-8444-555555555555" }, get(name) { return this.headers[String(name).toLowerCase()]; }, user: { id: 960001 }, ...over });
try {
  for (const c of [admin, runtime]) await c.connect();
  await admin.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.rora (id bigint PRIMARY KEY); INSERT INTO rora SELECT g FROM generate_series(960001, 960003) g;`);
  // The reliable layer's real write contract (contract .5 reconciles from it): the receipt table, a
  // minimal main_messages, the REAL migration 10 (tombstones, cancel_client_operation_v1, the insert
  // guard and record_client_operation_v1) and the receipt trigger as live.
  await admin.query(`CREATE TABLE public.client_operation_receipts (user_id bigint NOT NULL, kind text NOT NULL, operation_id uuid NOT NULL,
      request_hash text NOT NULL, result_id bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, kind, operation_id));
    GRANT SELECT ON public.client_operation_receipts TO service_role;
    CREATE TABLE public.main_messages (id bigserial PRIMARY KEY, sender_id bigint NOT NULL, body text, client_operation_id uuid, client_request_hash text);`);
  await admin.query(SQL("MEDIA_SAFETY_2026-10-06_10_operation_cancellation.sql"));
  await admin.query(`CREATE TRIGGER record_client_operation AFTER INSERT ON public.main_messages FOR EACH ROW EXECUTE FUNCTION public.record_client_operation_v1('main_message', 'sender_id')`);
  // ADAPTED (server, #1301 fix): migration 11 now requires the other two receipt tables (prerequisite); key columns as live.
  await admin.query(`CREATE TABLE public.verse_dm_operation_receipts (user_id bigint NOT NULL, operation_id uuid NOT NULL, PRIMARY KEY (user_id, operation_id));
    CREATE TABLE public.channel_hub_send_receipts (actor_user_id bigint NOT NULL, verse_id bigint NOT NULL, action_id uuid NOT NULL, PRIMARY KEY (actor_user_id, verse_id, action_id));`);
  await admin.query(MIGRATION);
  await runtime.query("SET ROLE service_role");
  await runtime.query("SET TIME ZONE 'America/Chicago'");
  const db = createPgRestSubset(runtime);
  const notices = [];
  const notify = async (row) => { notices.push({ state: row.state, detail: row.decision_detail }); return "sent"; };
  const actor = { id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" };
  const op1 = "71111111-2222-4333-8444-555555555555";
  const op2 = "81111111-2222-4333-8444-555555555555";
  const store = async (key) => held.holdRequest({ req: fakeReq({ headers: { "idempotency-key": key } }), surface: "main_dm", texts: ["[sweep-test] zqxv-canary-hold"], matched: ["canary.hold"], versions: ["v"], receiptName: "client_operation_receipts:main_message", fields: ["text"] }, { db });
  // The independent normal writer uses the exact migration10 receipt trigger.
  const commit = (key) => admin.query(`INSERT INTO main_messages(sender_id,body,client_operation_id,client_request_hash) VALUES (960001,'[sweep-test] normal writer',$1,$2)`, [key,HASH]);
  await step("DEFECT R2 first release: a real committed receipt is ignored before a later denial, leaving release_failed and a refusal notice", async () => {
    const {heldId} = await store(op1);
    await commit(op1);
    let dispatches=0;
    const result = await held.releaseHeldText({heldId,actor}, {db, notify, dispatch: async () => {dispatches++; return {kind:"refused",status:403,code:"legal_acceptance_required"};}});
    assert.equal(dispatches,1);
    assert.equal(result.state,"release_failed");
    assert.equal(notices.at(-1).state,"release_failed");
    assert.equal((await runtime.query(`SELECT count(*)::int n FROM client_operation_receipts WHERE operation_id=$1`,[op1])).rows[0].n,1);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM main_messages WHERE client_operation_id=$1`,[op1])).rows[0].n,1);
  });
  await step("DEFECT R2 refusal race: a real commit after the receipt pre-read still permits refused and its notice", async () => {
    const {heldId} = await store(op2);
    let injected=false;
    const racingDb = { ...db, from(table) {
      const q=db.from(table);
      if (table === "client_operation_receipts") {
        const read=q.maybeSingle.bind(q);
        q.maybeSingle=async () => {
          const result=await read();
          if (!injected && !result.error && !result.data) {injected=true;await commit(op2);}
          return result;
        };
      }
      return q;
    }};
    const result=await held.refuseHeldText({heldId,actor},{db:racingDb,notify});
    assert.equal(injected,true); assert.equal(result.state,"refused");
    assert.equal(notices.at(-1).state,"refused");
    assert.equal((await runtime.query(`SELECT count(*)::int n FROM client_operation_receipts WHERE operation_id=$1`,[op2])).rows[0].n,1);
    assert.equal((await admin.query(`SELECT count(*)::int n FROM main_messages WHERE client_operation_id=$1`,[op2])).rows[0].n,1);
  });
} finally {
  for (const c of [admin,runtime]) await c.end().catch(()=>{});
  box.stop();
}
const receipt={proof:"reviewerHeldTerminal.pgproof",image:"local PostgreSQL 18.4",at:new Date().toISOString(),passed:checks.filter(c=>c.ok).length,failed:failures,checks};
if(process.env.PROOF_RECEIPT)writeFileSync(process.env.PROOF_RECEIPT,JSON.stringify(receipt,null,2)+"\n");
process.stdout.write(`${receipt.passed} defect assertions passed, ${failures} failed\n`);
process.exitCode=failures?1:0;
