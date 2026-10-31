// CS-6 item 3 (PS-SAFE-API-912): migration PLATFORM_SWEEP 16 (known-content verdicts) on the disposable
// PostgreSQL helper (postgres:17), beside minimal copies of the CHILD-SAFETY-L1 evidence and pending tables
// (the columns 16 reads). The REAL admission stage calls the three functions as service_role through
// tests/helpers/pgRestSubset.mjs (the rpc shape PostgREST takes). Fixture rows and benign generated images only.
//
//   node tests/childSafetyCs6VerdictCache.pgproof.mjs
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const files = await import("./helpers/benignMediaFiles.mjs");
const { createKnownContentStage } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { MATCH_STATUS } = await import("../mediaArch/knownContent/contract.js");

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r/g, "");
const m16 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-30_16_known_content_verdicts.sql");
const m16Rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-10-30_16_known_content_verdicts.rollback.sql");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const hex = (n) => n.toString(16).padStart(64, "0");
// Review R3-A: a clearance is reused only once the evidence bucket's pending folder was read; here it is empty.
const EMPTY_EVIDENCE_STORAGE = Object.freeze({ getBucket: async () => ({ data: { public: false }, error: null }),
  from: () => ({ list: async () => ({ data: [], error: null }), download: async () => ({ data: null, error: { message: "absent" } }) }) });

const db = await startDisposablePostgres("cs6-verdicts", { dataTmpfsMb: 64, image: "postgres:17" });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const refusal = async (promise) => promise.then(() => null, (error) => error);
async function asRole(role, fn) {
  const client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  try { await client.query(`SET ROLE ${role}`); return await fn(client); } finally { await client.end(); }
}

try {
  await db.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    CREATE TABLE public.rora (id bigint PRIMARY KEY); INSERT INTO rora VALUES (7), (8), (9);`);

  await check("prerequisite: without the CHILD-SAFETY-L1 evidence and pending tables, 16 refuses and creates nothing", async () => {
    const err = await refusal(db.query(m16));
    assert.match(String(err?.message), /known_content_verdicts prerequisite missing/);
    assert.equal((await one("SELECT to_regclass('public.known_content_clearances') t")).t, null);
  });

  // The columns 16 reads, as CHILD-SAFETY-L1 01 and 04 define them.
  await db.query(`CREATE TABLE public.child_safety_known_content_evidence (evidence_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      vendor_test boolean NOT NULL DEFAULT false, content_sha256 text NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'));
    CREATE TABLE public.child_safety_known_content_pending (evidence_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      vendor_test boolean NOT NULL, operation jsonb NOT NULL);
    CREATE FUNCTION public.known_content_evidence_store_ready_v1() RETURNS boolean LANGUAGE sql AS 'SELECT true';
    GRANT EXECUTE ON FUNCTION public.known_content_evidence_store_ready_v1() TO service_role;`);

  await check("apply: 16 applies and re-applies (idempotent); the partial index covers non-test evidence only", async () => {
    await db.query(m16);
    await db.query(m16);
    const idx = await one(`SELECT pg_get_indexdef(indexrelid) d FROM pg_index WHERE indexrelid = 'public.child_safety_known_content_evidence_content_idx'::regclass`);
    assert.match(idx.d, /\(content_sha256\) WHERE \(NOT vendor_test\)/);
  });

  await check("grants: anon/authenticated call nothing; service_role calls the three functions but cannot read or write the table", async () => {
    for (const role of ["anon", "authenticated"]) {
      await asRole(role, async (c) => {
        assert.equal((await refusal(c.query(`SELECT known_content_prior_match_v1('${hex(1)}')`)))?.code, "42501");
        assert.equal((await refusal(c.query(`SELECT * FROM known_content_clearances_v1(7, ARRAY['${hex(1)}'], 'v1:x', 60)`)))?.code, "42501");
        assert.equal((await refusal(c.query(`SELECT record_known_content_clearances_v1(7, ARRAY['${hex(1)}'], 'v1:x')`)))?.code, "42501");
        assert.equal((await refusal(c.query(`SELECT * FROM known_content_prior_matches_v1(ARRAY['${hex(1)}'])`)))?.code, "42501");
        assert.equal((await refusal(c.query(`SELECT index_known_content_matched_digests_v1(gen_random_uuid(), ARRAY['${hex(1)}'])`)))?.code, "42501");
      });
    }
    await asRole("service_role", async (c) => {
      assert.equal((await c.query(`SELECT known_content_prior_match_v1('${hex(1)}') m`)).rows[0].m, false);
      assert.equal((await refusal(c.query("SELECT 1 FROM known_content_clearances")))?.code, "42501");
      assert.equal((await refusal(c.query("SELECT 1 FROM known_content_matched_digests")))?.code, "42501");
      assert.equal((await refusal(c.query(`INSERT INTO known_content_clearances (owner_user_id, sha256, matchers) VALUES (7, '${hex(1)}', 'v1:x')`)))?.code, "42501");
    });
  });

  await check("prior match: a sealed evidence row or a match still pending in the fallback counts; a vendor test image never does; a malformed digest is refused", async () => {
    await db.query(`INSERT INTO child_safety_known_content_evidence (content_sha256) VALUES ('${hex(0xa1)}');
      INSERT INTO child_safety_known_content_evidence (content_sha256, vendor_test) VALUES ('${hex(0xa2)}', true);
      INSERT INTO child_safety_known_content_pending (vendor_test, operation) VALUES (false, '{"p_evidence":{"contentSha256":"${hex(0xa3)}"}}'),
                                                                                    (true, '{"p_evidence":{"contentSha256":"${hex(0xa4)}"}}');`);
    const prior = async (d) => (await one("SELECT known_content_prior_match_v1($1) m", [d])).m;
    assert.equal(await prior(hex(0xa1)), true);
    assert.equal(await prior(hex(0xa2)), false);
    assert.equal(await prior(hex(0xa3)), true);
    assert.equal(await prior(hex(0xa4)), false);
    assert.equal(await prior(hex(0xa5)), false);
    assert.match(String((await refusal(db.query("SELECT known_content_prior_match_v1('nope')")))?.message), /known_content_digest_invalid/);
  });

  await check("clearances: same owner, same matcher set, bounded age (at most 7 days), never a known match; recording refreshes the time and prunes old rows", async () => {
    const got = async (owner, digests, matchers = "v1:arachnid_shield", age = 86400) =>
      (await db.query("SELECT known_content_clearances_v1($1, $2::text[], $3, $4) d", [owner, digests, matchers, age])).rows.map((r) => r.d).sort();
    assert.equal((await one("SELECT record_known_content_clearances_v1(7, $1::text[], 'v1:arachnid_shield') n", [[hex(1), hex(2), hex(2)]])).n, 2);
    assert.deepEqual(await got(7, [hex(1), hex(2), hex(3)]), [hex(1), hex(2)]);
    assert.deepEqual(await got(8, [hex(1)]), [], "another owner");
    assert.deepEqual(await got(7, [hex(1)], "v1:arachnid_shield,photodna"), [], "another matcher set");
    await db.query("UPDATE known_content_clearances SET cleared_at = clock_timestamp() - interval '2 days' WHERE sha256 = $1", [hex(1)]);
    assert.deepEqual(await got(7, [hex(1)]), [], "older than the asked age");
    assert.deepEqual(await got(7, [hex(1)], "v1:arachnid_shield", 999999999), [hex(1)], "the age is capped at 7 days, not unbounded");
    await db.query("UPDATE known_content_clearances SET cleared_at = clock_timestamp() - interval '8 days' WHERE sha256 = $1", [hex(1)]);
    assert.deepEqual(await got(7, [hex(1)], "v1:arachnid_shield", 999999999), []);
    await db.query("SELECT record_known_content_clearances_v1(7, $1::text[], 'v1:arachnid_shield')", [[hex(2)]]);
    assert.equal(Number((await one("SELECT count(*) n FROM known_content_clearances WHERE sha256 = $1", [hex(1)])).n), 0, "pruned after 7 days");
    // A clearance is void as soon as the same bytes are a known match.
    await db.query(`INSERT INTO child_safety_known_content_evidence (content_sha256) VALUES ('${hex(2)}')`);
    assert.deepEqual(await got(7, [hex(2)]), []);
    for (const bad of [[["nope"]], [Array.from({ length: 201 }, (_, i) => hex(i + 10))]]) {
      assert.match(String((await refusal(db.query("SELECT record_known_content_clearances_v1(7, $1::text[], 'v1:x')", bad)))?.message), /known_content_clearance_invalid/);
    }
    assert.match(String((await refusal(db.query("SELECT record_known_content_clearances_v1(7, $1::text[], 'V1 BAD')", [[hex(3)]])))?.message), /known_content_clearance_invalid/);
  });

  await check("the REAL stage as service_role: a repeat upload by the same owner asks no matcher; a prior match is blocked unasked and handled", async () => {
    const service = new pg.Client({ connectionString: db.connectionString });
    await service.connect();
    try {
      await service.query("SET ROLE service_role");
      const rest = createPgRestSubset(service);
      const client = { rpc: (name, args) => rest.rpc(name, args), storage: EMPTY_EVIDENCE_STORAGE };
      const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
      const env = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
      const asked = [], handled = [];
      const matcher = { id: "arachnid_shield", enabled: true, match: async (bytes) => { asked.push(sha(bytes)); return { status: MATCH_STATUS.NO_MATCH, provider: "arachnid_shield", matchRef: null }; } };
      const stage = createKnownContentStage({ env, db: client, log: { warn() {}, error() {}, info() {} }, registry: { enabled: [matcher], all: [matcher], describe: () => [] },
        handleMatch: async (args) => { handled.push(args); }, health: createKnownContentHealth({ env, send: async () => ({ sent: true }) }) });
      const img = await files.square({ r: 30, g: 140, b: 90 });
      await stage.admit({ bytes: img, mime: "image/jpeg", mediaClass: "image", uploaderUserId: 9 });
      const again = await stage.admit({ bytes: img, mime: "image/jpeg", mediaClass: "image", uploaderUserId: 9 });
      assert.deepEqual(asked, [sha(img)]);
      assert.equal(again.reused, 1);
      assert.equal(Number((await one("SELECT count(*) n FROM known_content_clearances WHERE owner_user_id = 9 AND sha256 = $1 AND matchers = 'v1:arachnid_shield'", [sha(img)])).n), 1);
      await db.query("INSERT INTO child_safety_known_content_evidence (content_sha256) VALUES ($1)", [sha(img)]);
      await assert.rejects(stage.admit({ bytes: img, mime: "image/jpeg", mediaClass: "image", uploaderUserId: 8 }), (e) => e.knownContent === "blocked");
      assert.deepEqual(asked, [sha(img)], "the matcher is not asked for a known match");
      assert.equal(handled.length, 1); assert.equal(handled[0].uploaderUserId, 8); assert.equal(handled[0].context.priorMatch, true);
    } finally {
      await service.end();
    }
  });

  await check("review R3: a match found on a PART voids every clearance of those bytes, for any owner and any forward; sealed or still pending; never a vendor test", async () => {
    // The index function: only for a recorded match; vendor_test is the evidence row's own; idempotent.
    const index = (id, digests) => db.query("SELECT index_known_content_matched_digests_v1($1::uuid, $2::text[]) n", [id, digests]);
    assert.match(String((await refusal(index("00000000-0000-4000-8000-0000000000ff", [hex(0xc1)])))?.message), /known_content_evidence_not_recorded/);
    const real = (await one(`INSERT INTO child_safety_known_content_evidence (content_sha256) VALUES ('${hex(0xc0)}') RETURNING evidence_id::text id`)).id;
    const test = (await one(`INSERT INTO child_safety_known_content_evidence (content_sha256, vendor_test) VALUES ('${hex(0xd0)}', true) RETURNING evidence_id::text id`)).id;
    assert.match(String((await refusal(index(real, ["nope"])))?.message), /known_content_digest_invalid/);
    assert.equal((await index(real, [hex(0xc1), hex(0xc1)])).rows[0].n, 1);
    assert.equal((await index(real, [hex(0xc1)])).rows[0].n, 1, "idempotent");
    await index(test, [hex(0xd1)]);
    await db.query(`INSERT INTO child_safety_known_content_pending (vendor_test, operation) VALUES
      (false, '{"p_evidence":{"contentSha256":"${hex(0xe0)}","matchedSha256s":["${hex(0xe1)}"]}}'),
      (false, '{"p_evidence":{"contentSha256":"${hex(0xe2)}","matchedSha256s":"${hex(0xe3)}"}}')`);
    const prior = async (d) => (await one("SELECT known_content_prior_match_v1($1) m", [d])).m;
    assert.equal(await prior(hex(0xc1)), true, "an indexed part digest of a sealed match");
    assert.equal(await prior(hex(0xd1)), false, "a vendor test match never counts");
    assert.equal(await prior(hex(0xe1)), true, "a part digest of a match still pending");
    assert.equal(await prior(hex(0xe3)), false, "a malformed (non-array) pending list is not read as a match");
    const set = (await db.query("SELECT * FROM known_content_prior_matches_v1($1::text[]) d", [[hex(0xc1), hex(0xd1), hex(0xe1), hex(0xf1)]])).rows.map((r) => r.d).sort();
    assert.deepEqual(set, [hex(0xc1), hex(0xe1)].sort());

    // The reviewer's scenario through the REAL stage as service_role: owner 9 clears an image; owner 8's container
    // matches on that image as a PART (mocked match); owner 9's re-upload and a forward of it are blocked unasked.
    const service = new pg.Client({ connectionString: db.connectionString });
    await service.connect();
    try {
      await service.query("SET ROLE service_role");
      const rest = createPgRestSubset(service);
      const client = { rpc: (name, args) => rest.rpc(name, args), storage: EMPTY_EVIDENCE_STORAGE };
      const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
      const env = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
      const img = await files.square({ r: 20, g: 160, b: 60 });
      const container = Buffer.from("[sweep-test] container fixture");
      const asked = [], handled = [];
      let matchNow = false;
      const matcher = { id: "arachnid_shield", enabled: true, match: async (bytes) => {
        asked.push(sha(bytes));
        return matchNow && sha(bytes) === sha(img)
          ? { status: MATCH_STATUS.MATCH, provider: "arachnid_shield", matchRef: { classification: "fixture-mock" } }
          : { status: MATCH_STATUS.NO_MATCH, provider: "arachnid_shield", matchRef: null };
      } };
      // The handler stand-in does exactly what the real one does at its step 4 (record, then index the parts).
      const handleMatch = async (args) => {
        handled.push(args);
        const id = (await one("INSERT INTO child_safety_known_content_evidence (content_sha256) VALUES ($1) RETURNING evidence_id::text id", [sha(args.bytes)])).id;
        if (args.matchedSha256s?.length) {
          const r = await rest.rpc("index_known_content_matched_digests_v1", { p_evidence_id: id, p_sha256s: args.matchedSha256s });
          assert.equal(r.error, null);
        }
      };
      const stage = createKnownContentStage({ env, db: client, log: { warn() {}, error() {}, info() {} }, registry: { enabled: [matcher], all: [matcher], describe: () => [] },
        handleMatch, health: createKnownContentHealth({ env, send: async () => ({ sent: true }) }),
        extractParts: async () => ({ outcome: "parts", parts: [{ bytes: img, mime: "image/jpeg", kind: "pdf_image", index: 0 }] }) });
      await stage.admit({ bytes: img, mime: "image/jpeg", mediaClass: "image", uploaderUserId: 9 });
      assert.deepEqual(asked, [sha(img)]);
      matchNow = true;
      await assert.rejects(stage.admit({ bytes: container, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 8 }), (e) => e.knownContent === "blocked");
      assert.deepEqual(handled[0].matchedSha256s, [sha(img)], "the matched part's server digest goes to match handling");
      assert.equal(sha(handled[0].bytes), sha(container), "the evidence is the whole original");
      const before = asked.length;
      await assert.rejects(stage.admit({ bytes: img, mime: "image/jpeg", mediaClass: "image", uploaderUserId: 9 }), (e) => e.knownContent === "blocked");
      await assert.rejects(stage.admit({ bytes: img, mime: "image/jpeg", mediaClass: "image", uploaderUserId: 7, reuseFrom: { ownerId: 9 } }), (e) => e.knownContent === "blocked");
      assert.equal(asked.length, before, "no matcher is asked for known bytes");
      assert.equal(handled.length, 3); assert.equal(handled[1].context.priorMatch, true);
      assert.equal((await rest.rpc("known_content_clearances_v1", { p_owner: 9, p_sha256s: [sha(img)], p_matchers: "v1:arachnid_shield", p_max_age_seconds: 86400 })).data.length, 0,
        "the earlier clearance is void");
      // The same bytes as a part of another upload are blocked too (prior match by part digest).
      await assert.rejects(stage.admit({ bytes: Buffer.from("[sweep-test] another container"), mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 }), (e) => e.knownContent === "blocked");
      assert.deepEqual(handled[3].matchedSha256s, [sha(img)]);
      assert.equal(handled[3].context.part.kind, "pdf_image");
      assert.equal(asked.length, before);
    } finally {
      await service.end();
    }
  });

  await check("deletion: removing the owner removes their clearances (rora ON DELETE CASCADE, classified in the deletion manifest)", async () => {
    await db.query("SELECT record_known_content_clearances_v1(8, $1::text[], 'v1:arachnid_shield')", [[hex(0x88)]]);
    await db.query("DELETE FROM rora WHERE id = 8");
    assert.equal(Number((await one("SELECT count(*) n FROM known_content_clearances WHERE owner_user_id = 8")).n), 0);
  });

  await check("rollback: drops what 16 created except the matched-digest index (kept, renamed aside; a second rollback merges into it); the evidence is untouched", async () => {
    const before = Number((await one("SELECT count(*) n FROM child_safety_known_content_evidence")).n);
    await db.query(m16Rollback);
    assert.equal((await one("SELECT to_regclass('public.known_content_clearances') t")).t, null);
    assert.equal((await one("SELECT to_regprocedure('public.known_content_prior_match_v1(text)') f")).f, null);
    assert.equal((await one("SELECT to_regclass('public.child_safety_known_content_evidence_content_idx') i")).i, null);
    assert.equal(Number((await one("SELECT count(*) n FROM child_safety_known_content_evidence")).n), before);
    assert.equal((await one("SELECT to_regclass('public.known_content_matched_digests') t")).t, null);
    const kept = Number((await one("SELECT count(*) n FROM known_content_matched_digests_rolled_back")).n);
    assert.ok(kept >= 2, "the matched-digest index is kept, renamed aside");
    await db.query(m16);
    const id = (await one("SELECT evidence_id::text id FROM child_safety_known_content_evidence ORDER BY content_sha256 LIMIT 1")).id;
    await db.query("SELECT index_known_content_matched_digests_v1($1::uuid, $2::text[])", [id, [hex(0xc9)]]);
    await db.query(m16Rollback);
    assert.equal(Number((await one("SELECT count(*) n FROM known_content_matched_digests_rolled_back")).n), kept + 1, "a second rollback moves its rows into the kept copy");
    await db.query(m16);
  });

  process.stdout.write(`${checks}/${checks} checks passed\n`);
} finally {
  await db.stop();
}
