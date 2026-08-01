import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const MIGRATION = new URL("../scripts/sql/2026-08-01_design_studio_binding_lifecycle_authority.sql", import.meta.url);
const HASH_A = "sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c";
const HASH_B = `sha256:${"b".repeat(64)}`;
const INSTANCE_A = "11111111-1111-4111-8111-111111111111";
const INSTANCE_B = "22222222-2222-4222-8222-222222222222";
const INSTANCE_C = "33333333-3333-4333-8333-333333333333";
const INSTANCE_D = "44444444-4444-4444-8444-444444444444";

const BINDING_A = {
  archetypeKey: "chat_community",
  recipeKey: "channel_hub",
  recipeVersion: 1,
  contractSchemaVersion: "1.3.0",
  presentationCapabilityVersion: "1.1.0",
  contractHash: HASH_A,
};
const BINDING_B = { ...BINDING_A, contractHash: HASH_B };
const CALL_SQL = `SELECT * FROM public.apply_design_studio_binding_lifecycle(
  $1::bigint, $2::uuid, $3::text, $4::text, $5::text,
  $6::jsonb, $7::text, $8::text, $9::text
)`;

let passed = 0;
let failed = 0;
const failures = [];

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.message || error}\n`);
  }
}

function bindingArgs({
  verseId,
  instanceId,
  action,
  expectedHash = null,
  nextBinding = null,
  certificationRef = null,
  releaseRef = null,
  reason = null,
  operatorId = "pg-proof-operator",
}) {
  return [
    verseId,
    instanceId,
    operatorId,
    action,
    expectedHash,
    nextBinding === null ? null : JSON.stringify(nextBinding),
    certificationRef,
    releaseRef,
    reason,
  ];
}

async function call(client, args) {
  return (await client.query(CALL_SQL, bindingArgs(args))).rows[0];
}

function pickPort() {
  return 56000 + Math.floor(Math.random() * 7000);
}

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "design-studio-binding-pg-"));
const port = pickPort();
const engine = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: false,
});

await engine.initialise();
await engine.start();
await engine.createDatabase("design_studio_binding");
const connection = {
  host: "localhost",
  port,
  user: "postgres",
  password: "postgres",
  database: "design_studio_binding",
};
const admin = new pg.Client(connection);
await admin.connect();

async function newClient(role = null) {
  const client = new pg.Client(connection);
  await client.connect();
  if (role) await client.query(`SET ROLE ${role}`);
  return client;
}

async function seed(verseId, instanceId, runtimeFlags = { sibling: { retained: true } }) {
  await admin.query(
    `INSERT INTO public.verses (verse_id, owner_user_id, is_predefined, status)
     VALUES ($1, 7, false, 'active')`,
    [verseId],
  );
  await admin.query(
    `INSERT INTO public.verse_configs (verse_id, config_authority, config)
     VALUES ($1, 'canonical', '{"schemaVersion":1}'::jsonb)`,
    [verseId],
  );
  await admin.query(
    `INSERT INTO public.verse_recipe_instances
       (id, verse_id, archetype_key, recipe_key, recipe_version, status, runtime_flags)
     VALUES ($1, $2, 'chat_community', 'channel_hub', '1', 'active', $3::jsonb)`,
    [instanceId, verseId, JSON.stringify(runtimeFlags)],
  );
}

async function flags(instanceId) {
  return (await admin.query(
    "SELECT runtime_flags FROM public.verse_recipe_instances WHERE id=$1",
    [instanceId],
  )).rows[0].runtime_flags;
}

async function auditCount(verseId, action = null) {
  return Number((await admin.query(
    `SELECT count(*)::integer n FROM public.verse_owner_audit_events
      WHERE verse_id=$1 AND ($2::text IS NULL OR action_type=$2)`,
    [verseId, action],
  )).rows[0].n);
}

try {
  await admin.query("CREATE ROLE anon NOLOGIN");
  await admin.query("CREATE ROLE authenticated NOLOGIN");
  await admin.query("CREATE ROLE service_role NOLOGIN BYPASSRLS");
  await admin.query("GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role");
  await admin.query("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role");
  await admin.query("ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated, service_role");
  await admin.query(`
    CREATE TABLE public.verses (
      verse_id bigint PRIMARY KEY,
      owner_user_id bigint,
      is_predefined boolean NOT NULL DEFAULT false,
      status text NOT NULL DEFAULT 'active'
    );
    CREATE TABLE public.verse_configs (
      verse_id bigint PRIMARY KEY REFERENCES public.verses(verse_id),
      config_authority text NOT NULL,
      config jsonb NOT NULL DEFAULT '{}'::jsonb
    );
    CREATE TABLE public.verse_recipe_instances (
      id uuid PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES public.verses(verse_id),
      archetype_key text NOT NULL,
      recipe_key text NOT NULL,
      recipe_version text NOT NULL DEFAULT '1',
      status text NOT NULL,
      runtime_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX verse_recipe_instances_one_active
      ON public.verse_recipe_instances(verse_id) WHERE status='active';
    CREATE TABLE public.verse_owner_audit_events (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      verse_id bigint NOT NULL REFERENCES public.verses(verse_id),
      actor_user_id bigint,
      actor_subaccount_id bigint,
      action_type text NOT NULL,
      target_type text,
      target_id text,
      summary text,
      before_state jsonb,
      after_state jsonb,
      impact jsonb,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      trace_id text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE public.verses ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.verse_configs ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.verse_recipe_instances ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.verse_owner_audit_events ENABLE ROW LEVEL SECURITY;
  `);

  const migrationSql = fs.readFileSync(MIGRATION, "utf8");
  await admin.query(migrationSql);

  await check("migration applies and re-applies idempotently with a fixed search_path", async () => {
    await admin.query(migrationSql);
    const row = (await admin.query(
      `SELECT p.prosecdef, p.proconfig
         FROM pg_proc p
        WHERE p.proname='apply_design_studio_binding_lifecycle'`,
    )).rows[0];
    assert.equal(row.prosecdef, true);
    assert.ok(row.proconfig.includes("search_path=pg_catalog, public"));
  });

  await check("only service_role can execute; anon/authenticated/PUBLIC cannot", async () => {
    const row = (await admin.query(`SELECT
      has_function_privilege('service_role', p.oid, 'EXECUTE') service,
      has_function_privilege('anon', p.oid, 'EXECUTE') anon,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') authenticated,
      has_function_privilege('public', p.oid, 'EXECUTE') public
      FROM pg_proc p WHERE p.proname='apply_design_studio_binding_lifecycle'`)).rows[0];
    assert.deepEqual(row, { service: true, anon: false, authenticated: false, public: false });
  });

  await seed(4201, INSTANCE_A);
  await check("authenticated-role spoofing cannot invoke the function or mutate runtime flags through RLS", async () => {
    const client = await newClient("authenticated");
    try {
      await assert.rejects(
        call(client, { verseId: 4201, instanceId: INSTANCE_A, action: "bind", expectedHash: HASH_A, nextBinding: BINDING_A }),
        (error) => error.code === "42501",
      );
      const updated = await client.query(
        `UPDATE public.verse_recipe_instances
            SET runtime_flags='{"spoofed":true}'::jsonb
          WHERE id=$1`,
        [INSTANCE_A],
      );
      assert.equal(updated.rowCount, 0);
      assert.equal((await flags(INSTANCE_A)).spoofed, undefined);
    } finally {
      await client.end();
    }
  });

  const service = await newClient("service_role");
  await check("bind writes the exact TESTING descriptor, one audit event, and preserves sibling flags", async () => {
    const row = await call(service, {
      verseId: 4201,
      instanceId: INSTANCE_A,
      action: "bind",
      expectedHash: HASH_A,
      nextBinding: BINDING_A,
    });
    assert.equal(row.lifecycle_state, "testing");
    assert.equal(row.contract_hash, HASH_A);
    assert.equal(row.replayed, false);
    const current = await flags(INSTANCE_A);
    assert.deepEqual(current.sibling, { retained: true });
    assert.deepEqual(current.designStudio.shapeContractBinding, BINDING_A);
    assert.deepEqual(Object.keys(current.designStudio).sort(), ["bindingLifecycle", "schemaVersion", "shapeContractBinding"]);
    assert.equal(current.designStudio.bindingLifecycle.state, "testing");
    assert.equal(await auditCount(4201), 1);
  });

  await check("identical bind replays without another write/audit", async () => {
    const before = await flags(INSTANCE_A);
    const row = await call(service, {
      verseId: 4201,
      instanceId: INSTANCE_A,
      action: "bind",
      expectedHash: HASH_A,
      nextBinding: BINDING_A,
    });
    assert.equal(row.replayed, true);
    assert.deepEqual(await flags(INSTANCE_A), before);
    assert.equal(await auditCount(4201), 1);
  });

  await check("seal records server time/operator and refuses ordinary sealed unbind", async () => {
    await assert.rejects(
      call(service, {
        verseId: 4201,
        instanceId: INSTANCE_A,
        action: "seal",
        expectedHash: HASH_B,
        certificationRef: "cert/pg/a",
        releaseRef: "release/a",
      }),
      (error) => error.code === "DSB05",
    );
    await call(service, {
      verseId: 4201,
      instanceId: INSTANCE_A,
      action: "seal",
      expectedHash: HASH_A,
      certificationRef: "cert/pg/a",
      releaseRef: "release/a",
    });
    const lifecycle = (await flags(INSTANCE_A)).designStudio.bindingLifecycle;
    assert.equal(lifecycle.state, "sealed");
    assert.equal(lifecycle.sealedBy, "pg-proof-operator");
    assert.equal(lifecycle.certificationRef, "cert/pg/a");
    assert.ok(Number.isFinite(Date.parse(lifecycle.sealedAt)));
    await assert.rejects(
      call(service, {
        verseId: 4201,
        instanceId: INSTANCE_A,
        action: "unbind",
        expectedHash: HASH_A,
        reason: "forbidden",
      }),
      (error) => error.code === "DSB04",
    );
    assert.equal((await flags(INSTANCE_A)).designStudio.bindingLifecycle.state, "sealed");
  });

  await check("suspend retains the seal/binding; resume restores identical sealed lineage", async () => {
    const before = structuredClone((await flags(INSTANCE_A)).designStudio);
    await call(service, {
      verseId: 4201,
      instanceId: INSTANCE_A,
      action: "suspend",
      reason: "runtime incident",
    });
    const suspended = (await flags(INSTANCE_A)).designStudio;
    assert.deepEqual(suspended.shapeContractBinding, before.shapeContractBinding);
    assert.equal(suspended.bindingLifecycle.state, "suspended");
    assert.equal(suspended.bindingLifecycle.suspensionReasonCategory, "operator_emergency");
    assert.equal(suspended.bindingLifecycle.sealedAt, before.bindingLifecycle.sealedAt);
    await call(service, { verseId: 4201, instanceId: INSTANCE_A, action: "resume" });
    const resumed = (await flags(INSTANCE_A)).designStudio;
    assert.equal(resumed.bindingLifecycle.state, "sealed");
    assert.equal(resumed.bindingLifecycle.sealedAt, before.bindingLifecycle.sealedAt);
    assert.equal(resumed.bindingLifecycle.certificationRef, before.bindingLifecycle.certificationRef);
    assert.deepEqual((await flags(INSTANCE_A)).sibling, { retained: true });
  });

  await seed(4202, INSTANCE_B);
  await call(service, {
    verseId: 4202,
    instanceId: INSTANCE_B,
    action: "bind",
    expectedHash: HASH_A,
    nextBinding: BINDING_A,
  });
  await check("concurrent changed seal contenders serialize to one winner", async () => {
    const first = await newClient("service_role");
    const second = await newClient("service_role");
    try {
      await first.query("BEGIN");
      await second.query("BEGIN");
      const winner = await call(first, {
        verseId: 4202,
        instanceId: INSTANCE_B,
        action: "seal",
        expectedHash: HASH_A,
        certificationRef: "cert/concurrent/one",
        releaseRef: "release/one",
        operatorId: "operator-one",
      });
      assert.equal(winner.replayed, false);
      const contender = call(second, {
        verseId: 4202,
        instanceId: INSTANCE_B,
        action: "seal",
        expectedHash: HASH_A,
        certificationRef: "cert/concurrent/two",
        releaseRef: "release/two",
        operatorId: "operator-two",
      });
      await first.query("COMMIT");
      await assert.rejects(contender, (error) => error.code === "DSB04");
      await second.query("ROLLBACK");
      assert.equal((await flags(INSTANCE_B)).designStudio.bindingLifecycle.certificationRef, "cert/concurrent/one");
      assert.equal(await auditCount(4202, "owner.design_studio.binding.sealed"), 1);
    } finally {
      await first.end();
      await second.end();
    }
  });

  await seed(4203, INSTANCE_C);
  await admin.query(`
    CREATE OR REPLACE FUNCTION public.fail_binding_audit_for_proof()
    RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.verse_id = 4203 THEN
        RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='injected audit failure';
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER fail_binding_audit_for_proof
      BEFORE INSERT ON public.verse_owner_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.fail_binding_audit_for_proof();
  `);
  await check("audit insertion failure rolls the recipe-instance mutation back", async () => {
    const before = await flags(INSTANCE_C);
    await assert.rejects(
      call(service, {
        verseId: 4203,
        instanceId: INSTANCE_C,
        action: "bind",
        expectedHash: HASH_A,
        nextBinding: BINDING_A,
      }),
      (error) => error.code === "23514",
    );
    assert.deepEqual(await flags(INSTANCE_C), before);
    assert.equal(await auditCount(4203), 0);
  });

  await seed(4204, INSTANCE_D);
  await call(service, {
    verseId: 4204,
    instanceId: INSTANCE_D,
    action: "bind",
    expectedHash: HASH_A,
    nextBinding: BINDING_A,
  });
  await call(service, {
    verseId: 4204,
    instanceId: INSTANCE_D,
    action: "seal",
    expectedHash: HASH_A,
    certificationRef: "cert/rotate",
    releaseRef: "release/rotate",
  });
  await check("rotation requires the old hash, preserves siblings, and returns to TESTING", async () => {
    await assert.rejects(
      call(service, {
        verseId: 4204,
        instanceId: INSTANCE_D,
        action: "rotate",
        expectedHash: HASH_B,
        nextBinding: BINDING_B,
        reason: "architecture successor",
      }),
      (error) => error.code === "DSB05",
    );
    await call(service, {
      verseId: 4204,
      instanceId: INSTANCE_D,
      action: "rotate",
      expectedHash: HASH_A,
      nextBinding: BINDING_B,
      reason: "architecture successor",
    });
    const current = await flags(INSTANCE_D);
    assert.equal(current.designStudio.shapeContractBinding.contractHash, HASH_B);
    assert.equal(current.designStudio.bindingLifecycle.state, "testing");
    assert.equal(current.designStudio.bindingLifecycle.sealedAt, null);
    assert.deepEqual(current.sibling, { retained: true });
  });

  await service.end();
} finally {
  try { await admin.end(); } catch { /* disposable harness cleanup */ }
  try { await engine.stop(); } catch { /* disposable harness cleanup */ }
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* disposable harness cleanup */ }
}

process.stdout.write(`\nDesign Studio binding PostgreSQL proof: ${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
