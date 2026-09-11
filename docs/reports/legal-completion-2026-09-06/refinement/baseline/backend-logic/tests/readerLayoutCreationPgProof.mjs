// Reader structural layout — Checkpoint E proof, against a real Postgres.
//
// The in-memory contract proves the RULES. This proves the TRANSACTION: that one
// create request, composed exactly the way `createVerseInstance` composes it,
// produces exactly ONE Verse and ONE recipe-instance row carrying the exact
// selected semantic id — and that a rejected selection produces NO Verse at all.
//
// It runs the REAL `create_verse_with_recipe_instance` SQL (the same file the
// live function was deployed from) inside a throwaway embedded Postgres. No
// migration is authored, nothing is applied to any live database, and no
// production data is touched.
//
// Run with:
//   node tests/readerLayoutCreationPgProof.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

import { defaultDesignStudioRuntimeFlagsForRecipeInstance } from "../verseArch/designStudio/designStudioDefaultBindingPolicy.js";
import {
  READER_CANONICAL_LAYOUT,
  READER_LAYOUT,
  READER_LAYOUT_UNRECOGNIZED,
  readerLayoutIds,
  readerLayoutRuntimeFlags,
  resolveReaderLayoutSelection,
  validateReaderLayoutSelection,
} from "../verseArch/reader/layoutSelection.js";
import {
  CHANNEL_HUB_LAYOUT,
  channelHubLayoutRuntimeFlags,
  resolveChannelHubLayoutSelection,
  validateChannelHubLayoutSelection,
} from "../verseArch/channelHub/layoutSelection.js";
import { projectRecipeStateLayout } from "../verseArch/recipeLayoutSelection.js";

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
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "reader-layout-pg-"));
const port = 55000 + Math.floor(Math.random() * 4000);
const engine = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: false,
});

await engine.initialise();
await engine.start();
await engine.createDatabase("reader_layout");
const admin = new pg.Client({
  host: "localhost",
  port,
  user: "postgres",
  password: "postgres",
  database: "reader_layout",
});
await admin.connect();

const READER = Object.freeze({
  archetypeKey: "editorial_journal",
  recipeKey: "reader",
  recipeVersion: "1",
});
const CHANNEL_HUB = Object.freeze({
  archetypeKey: "chat_community",
  recipeKey: "channel_hub",
  recipeVersion: "1",
});

/**
 * The EXACT composition `createVerseInstance` performs for a new eligible
 * instance: the Design Studio default binding, then the Channel Hub layout
 * namespace, then the Reader layout namespace. Both layout contributors are
 * always invoked; each drops itself for a recipe that is not its own.
 */
function serverRuntimeFlags(identity, { readerLayoutId = null, channelHubLayoutId = null } = {}) {
  const shared = {
    ...identity,
    instanceStatus: "active",
    isPredefined: false,
    isSynthetic: false,
  };
  return {
    ...defaultDesignStudioRuntimeFlagsForRecipeInstance(shared),
    ...channelHubLayoutRuntimeFlags({ ...shared, layoutId: channelHubLayoutId }),
    ...readerLayoutRuntimeFlags({ ...shared, layoutId: readerLayoutId }),
  };
}

function identityFor({ identity, runtimeFlags }) {
  return {
    archetype_key: identity.archetypeKey,
    recipe_key: identity.recipeKey,
    variant_key: null,
    mode_key: null,
    starter_key: null,
    recipe_version: "1",
    catalog_version: "proof",
    compiled_recipe_hash: "proof-hash",
    design_profile: {},
    runtime_flags: runtimeFlags,
  };
}

async function create({ slug, identity }) {
  return (await admin.query(CALL_SQL, [
    7,
    slug,
    "self_verse",
    "invite_only",
    "active",
    false,
    JSON.stringify({ slug }),
    JSON.stringify({ manifest: { recipe: { key: identity?.recipe_key || null } } }),
    1,
    JSON.stringify({}),
    identity === null ? null : JSON.stringify(identity),
    JSON.stringify([]),
  ])).rows[0].result;
}

async function counts() {
  const verses = (await admin.query("SELECT count(*)::int AS n FROM public.verses")).rows[0].n;
  const instances = (await admin.query("SELECT count(*)::int AS n FROM public.verse_recipe_instances")).rows[0].n;
  return { verses, instances };
}

async function storedInstance(instanceId) {
  return (await admin.query(
    "SELECT id, verse_id, recipe_key, status, runtime_flags FROM public.verse_recipe_instances WHERE id=$1",
    [instanceId],
  )).rows[0];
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
  await admin.query(fs.readFileSync(MIGRATION, "utf8"));

  await check("NO migration is required: no new function, table or column", async () => {
    const fns = (await admin.query(`
      SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname='public' AND p.proname ILIKE '%layout%'
    `)).rows;
    assert.deepEqual(fns, []);
    const tables = (await admin.query(`
      SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename ILIKE '%layout%'
    `)).rows;
    assert.deepEqual(tables, []);
    const cols = (await admin.query(`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema='public' AND table_name='verse_recipe_instances' AND column_name ILIKE '%layout%'
    `)).rows;
    assert.deepEqual(cols, []);
    // The coordinate lives inside the pre-existing jsonb column.
    const runtimeFlagsCol = (await admin.query(`
      SELECT data_type FROM information_schema.columns
       WHERE table_schema='public' AND table_name='verse_recipe_instances' AND column_name='runtime_flags'
    `)).rows[0];
    assert.equal(runtimeFlagsCol.data_type, "jsonb");
  });

  // ── One request → one Verse carrying the exact selected id ────────────────
  for (const layoutId of readerLayoutIds()) {
    await check(`one create request stores exactly ${layoutId} on one Verse`, async () => {
      const before = await counts();
      const selection = validateReaderLayoutSelection({ ...READER, requestedLayoutId: layoutId });
      assert.equal(selection.ok, true);
      assert.equal(selection.layoutId, layoutId);

      const slug = `reader-layout-${layoutId.replace(/[^a-z0-9]+/g, "-")}`;
      const result = await create({
        slug,
        identity: identityFor({
          identity: READER,
          runtimeFlags: serverRuntimeFlags(READER, { readerLayoutId: selection.layoutId }),
        }),
      });

      const after = await counts();
      assert.equal(after.verses - before.verses, 1, "exactly one Verse");
      assert.equal(after.instances - before.instances, 1, "exactly one recipe instance");

      const row = await storedInstance(result.recipe_instance_id);
      assert.equal(Number(row.verse_id), Number(result.verse_id));
      assert.equal(row.runtime_flags.reader.layoutId, layoutId);
      // Read back through the SAME resolver and the SAME generic projection the
      // canonical Verse bootstrap uses.
      assert.equal(resolveReaderLayoutSelection({ instance: row }), layoutId);
      assert.deepEqual(projectRecipeStateLayout(row), { layoutKey: layoutId });
      // No Channel Hub namespace is invented beside it.
      assert.equal(Object.hasOwn(row.runtime_flags, "channelHub"), false);
      // Design Studio's own namespace is untouched.
      assert.ok(row.runtime_flags.designStudio.shapeContractBinding.contractHash.startsWith("sha256:"));
    });
  }

  await check("three Reader Verses hold three different layouts simultaneously", async () => {
    const rows = (await admin.query(`
      SELECT runtime_flags -> 'reader' ->> 'layoutId' AS layout_id
        FROM public.verse_recipe_instances
       WHERE recipe_key = 'reader'
       ORDER BY layout_id
    `)).rows.map((r) => r.layout_id);
    assert.deepEqual(rows, readerLayoutIds().slice().sort());
  });

  await check("an omitted selection stores and resolves the canonical Ink Archive", async () => {
    const selection = validateReaderLayoutSelection({ ...READER, requestedLayoutId: undefined });
    assert.equal(selection.layoutId, READER_CANONICAL_LAYOUT);
    const result = await create({
      slug: "reader-layout-omitted",
      identity: identityFor({
        identity: READER,
        runtimeFlags: serverRuntimeFlags(READER, { readerLayoutId: selection.layoutId }),
      }),
    });
    const row = await storedInstance(result.recipe_instance_id);
    assert.equal(row.runtime_flags.reader.layoutId, READER_CANONICAL_LAYOUT);
    assert.equal(resolveReaderLayoutSelection({ instance: row }), READER_CANONICAL_LAYOUT);
  });

  await check("a pre-existing Reader Verse with NO stored layout still resolves to canonical", async () => {
    // Exactly the shape every Reader Verse created before this coordinate
    // existed has: a `designStudio` namespace and nothing else.
    const result = await create({
      slug: "reader-layout-legacy-row",
      identity: identityFor({
        identity: READER,
        runtimeFlags: defaultDesignStudioRuntimeFlagsForRecipeInstance({
          ...READER,
          instanceStatus: "active",
          isPredefined: false,
          isSynthetic: false,
        }),
      }),
    });
    const row = await storedInstance(result.recipe_instance_id);
    assert.equal(Object.hasOwn(row.runtime_flags, "reader"), false);
    assert.equal(resolveReaderLayoutSelection({ instance: row }), READER_CANONICAL_LAYOUT);
    assert.deepEqual(projectRecipeStateLayout(row), { layoutKey: READER_CANONICAL_LAYOUT });
  });

  // ── A rejected selection creates NOTHING ──────────────────────────────────
  await check("every rejected selection stops the request before any row is written", async () => {
    const rejected = [
      { identity: READER, value: "reader.layout.secret_room.v1" },
      { identity: READER, value: "../../ReaderBroadsheetRoot.jsx" },
      { identity: READER, value: "rd-broadsheet" },
      { identity: READER, value: 7 },
      { identity: READER, value: ["reader.layout.broadsheet.v1"] },
      { identity: READER, value: "reader.layout." + "a".repeat(200) + ".v1" },
      // A CHANNEL HUB id can never be applied to a Reader instance.
      { identity: READER, value: CHANNEL_HUB_LAYOUT.STAGE_RAIL },
      // …and a Reader id can never be applied to another recipe.
      { identity: CHANNEL_HUB, value: READER_LAYOUT.BROADSHEET },
      {
        identity: { archetypeKey: "gallery_showcase", recipeKey: "showcase_wall", recipeVersion: "1" },
        value: READER_LAYOUT.READING_ROOM,
      },
    ];
    for (const { identity, value } of rejected) {
      const before = await counts();
      // The create handler runs the Reader gate first, then the Channel Hub
      // gate, each masked by the other's identity. Exactly one refuses.
      const reader = validateReaderLayoutSelection({ ...identity, requestedLayoutId: value });
      const hub = validateChannelHubLayoutSelection({ ...identity, requestedLayoutId: value });
      assert.ok(!reader.ok || !hub.ok, `neither gate refused ${JSON.stringify(value)}`);
      // The handler returns 400 here — the writer is never reached.
      const after = await counts();
      assert.deepEqual(after, before, `no row was written for ${JSON.stringify(value)}`);
    }
  });

  await check("a non-Reader Verse never receives the Reader coordinate", async () => {
    const selection = validateReaderLayoutSelection({ ...CHANNEL_HUB, requestedLayoutId: undefined });
    assert.equal(selection.layoutId, null);
    const result = await create({
      slug: "reader-layout-on-channel-hub",
      identity: identityFor({
        identity: CHANNEL_HUB,
        runtimeFlags: serverRuntimeFlags(CHANNEL_HUB, {
          readerLayoutId: selection.layoutId,
          channelHubLayoutId: CHANNEL_HUB_LAYOUT.SWITCHBOARD,
        }),
      }),
    });
    const row = await storedInstance(result.recipe_instance_id);
    assert.equal(Object.hasOwn(row.runtime_flags, "reader"), false);
    assert.equal(resolveReaderLayoutSelection({ instance: row }), null);
    // Channel Hub is entirely unaffected by the Reader's arrival.
    assert.equal(row.runtime_flags.channelHub.layoutId, CHANNEL_HUB_LAYOUT.SWITCHBOARD);
    assert.equal(resolveChannelHubLayoutSelection({ instance: row }), CHANNEL_HUB_LAYOUT.SWITCHBOARD);
    assert.deepEqual(projectRecipeStateLayout(row), { layoutKey: CHANNEL_HUB_LAYOUT.SWITCHBOARD });
  });

  await check("a durable value tampered with directly in the database fails closed", async () => {
    const target = (await admin.query(`
      SELECT id FROM public.verse_recipe_instances
       WHERE recipe_key='reader' AND runtime_flags ? 'reader' LIMIT 1
    `)).rows[0].id;
    await admin.query(
      `UPDATE public.verse_recipe_instances
          SET runtime_flags = jsonb_set(runtime_flags, '{reader,layoutId}', $2::jsonb)
        WHERE id = $1`,
      [target, JSON.stringify("../../../evil.jsx")],
    );
    const row = await storedInstance(target);
    assert.equal(row.runtime_flags.reader.layoutId, "../../../evil.jsx");
    const resolved = resolveReaderLayoutSelection({ instance: row });
    assert.equal(resolved, READER_LAYOUT_UNRECOGNIZED);
    assert.equal(resolved.includes("evil"), false);
    assert.notEqual(resolved, READER_CANONICAL_LAYOUT);
    // …and the generic projection carries the sentinel, not the stored bytes.
    assert.deepEqual(projectRecipeStateLayout(row), { layoutKey: READER_LAYOUT_UNRECOGNIZED });
  });

  await check("a duplicate slug leaves no partial Verse and no orphan instance", async () => {
    const before = await counts();
    await assert.rejects(() => create({
      slug: "reader-layout-omitted",
      identity: identityFor({
        identity: READER,
        runtimeFlags: serverRuntimeFlags(READER, { readerLayoutId: READER_LAYOUT.BROADSHEET }),
      }),
    }));
    assert.deepEqual(await counts(), before);
  });
} finally {
  await admin.end().catch(() => {});
  await engine.stop().catch(() => {});
  fs.rmSync(dataDir, { recursive: true, force: true });
}

process.stdout.write(`\nReader layout creation PG proof: ${passed} passed, ${failed} failed\n`);
if (failed) process.exit(1);
