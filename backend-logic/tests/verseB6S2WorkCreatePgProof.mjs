// VERSE-B6S2 CP-09 (turn 13) — Reader and Showcase work CREATION on a
// disposable PostgreSQL 17 (docker postgres:17), through the REAL writer.
//
// LG-R-recipe-01 ("Publish a new work") and LG-S-recipe-01 ("Add a new work")
// both end in shared/sharedModels.createVersePost: a keyed create inserts the
// row with its operation identity, and the live `record_client_operation`
// trigger writes the receipt in the same transaction; an unkeyed create calls
// the live `create_verse_post` function. Here the real writer and the real B5
// operation identity (requestOperation → request hash) run through
// tests/helpers/pgRestSubset.mjs over the live table shapes and the live
// function definitions (tests/fixtures/verseB6LiveOperationFunctions.sql,
// md5-checked, the same as tests/verseB6Sr6Boundaries.pgproof.mjs).
//
//   W1  a keyed Reader work create: the row reads back (scope, recipe, title,
//       operation id) with its receipt pointing at it.
//   W2  the same create again (a lost answer): the writer answers the original
//       row (operationReplayed), one row, one receipt.
//   W3  the same key with a different body: 409 idempotency_conflict, still one row.
//   W4  a keyed Showcase work create (series and title): the row and receipt read back.
//   W5  an unkeyed create (older clients): the live create_verse_post inserts
//       one row and no receipt.
//
// The route layers in front (authority, publication screening, the Showcase
// image binding) are covered in memory by verseB6ReaderCreateReplay and
// verseB6ShowcaseOwnerDecisions (I); the trigger's two-connection race by
// verseB6Sr6Boundaries (I-PG). Label: I-PG service (the real writer).
// The writer's fire-and-forget hooks after a create (moderation, content
// observation, first publication) find no tables here and log 42P01; they are
// caught by design and not part of this proof.
// Run: node tests/verseB6S2WorkCreatePgProof.mjs

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pgproof-not-a-real-key";
process.env.RORA_PUBLIC_MEDIA_ORIGIN ||= "https://api.rora.test";
process.env.RORA_MEDIA_REFERENCE_SECRET ||= "b6s2-pgproof";
// Synthetic verifier keys for the request hash (test-only, as the in-memory test).
process.env.RORA_VERIFIER_KEY_ACTIVE ||= "test1";
process.env.RORA_VERIFIER_KEY_TEST1 ||= Buffer.alloc(32, 7).toString("base64");

import fs from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

const live = fs.readFileSync(new URL("./fixtures/verseB6LiveOperationFunctions.sql", import.meta.url), "utf8");
const LIVE_MD5 = {
  "record_client_operation_v1()": "c71d5b2d46dbbc2e06eb5dffd24abbce",
  "create_verse_post(integer,integer,text,text,text,jsonb,text[],text,jsonb,text,text,text,text,text)": "9cbade6fb705ece473441bb6d109753a",
};
const { supabase } = await import("../shared/db.js");
const { createVersePost } = await import("../shared/sharedModels.js");
const { requestOperation } = await import("../roraArch/reliability/operationIdentity.js");

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const OWNER = 7;
const KEY = (n) => `0b6c0f3e-1d2a-4c5b-9e8f-${String(n).padStart(12, "0")}`;
const fakeReq = (key, body) => ({ get: (h) => (String(h).toLowerCase() === "idempotency-key" ? key : undefined), headers: {}, body, params: {}, files: [] });

const pgdb = await startDisposablePostgres("b6s2-work-create", { image: "postgres:17" });
const client = new pg.Client({
  connectionString: pgdb.connectionString,
  types: { getTypeParser: (oid, format) => (oid === 20 ? Number : oid === 1184 ? (v) => new Date(v).toISOString() : pg.types.getTypeParser(oid, format)) },
});
try {
  await client.connect();
  // The live shapes (read-only catalog, 2026-10-21), as verseB6Sr6Boundaries.
  await client.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE TABLE public.rora_posts (id bigserial PRIMARY KEY, user_id bigint NOT NULL, verse_subaccount_id bigint,
      scope text NOT NULL DEFAULT 'shell', verse_type text, verse_id text, post_type text, text_content text,
      media jsonb DEFAULT '[]'::jsonb, hashtags text[] DEFAULT '{}'::text[], visibility text DEFAULT 'public',
      metadata jsonb DEFAULT '{}'::jsonb, content_family text, layout_family text, focus_mode text,
      composition_mode text, video_duration_class text, client_operation_id uuid, client_request_hash text,
      created_at timestamptz DEFAULT CURRENT_TIMESTAMP, updated_at timestamptz DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE public.client_operation_receipts (user_id bigint NOT NULL, kind text NOT NULL, operation_id uuid NOT NULL,
      request_hash text NOT NULL, result_id bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT client_operation_receipts_pkey PRIMARY KEY (user_id, kind, operation_id),
      CONSTRAINT client_operation_receipts_kind_check CHECK (kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text,
        'main_comment_edit'::text, 'profile_verse_comment'::text, 'profile_verse_comment_edit'::text])));
    CREATE TABLE public.client_operation_tombstones (user_id bigint NOT NULL, kind text NOT NULL, operation_id uuid NOT NULL,
      cancelled_at timestamptz NOT NULL DEFAULT clock_timestamp(), reason text,
      CONSTRAINT client_operation_tombstones_pkey PRIMARY KEY (user_id, kind, operation_id));
    GRANT USAGE ON SCHEMA public TO service_role;
    GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.rora_posts TO service_role;
    GRANT USAGE ON SEQUENCE public.rora_posts_id_seq TO service_role;
    GRANT DELETE, INSERT, SELECT ON public.client_operation_receipts TO service_role;
    GRANT SELECT ON public.client_operation_tombstones TO service_role;`);
  await client.query(live);
  await client.query(`CREATE TRIGGER record_client_operation AFTER INSERT ON public.rora_posts FOR EACH ROW
    EXECUTE FUNCTION record_client_operation_v1('main_post', 'user_id')`);
  const md5 = Object.fromEntries((await client.query(`SELECT p.oid::regprocedure::text AS sig, md5(pg_get_functiondef(p.oid)) AS md5
    FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('record_client_operation_v1', 'create_verse_post')`)).rows.map((r) => [r.sig, r.md5]));
  const sorted = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  check("W0 the disposable functions are md5-identical to production's (captured 2026-10-21)", sorted(md5) === sorted(LIVE_MD5), JSON.stringify(md5));

  const db = createPgRestSubset(client);
  supabase.from = (table) => db.from(table);
  supabase.rpc = (name, args) => db.rpc(name, args);
  const rowsOf = async (key) => (await client.query("SELECT id, scope, verse_type, verse_id, post_type, text_content, metadata, client_operation_id FROM rora_posts WHERE client_operation_id = $1", [key])).rows;
  const receiptsOf = async (key) => (await client.query("SELECT result_id, kind FROM client_operation_receipts WHERE user_id = $1 AND operation_id = $2", [OWNER, key])).rows;

  // W1 — a keyed Reader create.
  const readerBody = { title: "On harbours", body: "Notes from the quay." };
  const readerArgs = (operation) => ({ userId: OWNER, verseSubaccountId: 9101, verseType: "editorial_journal", verseId: 41,
    caption: "Notes from the quay.", media: [], hashtags: [], visibility: "public",
    metadata: { reader: { kind: "work", title: "On harbours" } }, contentFamily: "text_first", layoutFamily: "list", focusMode: "reading", operation });
  const op1 = await requestOperation(fakeReq(KEY(1), readerBody), OWNER, "main_post");
  const created = await createVersePost(readerArgs(op1));
  const r1 = await rowsOf(KEY(1));
  const rc1 = await receiptsOf(KEY(1));
  check("W1 a keyed Reader create: the row reads back (verse scope, recipe, title, operation id) and its receipt points at it",
    r1.length === 1 && r1[0].scope === "verse" && r1[0].verse_type === "editorial_journal" && r1[0].verse_id === "41" && r1[0].post_type === "post"
    && r1[0].metadata?.reader?.title === "On harbours" && Number(created?.id) === Number(r1[0].id)
    && rc1.length === 1 && rc1[0].kind === "main_post" && Number(rc1[0].result_id) === Number(r1[0].id), JSON.stringify({ rows: r1.length, receipts: rc1 }));

  // W2 — the same create again (a lost answer).
  const op1again = await requestOperation(fakeReq(KEY(1), readerBody), OWNER, "main_post");
  const replayed = await createVersePost(readerArgs(op1again));
  check("W2 the same create again: the original row is answered (operationReplayed), still one row and one receipt",
    replayed?.operationReplayed === true && Number(replayed.id) === Number(r1[0].id) && (await rowsOf(KEY(1))).length === 1 && (await receiptsOf(KEY(1))).length === 1,
    JSON.stringify({ replayed: replayed?.operationReplayed, id: replayed?.id }));

  // W3 — the same key, a different body.
  let conflict = null;
  try {
    const op1changed = await requestOperation(fakeReq(KEY(1), { ...readerBody, title: "Something else" }), OWNER, "main_post");
    await createVersePost(readerArgs(op1changed));
  } catch (error) { conflict = error; }
  check("W3 the same key with a different body: 409 idempotency_conflict, still one row", conflict?.code === "idempotency_conflict" && conflict?.status === 409
    && (await rowsOf(KEY(1))).length === 1, JSON.stringify({ code: conflict?.code, status: conflict?.status }));

  // W4 — a keyed Showcase create.
  const op4 = await requestOperation(fakeReq(KEY(4), { title: "Night Market", series: "Harbour" }), OWNER, "main_post");
  const showcase = await createVersePost({ userId: OWNER, verseSubaccountId: 9102, verseType: "gallery_showcase", verseId: 42,
    caption: "A night market under the bridge.", media: [], hashtags: [], visibility: "public",
    metadata: { showcase: { kind: "work", title: "Night Market", series: "Harbour" } }, operation: op4 });
  const r4 = await rowsOf(KEY(4));
  const rc4 = await receiptsOf(KEY(4));
  check("W4 a keyed Showcase create: the row reads back (recipe, title, series) with its receipt", r4.length === 1 && r4[0].verse_type === "gallery_showcase"
    && r4[0].metadata?.showcase?.title === "Night Market" && r4[0].metadata?.showcase?.series === "Harbour" && Number(showcase?.id) === Number(r4[0].id)
    && rc4.length === 1 && Number(rc4[0].result_id) === Number(r4[0].id), JSON.stringify({ rows: r4.length, receipts: rc4.length }));

  // W5 — an unkeyed create (older clients) through the live function.
  const before = Number((await client.query("SELECT count(*)::int n FROM rora_posts")).rows[0].n);
  const receiptsBefore = Number((await client.query("SELECT count(*)::int n FROM client_operation_receipts")).rows[0].n);
  await createVersePost({ userId: OWNER, verseSubaccountId: 9101, verseType: "editorial_journal", verseId: 41, caption: "Unkeyed note.", media: [],
    hashtags: [], visibility: "public", metadata: { reader: { kind: "work", title: "Unkeyed" } }, contentFamily: "text_first", layoutFamily: "list", focusMode: "reading" });
  const unkeyed = (await client.query("SELECT id, client_operation_id, metadata FROM rora_posts WHERE metadata->'reader'->>'title' = 'Unkeyed'")).rows;
  check("W5 an unkeyed create: the live create_verse_post inserts one row, with no operation and no receipt", unkeyed.length === 1 && unkeyed[0].client_operation_id === null
    && Number((await client.query("SELECT count(*)::int n FROM rora_posts")).rows[0].n) === before + 1
    && Number((await client.query("SELECT count(*)::int n FROM client_operation_receipts")).rows[0].n) === receiptsBefore, JSON.stringify(unkeyed));
} catch (error) {
  check("proof ran to the end", false, error?.stack || String(error));
} finally {
  await client.end().catch(() => {});
  await pgdb.stop?.();
}
for (const r of results) process.stdout.write(`${r.ok ? "PASS" : "FAIL"} ${r.label}${r.detail ? `\n     ${r.detail}` : ""}\n`);
const failed = results.filter((r) => !r.ok).length;
process.stdout.write(`Work create PostgreSQL proof: ${results.length - failed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
