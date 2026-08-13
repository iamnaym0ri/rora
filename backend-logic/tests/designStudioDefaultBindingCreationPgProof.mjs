import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { defaultDesignStudioRuntimeFlagsForRecipeInstance } from "../verseArch/designStudio/designStudioDefaultBindingPolicy.js";

const MIGRATION = new URL("../scripts/sql/2026-08-04_channel_hub_design_studio_default_binding.sql", import.meta.url);
const CALL_SQL = `SELECT public.create_verse_with_recipe_instance(
  $1::bigint, $2::text, $3::text, $4::text, $5::text, $6::boolean,
  $7::jsonb, $8::jsonb, $9::integer, $10::jsonb, $11::jsonb, $12::jsonb
) AS result`;

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`  ✗ ${name}\n      ${error?.message || error}\n`);
  }
}

function pickPort() {
  return 57000 + Math.floor(Math.random() * 6000);
}

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "design-studio-default-binding-pg-"));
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
await engine.createDatabase("design_studio_default_binding");
const admin = new pg.Client({
  host: "localhost",
  port,
  user: "postgres",
  password: "postgres",
  database: "design_studio_default_binding",
});
await admin.connect();

function recipeIdentity({ recipeKey = "channel_hub", runtimeFlags } = {}) {
  const archetypeKey = recipeKey === "channel_hub"
    ? "chat_community"
    : recipeKey === "showcase_wall"
      ? "gallery_showcase"
      : "editorial_journal";
  return {
    archetype_key: archetypeKey,
    recipe_key: recipeKey,
    variant_key: null,
    mode_key: null,
    starter_key: null,
    recipe_version: "1",
    catalog_version: "proof",
    compiled_recipe_hash: "proof-hash",
    design_profile: {},
    ...(runtimeFlags === undefined ? {} : { runtime_flags: runtimeFlags }),
  };
}

async function create({ slug, identity }) {
  const args = [
    7,
    slug,
    "self_verse",
    "invite_only",
    "provisioning",
    false,
    JSON.stringify({ slug }),
    JSON.stringify({ manifest: { recipe: { key: identity?.recipe_key || null } } }),
    1,
    JSON.stringify({}),
    identity === null ? null : JSON.stringify(identity),
    JSON.stringify([]),
  ];
  return (await admin.query(CALL_SQL, args)).rows[0].result;
}

try {
  await admin.query("CREATE EXTENSION IF NOT EXISTS pgcrypto");
  await admin.query("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role");
  await admin.query(`
    CREATE TABLE public.verses (
      verse_id bigserial PRIMARY KEY,
      owner_user_id bigint,
      slug text NOT NULL UNIQUE,
      template_key text,
      visibility text,
      status text,
      is_predefined boolean,
      builder_config jsonb,
      compiled_payload jsonb,
      payload_version integer,
      governance jsonb
    );
    CREATE TABLE public.verse_recipe_instances (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      verse_id bigint NOT NULL REFERENCES public.verses(verse_id),
      archetype_key text,
      recipe_key text,
      variant_key text,
      mode_key text,
      starter_key text,
      recipe_version text,
      catalog_version text,
      compiled_recipe_hash text,
      status text,
      created_by bigint,
      source_builder_config jsonb,
      compiled_recipe_snapshot jsonb,
      design_profile jsonb,
      runtime_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
      drift_state jsonb NOT NULL DEFAULT '{}'::jsonb
    );
    CREATE TABLE public.verse_chat_rooms (
      id bigserial PRIMARY KEY, verse_id bigint, name text, topic text,
      is_private boolean, created_by bigint, sort_index integer,
      recipe_instance_id uuid, recipe_origin_key text, recipe_origin_kind text
    );
    CREATE TABLE public.verse_chat_channels (
      id bigserial PRIMARY KEY, room_id bigint, verse_id bigint, slug text,
      name text, kind text, topic text, write_policy text, read_policy text,
      posting_mode text, sort_index integer, created_by bigint,
      recipe_instance_id uuid, recipe_origin_key text, recipe_origin_kind text
    );
  `);

  const migrationSql = fs.readFileSync(MIGRATION, "utf8");
  await admin.query(migrationSql);
  await admin.query(migrationSql);

  await check("migration is repeatable and preserves the existing RPC signature", async () => {
    const rows = (await admin.query(`
      SELECT pg_get_function_identity_arguments(p.oid) AS args
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname='public' AND p.proname='create_verse_with_recipe_instance'
    `)).rows;
    assert.equal(rows.length, 1);
    assert.match(rows[0].args, /p_recipe_identity jsonb, p_room_seeds jsonb/);
  });

  await check("the creation RPC is search-path pinned and service-role-only", async () => {
    const row = (await admin.query(`
      SELECT p.prosecdef AS security_definer,
             p.proconfig,
             has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_execute,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
             has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname='public' AND p.proname='create_verse_with_recipe_instance'
    `)).rows[0];
    assert.equal(row.security_definer, true);
    assert.deepEqual(row.proconfig, ["search_path=pg_catalog, public"]);
    assert.equal(row.service_role_execute, true);
    assert.equal(row.authenticated_execute, false);
    assert.equal(row.anon_execute, false);
  });

  await check("Channel Hub birth persists the exact production-recognized default atomically", async () => {
    const flags = defaultDesignStudioRuntimeFlagsForRecipeInstance({
      archetypeKey: "chat_community",
      recipeKey: "channel_hub",
      recipeVersion: "1",
      instanceStatus: "active",
      isPredefined: false,
      isSynthetic: false,
    });
    const expectedHash = flags.designStudio.shapeContractBinding.contractHash;
    const result = await create({ slug: "channel-hub-bound", identity: recipeIdentity({ runtimeFlags: flags }) });
    const row = (await admin.query(
      "SELECT runtime_flags FROM public.verse_recipe_instances WHERE id=$1",
      [result.recipe_instance_id],
    )).rows[0];
    assert.deepEqual(row.runtime_flags, flags);
    assert.equal(row.runtime_flags.designStudio.shapeContractBinding.contractHash, expectedHash);
    assert.equal(row.runtime_flags.designStudio.bindingLifecycle.state, "testing");
  });

  await check("Reader birth persists the exact certified successor binding atomically", async () => {
    const flags = defaultDesignStudioRuntimeFlagsForRecipeInstance({
      archetypeKey: "editorial_journal",
      recipeKey: "reader",
      recipeVersion: "1",
      instanceStatus: "active",
      isPredefined: false,
      isSynthetic: false,
    });
    const result = await create({
      slug: "reader-bound",
      identity: recipeIdentity({ recipeKey: "reader", runtimeFlags: flags }),
    });
    const row = (await admin.query(
      "SELECT runtime_flags FROM public.verse_recipe_instances WHERE id=$1",
      [result.recipe_instance_id],
    )).rows[0];
    assert.deepEqual(row.runtime_flags, flags);
    assert.equal(
      row.runtime_flags.designStudio.shapeContractBinding.contractHash,
      "sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25",
    );
    assert.equal(row.runtime_flags.designStudio.bindingLifecycle.state, "testing");
  });

  await check("Showcase birth persists the exact frozen binding in testing atomically", async () => {
    const flags = defaultDesignStudioRuntimeFlagsForRecipeInstance({
      archetypeKey: "gallery_showcase",
      recipeKey: "showcase_wall",
      recipeVersion: "1",
      instanceStatus: "active",
      isPredefined: false,
      isSynthetic: false,
    });
    const result = await create({
      slug: "showcase-bound",
      identity: recipeIdentity({ recipeKey: "showcase_wall", runtimeFlags: flags }),
    });
    const row = (await admin.query(
      "SELECT runtime_flags FROM public.verse_recipe_instances WHERE id=$1",
      [result.recipe_instance_id],
    )).rows[0];
    assert.deepEqual(row.runtime_flags, flags);
    assert.equal(row.runtime_flags.designStudio.shapeContractBinding.contractHash,
      "sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936");
    assert.equal(row.runtime_flags.designStudio.bindingLifecycle.state, "testing");
  });

  await check("other recipes and legacy callers remain unbound", async () => {
    const other = await create({ slug: "other-unbound", identity: recipeIdentity({ recipeKey: "future_recipe" }) });
    const row = (await admin.query(
      "SELECT runtime_flags FROM public.verse_recipe_instances WHERE id=$1",
      [other.recipe_instance_id],
    )).rows[0];
    assert.deepEqual(row.runtime_flags, {});
  });

  await check("malformed server runtime flags fail with no partial Verse or instance", async () => {
    await assert.rejects(
      create({ slug: "malformed-flags", identity: recipeIdentity({ runtimeFlags: [] }) }),
      (error) => error.code === "22023",
    );
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.verses WHERE slug='malformed-flags'")).rows[0].n, 0);
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.verse_recipe_instances WHERE recipe_key='channel_hub'")).rows[0].n, 1);
  });

  await check("a replayed slug cannot create a duplicate instance or binding", async () => {
    const flags = defaultDesignStudioRuntimeFlagsForRecipeInstance({
      archetypeKey: "chat_community",
      recipeKey: "channel_hub",
      recipeVersion: "1",
      instanceStatus: "active",
    });
    await assert.rejects(
      create({ slug: "channel-hub-bound", identity: recipeIdentity({ runtimeFlags: flags }) }),
      (error) => error.code === "23505",
    );
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.verses WHERE slug='channel-hub-bound'")).rows[0].n, 1);
    assert.equal((await admin.query("SELECT count(*)::int AS n FROM public.verse_recipe_instances WHERE runtime_flags ? 'designStudio'")).rows[0].n, 3);
  });
} finally {
  await admin.end().catch(() => {});
  await engine.stop().catch(() => {});
}

process.stdout.write(`\nDesign Studio default binding creation PG proof: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exitCode = 1;
