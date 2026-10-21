// VERSE-B6 SR6-01 / SR6-04 / SR6-05 (iMac server review #593): the durable
// boundaries, exercised ONLY on a disposable PostgreSQL 17 over the live table
// shapes and the live function definitions (captured read-only on 2026-10-21:
// tests/fixtures/verseB6LiveOperationFunctions.sql, md5-checked below).
//
//   A  a keyed Reader create is one row: the live `record_client_operation`
//      trigger writes the receipt under its primary key in the inserting
//      transaction, so an original and a retry can't both commit — paused,
//      retried and resumed on two real connections, in both orders, plus an
//      aborted original, a tombstone, a missing fingerprint, unkeyed inserts,
//      and the B6 direct-insert mapping compared with `create_verse_post`.
//   B  VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql: pre-check, apply
//      (twice), the uniqueness it promises and the filings it must not block,
//      a two-connection race, the service's duplicate read finding the
//      winner, lock_timeout, a failed apply on duplicates, rollback, re-apply.
//   C  the SQL the Reader setup existence reads compile to (SR6-05).
//
//   node tests/verseB6Sr6Boundaries.pgproof.mjs [--image=postgres:17] [--out=/abs/receipt.json]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const live = read("./fixtures/verseB6LiveOperationFunctions.sql");
const MIGRATION = "VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql";
const ROLLBACK = "VERSE_B6_2026-10-21_verse_report_open_uniqueness.rollback.sql";
const migration = read(`../scripts/sql/${MIGRATION}`);
const rollback = read(`../scripts/sql/${ROLLBACK}`);
const LIVE_MD5 = {
  "record_client_operation_v1()": "c71d5b2d46dbbc2e06eb5dffd24abbce",
  "create_verse_post(integer,integer,text,text,text,jsonb,text[],text,jsonb,text,text,text,text,text)": "9cbade6fb705ece473441bb6d109753a",
};
const INDEX = "verse_moderation_reports_open_member_target_uniq";
// The release proposal's pre-check, verbatim.
const PRECHECK = `SELECT verse_id, reporter_user_id, target_type, channel_id, room_id, message_id, reported_user_id, count(*)
  FROM public.verse_moderation_reports
  WHERE reporter_type = 'user' AND status IN ('open', 'reviewing', 'escalated')
  GROUP BY 1, 2, 3, 4, 5, 6, 7 HAVING count(*) > 1`;

const db = await startDisposablePostgres("b6-sr6", { dataTmpfsMb: 96, image: opts.image || "postgres:17" });
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
const connect = async () => { const c = new pg.Client({ connectionString: db.connectionString }); await c.connect(); return c; };
const errorOf = (promise) => promise.then(() => null, (error) => error);
const waitUntilBlocked = async (pid) => {
  for (let i = 0; i < 100; i += 1) {
    const { rows } = await db.query("SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1", [pid]);
    if (rows[0]?.wait_event_type === "Lock") return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`backend ${pid} never waited on a lock`);
};

const OP = (n) => `0b6c0f3e-1d2a-4c5b-9e8f-${String(n).padStart(12, "0")}`;
const HASH = (c) => `v1:k1:${c.repeat(64)}`;
// The row the B6 writer sends (sharedModels.createVersePost with an operation:
// the create_verse_post mapping plus the two operation columns), as service_role.
const KEYED_INSERT = `INSERT INTO public.rora_posts (user_id, verse_subaccount_id, scope, verse_type, verse_id, post_type, text_content,
    media, hashtags, visibility, metadata, content_family, layout_family, focus_mode, composition_mode, video_duration_class,
    client_operation_id, client_request_hash)
  VALUES ($1, 9101, 'verse', 'editorial_journal', '41', 'post', $2, '[]'::jsonb, '{}'::text[], 'public',
    '{"reader":{"kind":"work","title":"On harbours"}}'::jsonb, 'text_first', 'list', 'reading', NULL, NULL, $3, $4)
  RETURNING id`;
const asService = async (client) => client.query("SET ROLE service_role");
// What insertOperationRow does after a 23505: the receipt, then the row.
const recover = async (userId, op) => (await db.query(`SELECT p.id, r.request_hash FROM public.client_operation_receipts r
  JOIN public.rora_posts p ON p.id = r.result_id WHERE r.user_id = $1 AND r.kind = 'main_post' AND r.operation_id = $2`, [userId, op])).rows[0];
const count = async (sql, params = []) => Number((await db.query(sql, params)).rows[0].count);

try {
  // ── Live shapes (read-only catalog, 2026-10-21) ──────────────────────────
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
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
    CREATE INDEX client_operation_retention ON public.client_operation_receipts USING btree (created_at);
    CREATE TABLE public.client_operation_tombstones (user_id bigint NOT NULL, kind text NOT NULL, operation_id uuid NOT NULL,
      cancelled_at timestamptz NOT NULL DEFAULT clock_timestamp(), reason text,
      CONSTRAINT client_operation_tombstones_pkey PRIMARY KEY (user_id, kind, operation_id),
      CONSTRAINT client_operation_tombstones_kind_check CHECK (kind = ANY (ARRAY['main_message'::text, 'main_post'::text, 'main_comment'::text])),
      CONSTRAINT client_operation_tombstones_reason_check CHECK (((reason IS NULL) OR (length(reason) <= 80))));
    ALTER TABLE public.rora_posts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.client_operation_receipts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.client_operation_tombstones ENABLE ROW LEVEL SECURITY;
    GRANT USAGE ON SCHEMA public TO service_role;
    GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.rora_posts TO service_role;
    GRANT USAGE ON SEQUENCE public.rora_posts_id_seq TO service_role;
    GRANT DELETE, INSERT, SELECT ON public.client_operation_receipts TO service_role;
    GRANT SELECT ON public.client_operation_tombstones TO service_role;`);
  await db.query(live);
  await db.query(`CREATE TRIGGER record_client_operation AFTER INSERT ON public.rora_posts FOR EACH ROW
    EXECUTE FUNCTION record_client_operation_v1('main_post', 'user_id')`);

  await check("A0 the disposable functions are md5-identical to production", async () => {
    const { rows } = await db.query(`SELECT p.oid::regprocedure::text AS sig, md5(pg_get_functiondef(p.oid)) AS md5
      FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('record_client_operation_v1', 'create_verse_post')`);
    assert.deepEqual(Object.fromEntries(rows.map((r) => [r.sig, r.md5])), LIVE_MD5);
  });

  await check("A1 PAUSE/RETRY/RESUME: the retry waits on the open original, the original commits, the retry fails on the receipt key; one row, one receipt", async () => {
    const [original, retry] = [await connect(), await connect()];
    try {
      await original.query("BEGIN"); await asService(original);
      const first = (await original.query(KEYED_INSERT, [7, "essay", OP(1), HASH("a")])).rows[0].id;
      await asService(retry);
      const pid = (await retry.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      const pending = errorOf(retry.query(KEYED_INSERT, [7, "essay", OP(1), HASH("a")]));
      await waitUntilBlocked(pid);
      await original.query("COMMIT");
      const error = await pending;
      assert.equal(error?.code, "23505");
      assert.equal(error?.constraint, "client_operation_receipts_pkey");
      assert.equal(String((await recover(7, OP(1))).id), String(first));
      assert.equal(await count("SELECT count(*) FROM public.rora_posts WHERE client_operation_id = $1", [OP(1)]), 1);
      assert.equal(await count("SELECT count(*) FROM public.client_operation_receipts WHERE operation_id = $1", [OP(1)]), 1);
    } finally { await original.end(); await retry.end(); }
  });

  await check("A2 the retry commits first; the late original fails at once on the receipt key and recovers the retry's row", async () => {
    const [original, retry] = [await connect(), await connect()];
    try {
      await asService(retry); await asService(original);
      const winner = (await retry.query(KEYED_INSERT, [7, "essay", OP(2), HASH("b")])).rows[0].id;
      const error = await errorOf(original.query(KEYED_INSERT, [7, "essay", OP(2), HASH("b")]));
      assert.equal(error?.code, "23505");
      assert.equal(String((await recover(7, OP(2))).id), String(winner));
      assert.equal(await count("SELECT count(*) FROM public.rora_posts WHERE client_operation_id = $1", [OP(2)]), 1);
    } finally { await original.end(); await retry.end(); }
  });

  await check("A3 an original that aborts releases the key: the waiting retry commits the only row", async () => {
    const [original, retry] = [await connect(), await connect()];
    try {
      await original.query("BEGIN"); await asService(original);
      await original.query(KEYED_INSERT, [7, "essay", OP(3), HASH("c")]);
      await asService(retry);
      const pid = (await retry.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      const pending = retry.query(KEYED_INSERT, [7, "essay", OP(3), HASH("c")]);
      await waitUntilBlocked(pid);
      await original.query("ROLLBACK");
      const id = (await pending).rows[0].id;
      assert.equal(String((await recover(7, OP(3))).id), String(id));
      assert.equal(await count("SELECT count(*) FROM public.rora_posts WHERE client_operation_id = $1", [OP(3)]), 1);
    } finally { await original.end(); await retry.end(); }
  });

  await check("A4 the key is per author: another author's same key is a different operation", async () => {
    const other = await connect();
    try { await asService(other); await other.query(KEYED_INSERT, [8, "essay", OP(1), HASH("a")]); } finally { await other.end(); }
    assert.equal(await count("SELECT count(*) FROM public.client_operation_receipts WHERE operation_id = $1", [OP(1)]), 2);
  });

  await check("A5 a tombstoned key can't commit; a keyed row without a fingerprint is refused; nothing is left behind", async () => {
    await db.query("INSERT INTO public.client_operation_tombstones (user_id, kind, operation_id) VALUES (7, 'main_post', $1)", [OP(5)]);
    const c = await connect();
    try {
      await asService(c);
      assert.equal((await errorOf(c.query(KEYED_INSERT, [7, "essay", OP(5), HASH("e")])))?.code, "RMS10");
      assert.match((await errorOf(c.query(KEYED_INSERT, [7, "essay", OP(6), "short"])))?.message || "", /operation fingerprint required/);
    } finally { await c.end(); }
    assert.equal(await count("SELECT count(*) FROM public.rora_posts WHERE client_operation_id IN ($1, $2)", [OP(5), OP(6)]), 0);
  });

  await check("A6 unkeyed creates are unchanged: no receipt, two submissions are two rows", async () => {
    const before = await count("SELECT count(*) FROM public.client_operation_receipts");
    await db.query(`SELECT public.create_verse_post(7, 9101, 'editorial_journal', '41', 'x', '[]', '{}', 'public', '{}')`);
    await db.query(`SELECT public.create_verse_post(7, 9101, 'editorial_journal', '41', 'x', '[]', '{}', 'public', '{}')`);
    assert.equal(await count("SELECT count(*) FROM public.client_operation_receipts"), before);
    assert.equal(await count("SELECT count(*) FROM public.rora_posts WHERE text_content = 'x' AND client_operation_id IS NULL"), 2);
  });

  await check("A7 the B6 direct insert stores exactly the row create_verse_post stores (all mapped columns, both blank and set)", async () => {
    const columns = ["user_id", "verse_subaccount_id", "scope", "verse_type", "verse_id", "post_type", "text_content", "media", "hashtags",
      "visibility", "metadata", "content_family", "layout_family", "focus_mode", "composition_mode", "video_duration_class"];
    const pick = (row) => Object.fromEntries(columns.map((k) => [k, row[k]]));
    // sharedModels.createVersePost(operation) blanks "" and null exactly like the RPC's NULLIF/COALESCE.
    const blank = (v) => (v === undefined || v === null || v === "" ? null : v);
    const cases = [
      { verseType: "editorial_journal", verseId: "41", caption: "Body", visibility: "public", content: "text_first", layout: "list", focus: "reading", comp: "single", dur: null },
      { verseType: "", verseId: "", caption: "", visibility: "", content: "", layout: "", focus: "", comp: "", dur: "" },
    ];
    for (const c of cases) {
      const rpc = (await db.query(`SELECT * FROM public.create_verse_post(7, 9101, $1, $2, $3, '[]', '{}', $4, '{"reader":{"kind":"work"}}', $5, $6, $7, $8, $9)`,
        [c.verseType, c.verseId, c.caption, c.visibility, c.content, c.layout, c.focus, c.comp, c.dur])).rows[0];
      const direct = (await db.query(`INSERT INTO public.rora_posts (user_id, verse_subaccount_id, scope, verse_type, verse_id, post_type, text_content,
          media, hashtags, visibility, metadata, content_family, layout_family, focus_mode, composition_mode, video_duration_class)
        VALUES (7, 9101, 'verse', $1, $2, 'post', $3, '[]', '{}', $4, '{"reader":{"kind":"work"}}', $5, $6, $7, $8, $9) RETURNING *`,
        [blank(c.verseType) ?? "aesthetics", blank(c.verseId) ?? "aesthetics", blank(c.caption), blank(c.visibility) ?? "public",
          blank(c.content) ?? "image_dominant", blank(c.layout) ?? "masonry", blank(c.focus) ?? "gallery", blank(c.comp), blank(c.dur)])).rows[0];
      assert.deepEqual(pick(direct), pick(rpc));
    }
  });

  // ── B: the report migration ───────────────────────────────────────────────
  await db.query(`CREATE TABLE public.verse_moderation_reports (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, channel_id bigint,
      room_id bigint, message_id text, reported_user_id bigint, reporter_user_id bigint, target_type text NOT NULL, reason text NOT NULL,
      details text, status text NOT NULL DEFAULT 'open'::text, severity text NOT NULL DEFAULT 'normal'::text,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz,
      resolved_by bigint, resolution_note text, metadata jsonb NOT NULL DEFAULT '{}'::jsonb, reporter_type text NOT NULL DEFAULT 'user'::text,
      reporter_ref text,
      CONSTRAINT verse_moderation_reports_reporter_shape_check CHECK ((((reporter_type = 'user'::text) AND (reporter_user_id IS NOT NULL) AND (reporter_ref IS NULL)) OR ((reporter_type <> 'user'::text) AND (reporter_user_id IS NULL) AND (reporter_ref IS NOT NULL) AND ((length(reporter_ref) >= 1) AND (length(reporter_ref) <= 160))))),
      CONSTRAINT verse_moderation_reports_reporter_type_check CHECK ((reporter_type = ANY (ARRAY['user'::text, 'service'::text, 'operator'::text]))),
      CONSTRAINT verse_moderation_reports_severity_check CHECK ((severity = ANY (ARRAY['low'::text, 'normal'::text, 'high'::text, 'urgent'::text]))),
      CONSTRAINT verse_moderation_reports_status_check CHECK ((status = ANY (ARRAY['open'::text, 'reviewing'::text, 'resolved'::text, 'dismissed'::text, 'escalated'::text]))),
      CONSTRAINT verse_moderation_reports_target_present_check CHECK (((target_type = 'verse'::text) OR ((target_type = 'message'::text) AND (message_id IS NOT NULL)) OR ((target_type = 'channel'::text) AND (channel_id IS NOT NULL)) OR ((target_type = 'user'::text) AND (reported_user_id IS NOT NULL)) OR ((target_type = 'post'::text) AND (message_id IS NOT NULL)) OR ((target_type = 'resource'::text) AND (message_id IS NOT NULL)) OR ((target_type = ANY (ARRAY['prompt'::text, 'prompt_response'::text, 'presence_trace'::text, 'hearth_drop'::text, 'cadence'::text, 'open_hours_featured_response'::text])) AND (message_id IS NOT NULL)))));
    CREATE INDEX verse_moderation_reports_dedupe_idx ON public.verse_moderation_reports USING btree (verse_id, target_type, message_id) WHERE (status = ANY (ARRAY['open'::text, 'reviewing'::text, 'escalated'::text]));
    CREATE FUNCTION public.verse_moderation_reports_touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
    CREATE TRIGGER trg_verse_moderation_reports_touch BEFORE UPDATE ON public.verse_moderation_reports FOR EACH ROW EXECUTE FUNCTION verse_moderation_reports_touch_updated_at();
    ALTER TABLE public.verse_moderation_reports ENABLE ROW LEVEL SECURITY; ALTER TABLE public.verse_moderation_reports FORCE ROW LEVEL SECURITY;
    GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON public.verse_moderation_reports TO service_role;
    GRANT USAGE ON SEQUENCE public.verse_moderation_reports_id_seq TO service_role;`);
  const file = (client, { reporter = 7, target = "verse", channel = null, message = null, user = null, type = "user", ref = null, status = "open" } = {}) =>
    client.query(`INSERT INTO public.verse_moderation_reports (verse_id, reporter_user_id, reporter_type, reporter_ref, target_type, channel_id,
        message_id, reported_user_id, reason, status) VALUES (900, $1, $2, $3, $4, $5, $6, $7, 'spam', $8) RETURNING id`,
      [type === "user" ? reporter : null, type, ref, target, channel, message, user, status]);
  // The service's duplicate read (verseModerationService.createReport findOpenPrior), as SQL.
  const findOpenPrior = async ({ reporter = 7, target = "verse", channel = null, room = null, message = null, user = null } = {}) =>
    (await db.query(`SELECT id FROM public.verse_moderation_reports WHERE verse_id = 900 AND reporter_user_id = $1 AND target_type = $2
      AND status IN ('open', 'reviewing', 'escalated')
      AND channel_id IS NOT DISTINCT FROM $3 AND room_id IS NOT DISTINCT FROM $4 AND message_id IS NOT DISTINCT FROM $5
      AND reported_user_id IS NOT DISTINCT FROM $6 ORDER BY id DESC LIMIT 1`, [reporter, target, channel, room, message, user])).rows[0]?.id;
  const service = await connect();
  await asService(service);

  await check("B0 pre-check on a clean table returns no group; the migration applies, twice (idempotent), as a unique partial NULLS NOT DISTINCT index", async () => {
    assert.equal((await db.query(PRECHECK)).rowCount, 0);
    await db.query(migration);
    await db.query(migration);
    const { rows } = await db.query(`SELECT i.indisunique, i.indnullsnotdistinct, pg_get_indexdef(i.indexrelid) AS def
      FROM pg_index i WHERE i.indexrelid = 'public.${INDEX}'::regclass`);
    assert.equal(rows[0].indisunique, true);
    assert.equal(rows[0].indnullsnotdistinct, true);
    assert.match(rows[0].def, /\(verse_id, reporter_user_id, target_type, channel_id, room_id, message_id, reported_user_id\) NULLS NOT DISTINCT WHERE/);
    assert.match(rows[0].def, /reporter_type = 'user'::text/);
  });

  await check("B1 a member's second OPEN report of the same target is refused by the index (23505, named), as service_role through forced RLS", async () => {
    await file(service);
    const error = await errorOf(file(service));
    assert.equal(error?.code, "23505");
    assert.equal(error?.constraint, INDEX);
  });

  await check("B2 the filings it must not block: another member, another target, a non-user reporter (twice), \"\" vs no message", async () => {
    await file(service, { reporter: 8 });
    await file(service, { target: "message", message: "m-1" });
    assert.equal((await errorOf(file(service, { target: "message", message: "m-1" })))?.code, "23505");
    await file(service, { target: "channel", channel: 3 });
    await file(service, { type: "service", ref: "moderation.basic" });
    await file(service, { type: "service", ref: "moderation.basic" });
    // The index's equality is the service read's (IS NOT DISTINCT): "" is not "no message".
    await file(service, { message: "" });
  });

  await check("B3 reviewing and escalated still count as open; resolved and dismissed free the target; open→reviewing→escalated moves never conflict", async () => {
    const id = await findOpenPrior();
    await service.query("UPDATE public.verse_moderation_reports SET status = 'reviewing' WHERE id = $1", [id]);
    assert.equal((await errorOf(file(service)))?.code, "23505");
    await service.query("UPDATE public.verse_moderation_reports SET status = 'escalated' WHERE id = $1", [id]);
    assert.equal((await errorOf(file(service)))?.code, "23505");
    await service.query("UPDATE public.verse_moderation_reports SET status = 'dismissed' WHERE id = $1", [id]);
    await file(service);
    const again = await findOpenPrior();
    await service.query("UPDATE public.verse_moderation_reports SET status = 'resolved' WHERE id = $1", [again]);
    await file(service);
  });

  await check("B4 two overlapping filings: the second waits on the first, fails 23505 when it commits, and the service read finds the winner", async () => {
    const [a, b] = [await connect(), await connect()];
    try {
      await a.query("BEGIN"); await asService(a); await asService(b);
      const winner = (await file(a, { target: "user", user: 44 })).rows[0].id;
      const pid = (await b.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      const pending = errorOf(file(b, { target: "user", user: 44 }));
      await waitUntilBlocked(pid);
      await a.query("COMMIT");
      const error = await pending;
      assert.equal(error?.code, "23505");
      assert.equal(String(await findOpenPrior({ target: "user", user: 44 })), String(winner));
    } finally { await a.end(); await b.end(); }
  });

  await check("B5 an overlapping filing whose first attempt aborts files exactly once", async () => {
    const [a, b] = [await connect(), await connect()];
    try {
      await a.query("BEGIN"); await asService(a); await asService(b);
      await file(a, { target: "user", user: 45 });
      const pid = (await b.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      const pending = file(b, { target: "user", user: 45 });
      await waitUntilBlocked(pid);
      await a.query("ROLLBACK");
      await pending;
      assert.equal(await count("SELECT count(*) FROM public.verse_moderation_reports WHERE reported_user_id = 45"), 1);
    } finally { await a.end(); await b.end(); }
  });

  await check("B6 rollback drops only the index (rows untouched); pre-check finds duplicates; the apply then fails atomically and creates nothing", async () => {
    const before = await count("SELECT count(*) FROM public.verse_moderation_reports");
    await db.query(rollback);
    assert.equal(await count(`SELECT count(*) FROM pg_indexes WHERE indexname = '${INDEX}'`), 0);
    assert.equal(await count("SELECT count(*) FROM public.verse_moderation_reports"), before);
    await file(service, { target: "user", user: 44 });
    assert.equal((await db.query(PRECHECK)).rowCount, 1);
    assert.equal((await errorOf(db.query(migration)))?.code, "23505");
    await db.query("ROLLBACK").catch(() => {});
    assert.equal(await count(`SELECT count(*) FROM pg_indexes WHERE indexname = '${INDEX}'`), 0);
  });

  await check("B7 lock_timeout bounds the build: behind an open write the apply gives up after 5 s (55P03) and changes nothing", async () => {
    // Clear the B6 duplicate the way an operator would (resolve one).
    await db.query(`UPDATE public.verse_moderation_reports SET status = 'resolved' WHERE id = (SELECT max(id) FROM public.verse_moderation_reports WHERE reported_user_id = 44)`);
    const writer = await connect();
    try {
      await writer.query("BEGIN"); await asService(writer);
      await file(writer, { target: "user", user: 46 });
      const started = Date.now();
      const error = await errorOf(db.query(migration));
      assert.equal(error?.code, "55P03");
      assert.ok(Date.now() - started >= 4500);
      await writer.query("ROLLBACK");
    } finally { await writer.end(); }
    assert.equal(await count(`SELECT count(*) FROM pg_indexes WHERE indexname = '${INDEX}'`), 0);
  });

  await check("B8 re-apply after rollback restores the same index", async () => {
    assert.equal((await db.query(PRECHECK)).rowCount, 0);
    await db.query(migration);
    assert.equal(await count(`SELECT count(*) FROM pg_indexes WHERE indexname = '${INDEX}'`), 1);
    assert.equal((await errorOf(file(service, { target: "user", user: 44 })))?.code, "23505");
  });
  await service.end();

  // ── C: the Reader setup existence predicates (SR6-05) ────────────────────
  await check("C1 the setup existence filters, as PostgREST renders them, keep exactly the qualifying works", async () => {
    await db.query(`CREATE TABLE public.setup_probe (id int PRIMARY KEY, metadata jsonb);
      INSERT INTO public.setup_probe VALUES
        (1, '{"reader":{"kind":"work","topicKey":"papers","featured":true}}'),
        (2, '{"reader":{"kind":"work","topicKey":""}}'),
        (3, '{"reader":{"kind":"work","topicKey":null,"archivedAt":null}}'),
        (4, '{"reader":{"kind":"work"}}'),
        (5, '{"reader":{"kind":"work","topicKey":"old","featured":true,"archivedAt":"2026-10-03T00:00:00Z"}}'),
        (6, '{"reader":{"kind":"note","topicKey":"x"}}'),
        (7, '{"reader":{"kind":"work","featured":false}}');`);
    const ids = async (extra) => (await db.query(`SELECT id FROM public.setup_probe WHERE metadata @> '{"reader":{"kind":"work"}}'
      AND (metadata->'reader'->>'archivedAt') IS NULL ${extra} ORDER BY id`)).rows.map((r) => r.id);
    assert.deepEqual(await ids(""), [1, 2, 3, 4, 7]);
    assert.deepEqual(await ids(`AND (metadata->'reader'->>'topicKey') ILIKE '_%'`), [1]);
    assert.deepEqual(await ids(`AND (metadata->'reader'->>'featured') = 'true'`), [1]);
  });

  const receipt = {
    proof: "tests/verseB6Sr6Boundaries.pgproof.mjs", ranAt: new Date().toISOString(),
    server: (await db.query("SHOW server_version")).rows[0].server_version, image: opts.image || "postgres:17",
    migration: { file: MIGRATION, sha256: sha256(migration) }, rollback: { file: ROLLBACK, sha256: sha256(rollback) },
    liveFunctionMd5: LIVE_MD5, cells,
  };
  if (opts.out) writeFileSync(opts.out, `${JSON.stringify(receipt, null, 2)}\n`);
  process.stdout.write(`ALL ${cells.length} CELLS PASS on PostgreSQL ${receipt.server}; migration sha256 ${receipt.migration.sha256}\n`);
} finally {
  db.stop();
}
