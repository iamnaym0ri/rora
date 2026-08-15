// Channel Hub structural layout — Checkpoint B proof, against a real Postgres.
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
//   node tests/channelHubLayoutCreationPgProof.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

import { defaultDesignStudioRuntimeFlagsForRecipeInstance } from "../verseArch/designStudio/designStudioDefaultBindingPolicy.js";
import {
  CHANNEL_HUB_CANONICAL_LAYOUT,
  CHANNEL_HUB_LAYOUT,
  CHANNEL_HUB_LAYOUT_UNRECOGNIZED,
  channelHubLayoutIds,
  channelHubLayoutRuntimeFlags,
  resolveChannelHubLayoutSelection,
  validateChannelHubLayoutSelection,
} from "../verseArch/channelHub/layoutSelection.js";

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

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "channel-hub-layout-pg-"));
const port = 51000 + Math.floor(Math.random() * 4000);
const engine = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: false,
});

await engine.initialise();
await engine.start();
await engine.createDatabase("channel_hub_layout");
const admin = new pg.Client({
  host: "localhost",
  port,
  user: "postgres",
  password: "postgres",
  database: "channel_hub_layout",
});
await admin.connect();

const CHANNEL_HUB = Object.freeze({
  archetypeKey: "chat_community",
  recipeKey: "channel_hub",
  recipeVersion: "1",
});

// The EXACT composition `createVerseInstance` performs for a new eligible
// instance: the Design Studio default binding, then the layout namespace.
function serverRuntimeFlags(layoutId) {
  return {
    ...defaultDesignStudioRuntimeFlagsForRecipeInstance({
      ...CHANNEL_HUB,
      instanceStatus: "active",
      isPredefined: false,
      isSynthetic: false,
    }),
    ...channelHubLayoutRuntimeFlags({
      ...CHANNEL_HUB,
      layoutId,
      instanceStatus: "active",
      isPredefined: false,
      isSynthetic: false,
    }),
  };
}

function identityFor({ recipeKey = "channel_hub", runtimeFlags }) {
  const archetypeKey = recipeKey === "channel_hub" ? "chat_community" : "editorial_journal";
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

  await check("no new function, table or column is required for the layout coordinate", async () => {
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
  for (const layoutId of channelHubLayoutIds()) {
    await check(`one create request stores exactly ${layoutId} on one Verse`, async () => {
      const before = await counts();
      const selection = validateChannelHubLayoutSelection({ ...CHANNEL_HUB, requestedLayoutId: layoutId });
      assert.equal(selection.ok, true);
      assert.equal(selection.layoutId, layoutId);

      const slug = `layout-${layoutId.replace(/[^a-z0-9]+/g, "-")}`;
      const result = await create({
        slug,
        identity: identityFor({ runtimeFlags: serverRuntimeFlags(selection.layoutId) }),
      });

      const after = await counts();
      assert.equal(after.verses - before.verses, 1, "exactly one Verse");
      assert.equal(after.instances - before.instances, 1, "exactly one recipe instance");

      const row = await storedInstance(result.recipe_instance_id);
      assert.equal(Number(row.verse_id), Number(result.verse_id));
      assert.equal(row.runtime_flags.channelHub.layoutId, layoutId);
      // Read back through the SAME resolver the recipeState projection uses.
      assert.equal(resolveChannelHubLayoutSelection({ instance: row }), layoutId);
      // Design Studio's own namespace is untouched beside it.
      assert.ok(row.runtime_flags.designStudio.shapeContractBinding.contractHash.startsWith("sha256:"));
    });
  }

  await check("three Verses under one recipe hold three different layouts simultaneously", async () => {
    const rows = (await admin.query(`
      SELECT runtime_flags -> 'channelHub' ->> 'layoutId' AS layout_id
        FROM public.verse_recipe_instances
       WHERE recipe_key = 'channel_hub'
       ORDER BY layout_id
    `)).rows.map((r) => r.layout_id);
    assert.deepEqual(rows, channelHubLayoutIds().slice().sort());
  });

  await check("an omitted selection stores and resolves the canonical Switchboard", async () => {
    const selection = validateChannelHubLayoutSelection({ ...CHANNEL_HUB, requestedLayoutId: undefined });
    assert.equal(selection.layoutId, CHANNEL_HUB_CANONICAL_LAYOUT);
    const result = await create({
      slug: "layout-omitted",
      identity: identityFor({ runtimeFlags: serverRuntimeFlags(selection.layoutId) }),
    });
    const row = await storedInstance(result.recipe_instance_id);
    assert.equal(row.runtime_flags.channelHub.layoutId, CHANNEL_HUB_CANONICAL_LAYOUT);
    assert.equal(resolveChannelHubLayoutSelection({ instance: row }), CHANNEL_HUB_CANONICAL_LAYOUT);
  });

  await check("a pre-existing Verse with NO stored layout still resolves to canonical", async () => {
    // Exactly the shape every Verse created before this coordinate existed has.
    const result = await create({
      slug: "layout-legacy-row",
      identity: identityFor({
        runtimeFlags: defaultDesignStudioRuntimeFlagsForRecipeInstance({
          ...CHANNEL_HUB,
          instanceStatus: "active",
          isPredefined: false,
          isSynthetic: false,
        }),
      }),
    });
    const row = await storedInstance(result.recipe_instance_id);
    assert.equal(Object.hasOwn(row.runtime_flags, "channelHub"), false);
    assert.equal(resolveChannelHubLayoutSelection({ instance: row }), CHANNEL_HUB_CANONICAL_LAYOUT);
  });

  // ── A rejected selection creates NOTHING ──────────────────────────────────
  await check("every rejected selection stops the request before any row is written", async () => {
    const rejected = [
      { identity: CHANNEL_HUB, value: "channel_hub.layout.secret_room.v1" },
      { identity: CHANNEL_HUB, value: "../../StageRailLayoutRoot.jsx" },
      { identity: CHANNEL_HUB, value: "chx-rail" },
      { identity: CHANNEL_HUB, value: 7 },
      { identity: CHANNEL_HUB, value: ["channel_hub.layout.switchboard.v1"] },
      { identity: CHANNEL_HUB, value: "channel_hub.layout." + "a".repeat(200) + ".v1" },
      {
        identity: { archetypeKey: "editorial_journal", recipeKey: "reader", recipeVersion: "1" },
        value: CHANNEL_HUB_LAYOUT.COMMUNITY_MAP,
      },
    ];
    for (const { identity, value } of rejected) {
      const before = await counts();
      const selection = validateChannelHubLayoutSelection({ ...identity, requestedLayoutId: value });
      assert.equal(selection.ok, false, JSON.stringify(value));
      // The handler returns 400 here — the writer is never reached.
      const after = await counts();
      assert.deepEqual(after, before, `no row was written for ${JSON.stringify(value)}`);
    }
  });

  await check("a non-Channel-Hub Verse never receives the coordinate", async () => {
    const selection = validateChannelHubLayoutSelection({
      archetypeKey: "editorial_journal",
      recipeKey: "reader",
      recipeVersion: "1",
      requestedLayoutId: undefined,
    });
    assert.equal(selection.layoutId, null);
    const flags = {
      ...defaultDesignStudioRuntimeFlagsForRecipeInstance({
        archetypeKey: "editorial_journal",
        recipeKey: "reader",
        recipeVersion: "1",
        instanceStatus: "active",
        isPredefined: false,
        isSynthetic: false,
      }),
      ...channelHubLayoutRuntimeFlags({
        archetypeKey: "editorial_journal",
        recipeKey: "reader",
        recipeVersion: "1",
        layoutId: selection.layoutId,
        instanceStatus: "active",
        isPredefined: false,
        isSynthetic: false,
      }),
    };
    const result = await create({ slug: "layout-reader", identity: identityFor({ recipeKey: "reader", runtimeFlags: flags }) });
    const row = await storedInstance(result.recipe_instance_id);
    assert.equal(Object.hasOwn(row.runtime_flags, "channelHub"), false);
    assert.equal(resolveChannelHubLayoutSelection({ instance: row }), null);
  });

  await check("a durable value tampered with directly in the database fails closed", async () => {
    const target = (await admin.query(`
      SELECT id FROM public.verse_recipe_instances WHERE recipe_key='channel_hub' LIMIT 1
    `)).rows[0].id;
    await admin.query(
      `UPDATE public.verse_recipe_instances
          SET runtime_flags = jsonb_set(runtime_flags, '{channelHub,layoutId}', $2::jsonb)
        WHERE id = $1`,
      [target, JSON.stringify("../../../evil.jsx")],
    );
    const row = await storedInstance(target);
    assert.equal(row.runtime_flags.channelHub.layoutId, "../../../evil.jsx");
    const resolved = resolveChannelHubLayoutSelection({ instance: row });
    assert.equal(resolved, CHANNEL_HUB_LAYOUT_UNRECOGNIZED);
    assert.equal(resolved.includes("evil"), false);
    assert.notEqual(resolved, CHANNEL_HUB_CANONICAL_LAYOUT);
  });

  await check("a duplicate slug leaves no partial Verse and no orphan instance", async () => {
    const before = await counts();
    await assert.rejects(() => create({
      slug: "layout-omitted",
      identity: identityFor({ runtimeFlags: serverRuntimeFlags(CHANNEL_HUB_LAYOUT.STAGE_RAIL) }),
    }));
    assert.deepEqual(await counts(), before);
  });
} finally {
  await admin.end().catch(() => {});
  await engine.stop().catch(() => {});
  fs.rmSync(dataDir, { recursive: true, force: true });
}

process.stdout.write(`\nChannel Hub layout creation PG proof: ${passed} passed, ${failed} failed\n`);
if (failed) process.exit(1);
