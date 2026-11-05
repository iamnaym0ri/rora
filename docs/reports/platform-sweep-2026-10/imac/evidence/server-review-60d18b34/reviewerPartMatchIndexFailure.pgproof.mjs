// Reviewer boundary: only the index INSERT faults (SQLSTATE 57014); all cache RPCs are healthy before the repeat. Bucket I/O and match-record persistence are local stubs; SQL index/cache and stage/handler are candidate code.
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
      });
    }
    await asRole("service_role", async (c) => {
      assert.equal((await c.query(`SELECT known_content_prior_match_v1('${hex(1)}') m`)).rows[0].m, false);
      assert.equal((await refusal(c.query("SELECT 1 FROM known_content_clearances")))?.code, "42501");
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
      const client = { rpc: (name, args) => rest.rpc(name, args), storage: { getBucket: async () => ({ data: { public: false }, error: null }), /* ADAPTED (server, 31 Oct, R3-A): reuse now reads the evidence bucket pending folder; empty here */ from: () => ({ list: async () => ({ data: [], error: null }), download: async () => ({ data: null, error: { message: "absent" } }) }) } };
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


  await check("REPRO R3: one database index-write failure leaves a bucket-only match invisible to healthy cache reads", async () => {
    const service = new pg.Client({ connectionString: db.connectionString }); await service.connect();
    try {
      await service.query("SET ROLE service_role");
      const rest=createPgRestSubset(service), payloads=[], asked=[], handlerResults=[], stored=new Map();
      const client={rpc:async(name,args)=>{
        if(name==='record_known_content_match_v1') {
          payloads.push(args);
          /* ADAPTED (server, 31 Oct): the stub stores the evidence id, as the production writer record_known_content_match_v1 does */ await db.query('INSERT INTO child_safety_known_content_evidence (evidence_id, content_sha256) VALUES ($1, $2)',[args.p_evidence_id, args.p_evidence.contentSha256]);
          return {data:[{case_reference:'fixture-case',suspended:true}],error:null};
        }
        if(name==='revoke_user_sessions')return {data:true,error:null};
        if(name==='claim_known_content_alerts_v1')return {data:[],error:null};
        return rest.rpc(name,args);
      },storage:{getBucket:async()=>({data:{public:false},error:null}),from:()=>({upload:async(key,bytes)=>{stored.set(key,bytes);return {data:{},error:null};},remove:async(keys)=>{for(const key of keys)stored.delete(key);return {data:{},error:null};}, /* ADAPTED (server, 31 Oct, R3-A): Storage list/download over the same map (one folder level) */ list:async(prefix)=>({data:[...stored.keys()].filter(k=>k.startsWith(prefix+"/")).map(k=>k.slice(prefix.length+1)).filter(n=>!n.includes("/")).map(name=>({name})),error:null}), download:async(key)=>(stored.has(key)?{data:new Blob([stored.get(key)]),error:null}:{data:null,error:{message:"not found"}})})}};
      const {publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:3072});
      const env={RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY:publicKey.export({type:'spki',format:'pem'}),RORA_CHILD_SAFETY_ALERT_EMAIL:'fixture@example.invalid'};
      const log={warn(){},error(){},info(){}};
      const {createMatchHandler}=await import('../mediaArch/knownContent/matchHandling.js');
      const handler=createMatchHandler({env,db:client,log,reporter:null,endStreams(){},send:async()=>({sent:true})});
      const image=await files.square({r:42,g:185,b:92});
      const pdf=Buffer.from('%PDF-1.7\n% benign container fixture: parts extraction is injected\n%%EOF');
      let matching=false;
      const matcher={id:'arachnid_shield',enabled:true,match:async(b)=>{
        asked.push(sha(b));
        return {status:matching?MATCH_STATUS.MATCH:MATCH_STATUS.NO_MATCH,provider:'arachnid_shield',matchRef:matching?{classification:'mock-match',scannedSha256:sha(b)}:null};
      }};
      const stage=createKnownContentStage({env,db:client,log,handleMatch:async(args)=>{const result=await handler(args);handlerResults.push(result);return result;},
        registry:{enabled:[matcher],all:[matcher],describe:()=>[]},health:createKnownContentHealth({env,send:async()=>({sent:true})}),
        extractParts:async()=>({outcome:'parts',parts:[{bytes:image,mime:'image/jpeg',kind:'pdf_image',index:0}]})});
      await stage.admit({bytes:image,mime:'image/jpeg',mediaClass:'image',uploaderUserId:9});
      await db.query(`CREATE FUNCTION public.reviewer_reject_index() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION USING ERRCODE='57014',MESSAGE='fixture index statement cancelled'; END $$;
        CREATE TRIGGER reviewer_index_failure BEFORE INSERT ON public.known_content_matched_digests FOR EACH ROW EXECUTE FUNCTION public.reviewer_reject_index();`);
      matching=true;
      await assert.rejects(stage.admit({bytes:pdf,mime:'application/pdf',mediaClass:'document',uploaderUserId:8}),e=>e.knownContent==='blocked');
      assert.equal(payloads.length,1);
      assert.equal(handlerResults[0].steps.durable,'bucket');
      assert.equal(handlerResults[0].steps.recorded,true);
      assert.equal(handlerResults[0].steps.indexed,false);
      assert.ok([...stored.keys()].some(k=>k.endsWith('.json')));
      assert.equal(payloads[0].p_match.scannedSha256,sha(image));
      assert.equal(payloads[0].p_evidence.contentSha256,sha(pdf));
      await db.query('DROP TRIGGER reviewer_index_failure ON public.known_content_matched_digests; DROP FUNCTION public.reviewer_reject_index()');
      assert.equal((await one('SELECT count(*)::int n FROM child_safety_known_content_pending')).n, 2, 'only the two unrelated base fixtures; no DB pending record created for this bucket-backed match');
      const calls=asked.length;
      const admitted=await stage.admit({bytes:image,mime:'image/jpeg',mediaClass:'image',uploaderUserId:9});
      assert.equal(admitted.reused,1);
      assert.equal(asked.length,calls,'cached part is admitted without consulting the now-matching provider');
      assert.equal(payloads.length,1,'no match handling for the repeat image upload');
      process.stdout.write(JSON.stringify({reproduced:true,partMatched:true,wholeFileRecorded:true,priorPartMatch:(await one('SELECT known_content_prior_match_v1($1) m',[sha(image)])).m,repeatAdmitted:true,reused:admitted.reused,indexFailure:'57014',databaseHealthyBeforeRepeat:true,durable:handlerResults[0].steps.durable,indexed:handlerResults[0].steps.indexed,recorded:handlerResults[0].steps.recorded})+'\n');
    } finally {await service.end();}
  });

  await check("deletion: removing the owner removes their clearances (rora ON DELETE CASCADE, classified in the deletion manifest)", async () => {
    await db.query("SELECT record_known_content_clearances_v1(8, $1::text[], 'v1:arachnid_shield')", [[hex(0x88)]]);
    await db.query("DELETE FROM rora WHERE id = 8");
    assert.equal(Number((await one("SELECT count(*) n FROM known_content_clearances WHERE owner_user_id = 8")).n), 0);
  });

  await check("rollback: drops exactly what 16 created; the evidence is untouched", async () => {
    const before = Number((await one("SELECT count(*) n FROM child_safety_known_content_evidence")).n);
    await db.query(m16Rollback);
    assert.equal((await one("SELECT to_regclass('public.known_content_clearances') t")).t, null);
    assert.equal((await one("SELECT to_regprocedure('public.known_content_prior_match_v1(text)') f")).f, null);
    assert.equal((await one("SELECT to_regclass('public.child_safety_known_content_evidence_content_idx') i")).i, null);
    assert.equal(Number((await one("SELECT count(*) n FROM child_safety_known_content_evidence")).n), before);
    await db.query(m16);
  });

  process.stdout.write(`${checks}/${checks} checks passed\n`);
} finally {
  await db.stop();
}
