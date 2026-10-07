// MEDIA SAFETY M02.2 — DISPOSABLE STORAGE PROOF (QuickTime boundary)
// ============================================================================
// Runs the real `stageMediaUpload` code path against a real supabase
// storage-api (supabase/storage-api:v1.60.4) on a disposable Postgres, with a
// private bucket whose allowlist is production's {image/*, video/mp4,
// video/webm}. It proves, with the provider's own answer:
//   1. a QuickTime upload is refused by storage — the exact response is
//      captured (HTTP status, statusCode, error, message);
//   2. stageMediaUpload maps that refusal to 400 unsupported_media_type with
//      source "storage" (permanent; not a 500, not a retryable 503);
//   3. with video/quicktime added to the allowlist, the same path succeeds and
//      the stored bytes are exactly the staged bytes.
// The media registry RPCs (reserve/finish) are served by an in-memory stand-in
// that checks the object really exists in storage; only storage is under test.
//
//   REDIS_URL= node tests/msgMediaSafetyStorage.dockerproof.mjs [--write-fixture]
//
// Nothing here touches production. Keys are generated per run, never printed,
// and destroyed with the containers.
import { execFileSync } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";

process.env.SUPABASE_URL ||= "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic-no-network";
const { StorageClient } = await import("@supabase/storage-js");
const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");

const docker = (args, input) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], input, maxBuffer: 16 << 20 });
const b64 = (value) => Buffer.from(value).toString("base64url");
const jwt = (payload, secret) => {
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" })), body = b64(JSON.stringify(payload));
  return `${head}.${body}.${createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url")}`;
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const ipOf = (name, network) => JSON.parse(docker(["inspect", name]))[0].NetworkSettings.Networks[network].IPAddress;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A minimal, structurally valid ISO-BMFF QuickTime file (ftyp 'qt  ' + moov + mdat). */
export function quickTimeFixture() {
  const box = (type, body) => { const head = Buffer.alloc(8); head.writeUInt32BE(8 + body.length); head.write(type, 4, "ascii"); return Buffer.concat([head, body]); };
  const ftyp = box("ftyp", Buffer.concat([Buffer.from("qt  "), Buffer.from([0, 0, 2, 0]), Buffer.from("qt  ")]));
  const moov = box("moov", box("mvhd", Buffer.alloc(100)));
  const mdat = box("mdat", Buffer.alloc(64, 1));
  return Buffer.concat([ftyp, moov, mdat]);
}

async function up() {
  const network = `rora-msgproof-${process.pid}-${Date.now().toString(36)}`;
  const db = `${network}-db`, storage = `${network}-storage`;
  const created = [];
  const down = () => {
    for (const name of created.reverse()) { try { docker(["rm", "-f", name]); } catch { /* gone */ } }
    try { docker(["network", "rm", network]); } catch { /* gone */ }
  };
  docker(["network", "create", "--internal", network]);
  try {
    const password = randomBytes(18).toString("base64url");
    docker(["run", "-d", "--name", db, "--network", network, "--label", "rora.restore=quarantine", "--memory=1024m",
      "-e", `POSTGRES_PASSWORD=${password}`, "public.ecr.aws/supabase/postgres:17.6.1.165"]); created.push(db);
    let ready = false;
    for (let i = 0; i < 120 && !ready; i += 1) {
      try { docker(["exec", db, "pg_isready", "-U", "postgres", "-h", "localhost"]); ready = true; } catch { await sleep(500); }
    }
    if (!ready) throw new Error("disposable postgres not ready");
    await sleep(2500); // init scripts finish after the first ready answer
    // storage-api runs as supabase_storage_admin and owns its schema (see the
    // Phase 7.5 proof environment): password, schema and object ownership.
    docker(["exec", "-i", db, "psql", "-X", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q"], `
      ALTER ROLE supabase_storage_admin WITH LOGIN PASSWORD '${password}';
      ALTER SCHEMA storage OWNER TO supabase_storage_admin;
      DO $$ DECLARE r record; BEGIN
        FOR r IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='storage' AND c.relkind IN ('r','v','S','p') LOOP
          EXECUTE format('ALTER TABLE storage.%I OWNER TO supabase_storage_admin', r.relname); END LOOP;
        FOR r IN SELECT p.oid::regprocedure AS f FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='storage' LOOP
          EXECUTE format('ALTER FUNCTION %s OWNER TO supabase_storage_admin', r.f); END LOOP;
      END $$;`);
    const secret = randomBytes(48).toString("base64url"), now = Math.floor(Date.now() / 1000);
    const serviceKey = jwt({ role: "service_role", iss: "msg-proof", iat: now, exp: now + 3600 }, secret);
    const anonKey = jwt({ role: "anon", iss: "msg-proof", iat: now, exp: now + 3600 }, secret);
    docker(["run", "-d", "--name", storage, "--network", network, "--label", "rora.restore=quarantine", "--memory=768m",
      "--tmpfs", "/var/lib/storage:rw,size=128m,mode=0700",
      "-e", `DATABASE_URL=postgres://supabase_storage_admin:${password}@${ipOf(db, network)}:5432/postgres?options=-csearch_path%3Dstorage%2Cpublic`,
      "-e", `ANON_KEY=${anonKey}`, "-e", `SERVICE_KEY=${serviceKey}`, "-e", `AUTH_JWT_SECRET=${secret}`, "-e", `PGRST_JWT_SECRET=${secret}`,
      "-e", "STORAGE_BACKEND=file", "-e", "FILE_STORAGE_BACKEND_PATH=/var/lib/storage", "-e", "GLOBAL_S3_BUCKET=proof",
      "-e", "TENANT_ID=proof", "-e", "REGION=proof", "-e", "FILE_SIZE_LIMIT=52428800", "-e", "ENABLE_IMAGE_TRANSFORMATION=false",
      "-e", "POSTGREST_URL=http://127.0.0.1:1", "-e", "STORAGE_PUBLIC_URL=http://storage.invalid",
      "supabase/storage-api:v1.60.4"]); created.push(storage);
    const url = `http://${ipOf(storage, network)}:5000`;
    for (let i = 0; i < 120; i += 1) {
      try { if ((await fetch(`${url}/status`, { signal: AbortSignal.timeout(2000) })).status === 200) return { url, serviceKey, down }; } catch { /* starting */ }
      await sleep(500);
    }
    throw new Error("storage-api not ready");
  } catch (error) {
    down();
    throw error;
  }
}

/** The registry RPCs, in memory, keyed like reserve_media_upload_v1; finish checks storage. */
function registryStandIn(storage, bucket) {
  const stages = new Map();
  return {
    storage,
    async rpc(name, args) {
      if (name === "reserve_media_upload_v1") {
        let stage = stages.get(args.p_request_key);
        if (stage && (stage.sha256 !== args.p_sha256 || stage.mime !== args.p_mime)) return { data: null, error: { message: "media_upload_key_conflict" } };
        if (!stage) {
          stage = { id: `stage-${stages.size + 1}`, object_id: `object-${stages.size + 1}`, object_key: args.p_key, status: "reserved", sha256: args.p_sha256, mime: args.p_mime };
          stages.set(args.p_request_key, stage);
        }
        return { data: { ...stage }, error: null };
      }
      if (name === "finish_media_upload_v1") {
        const stage = [...stages.values()].find((s) => s.id === args.p_id);
        const { data } = await storage.from(bucket).download(stage.object_key);
        if (!data) return { error: { message: "media_upload_bytes_missing" } };
        stage.status = "stored";
        return { error: null };
      }
      throw new Error(`unexpected rpc ${name}`);
    },
  };
}

export async function runStorageProof() {
  const env = await up();
  const evidence = {
    proof: "msgMediaSafety storage QuickTime boundary",
    image: "supabase/storage-api:v1.60.4",
    database: "public.ecr.aws/supabase/postgres:17.6.1.165 (disposable, internal network)",
    ranAt: new Date().toISOString(),
    bucket: { id: "rora-media", public: false, allowed_mime_types_initial: ["image/*", "video/mp4", "video/webm"] },
    fixture: null, raw: null, supabaseJsError: null, mapped: null, afterAllowlist: null,
  };
  try {
    const headers = { Authorization: `Bearer ${env.serviceKey}`, apikey: env.serviceKey };
    const storage = new StorageClient(env.url, headers);
    const created = await storage.createBucket("rora-media", { public: false, allowedMimeTypes: evidence.bucket.allowed_mime_types_initial });
    assert.equal(created.error, null, "bucket created");
    const bytes = quickTimeFixture();
    evidence.fixture = { mime: "video/quicktime", bytes: bytes.length, sha256: sha256(bytes), signature: "ftyp 'qt  ' + moov + mdat" };

    // 1. The provider's exact answer (raw HTTP), before any client library.
    const raw = await fetch(`${env.url}/object/rora-media/proof/raw-probe.mov`, {
      method: "POST", headers: { ...headers, "Content-Type": "video/quicktime" }, body: bytes,
    });
    evidence.raw = { httpStatus: raw.status, body: await raw.json() };

    // 2. The real staging path, pointed at this storage.
    const client = registryStandIn(storage, "rora-media");
    const file = () => ({ buffer: Buffer.from(bytes), mimetype: "video/quicktime", originalname: "clip.mov" });
    let refusal = null;
    try {
      await stageMediaUpload({ file: file(), bucket: "rora-media", folder: "main/messages/2/28", ownerId: 28, requestKey: "proof-op:0" }, client);
    } catch (error) {
      refusal = error;
    }
    assert.ok(refusal, "storage refused the QuickTime upload");
    evidence.supabaseJsError = { name: refusal.cause?.name, status: refusal.cause?.status, statusCode: refusal.cause?.statusCode, message: refusal.cause?.message };
    evidence.mapped = { code: refusal.code, status: refusal.status, source: refusal.source, storageStatus: refusal.storageStatus, storageStatusCode: refusal.storageStatusCode };
    assert.equal(refusal.code, "unsupported_media_type");
    assert.equal(refusal.status, 400);
    assert.equal(refusal.source, "storage");
    assert.equal(evidence.raw.body.statusCode, "415");

    // 3. The allowlist change that ships with admission: QuickTime now stores.
    const updated = await storage.updateBucket("rora-media", { public: false, allowedMimeTypes: ["image/*", "video/mp4", "video/webm", "video/quicktime"] });
    assert.equal(updated.error, null, "allowlist updated");
    const staged = await stageMediaUpload({ file: file(), bucket: "rora-media", folder: "main/messages/2/28", ownerId: 28, requestKey: "proof-op-2:0" }, client);
    const { data: stored } = await storage.from("rora-media").download(staged.objectKey);
    const storedBytes = Buffer.from(await stored.arrayBuffer());
    evidence.afterAllowlist = {
      allowed_mime_types: ["image/*", "video/mp4", "video/webm", "video/quicktime"],
      result: { mime: staged.mime, mediaClass: staged.mediaClass, bytes: staged.bytes, sha256Matches: sha256(storedBytes) === staged.sha256 && staged.sha256 === evidence.fixture.sha256 },
    };
    assert.equal(staged.mime, "video/quicktime");
    assert.equal(staged.mediaClass, "video");
    assert.equal(evidence.afterAllowlist.result.sha256Matches, true);
    return evidence;
  } finally {
    env.down();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const evidence = await runStorageProof();
  const text = JSON.stringify(evidence, null, 2) + "\n";
  if (/eyJ[A-Za-z0-9_-]{10,}/.test(text)) throw new Error("evidence must not contain a key");
  if (process.argv.includes("--write-fixture")) {
    writeFileSync(new URL("./fixtures/msgMediaSafety-storage-quicktime-proof.json", import.meta.url), text);
  }
  process.stdout.write(text);
  process.stdout.write("msgMediaSafety storage proof: PASS (QuickTime refused by storage → 400 unsupported_media_type source:storage; allowed → stored, digest verified)\n");
}
