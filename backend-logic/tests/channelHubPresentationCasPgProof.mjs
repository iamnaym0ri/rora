#!/usr/bin/env node

// Disposable PostgreSQL proof for the JSONB compare-and-swap used by the R1A
// operational writer. Production is never contacted.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { nextChannelHubPresentationRuntimeFlags } from "../verseArch/channelHub/presentationSelection.js";

let pass = 0;
let fail = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    pass += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    fail += 1;
    failures.push(name);
    console.error(`  ✗ ${name}\n      ${error?.stack || error}`);
  }
}

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "channel-hub-presentation-cas-"));
const port = 55000 + Math.floor(Math.random() * 8000);
const engine = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: false,
});
let db;

const CAS_SQL = `
  UPDATE verse_recipe_instances
     SET runtime_flags = $1::jsonb
   WHERE id = $2
     AND verse_id = $3
     AND recipe_key = 'channel_hub'
     AND status = 'active'
     AND runtime_flags = $4::jsonb
  RETURNING id, verse_id, recipe_key, status, runtime_flags
`;

try {
  await engine.initialise();
  await engine.start();
  await engine.createDatabase("channel_hub_presentation");
  db = new pg.Client({
    host: "localhost",
    port,
    user: "postgres",
    password: "postgres",
    database: "channel_hub_presentation",
  });
  await db.connect();
  await db.query(`
    CREATE TABLE verse_recipe_instances (
      id uuid PRIMARY KEY,
      verse_id bigint NOT NULL,
      recipe_key text NOT NULL,
      status text NOT NULL,
      runtime_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
      builder_config jsonb NOT NULL DEFAULT '{}'::jsonb,
      config_revision bigint NOT NULL DEFAULT 1
    );
    INSERT INTO verse_recipe_instances(id,verse_id,recipe_key,status,runtime_flags,builder_config,config_revision)
    VALUES
      ('11111111-1111-4111-8111-111111111111',41,'channel_hub','active','{"cohort":"a","presentation":{"other_recipe":"v3"}}','{"identity":"keep"}',19),
      ('22222222-2222-4222-8222-222222222222',42,'channel_hub','active','{}','{"identity":"other"}',7),
      ('33333333-3333-4333-8333-333333333333',43,'hearth','active','{}','{"identity":"hearth"}',3);
  `);

  console.log("Channel Hub presentation JSONB CAS PostgreSQL proof");

  await test("stale expected JSONB loses instead of overwriting a concurrent writer", async () => {
    const expected = (await db.query("SELECT runtime_flags FROM verse_recipe_instances WHERE verse_id=41")).rows[0].runtime_flags;
    const staleNext = nextChannelHubPresentationRuntimeFlags({
      runtimeFlags: expected,
      operation: "set",
      value: "switchboard_v2",
    });
    await db.query(`
      UPDATE verse_recipe_instances
         SET runtime_flags = jsonb_set(runtime_flags, '{concurrent_writer}', '{"keep":true}'::jsonb)
       WHERE verse_id=41
    `);
    const result = await db.query(CAS_SQL, [
      JSON.stringify(staleNext),
      "11111111-1111-4111-8111-111111111111",
      41,
      JSON.stringify(expected),
    ]);
    assert.equal(result.rowCount, 0);
    const current = (await db.query("SELECT runtime_flags FROM verse_recipe_instances WHERE verse_id=41")).rows[0].runtime_flags;
    assert.deepEqual(current.concurrent_writer, { keep: true });
    assert.equal(current.presentation.channel_hub, undefined);
  });

  await test("fresh retry selects Switchboard while preserving all unrelated keys", async () => {
    const expected = (await db.query("SELECT runtime_flags FROM verse_recipe_instances WHERE verse_id=41")).rows[0].runtime_flags;
    const next = nextChannelHubPresentationRuntimeFlags({
      runtimeFlags: expected,
      operation: "set",
      value: "switchboard_v2",
    });
    const result = await db.query(CAS_SQL, [
      JSON.stringify(next),
      "11111111-1111-4111-8111-111111111111",
      41,
      JSON.stringify(expected),
    ]);
    assert.equal(result.rowCount, 1);
    assert.deepEqual(result.rows[0].runtime_flags, {
      cohort: "a",
      concurrent_writer: { keep: true },
      presentation: { other_recipe: "v3", channel_hub: "switchboard_v2" },
    });
  });

  await test("clear removes only Channel Hub selection and preserves sibling metadata", async () => {
    const expected = (await db.query("SELECT runtime_flags FROM verse_recipe_instances WHERE verse_id=41")).rows[0].runtime_flags;
    const next = nextChannelHubPresentationRuntimeFlags({ runtimeFlags: expected, operation: "clear" });
    const result = await db.query(CAS_SQL, [
      JSON.stringify(next),
      "11111111-1111-4111-8111-111111111111",
      41,
      JSON.stringify(expected),
    ]);
    assert.equal(result.rowCount, 1);
    assert.deepEqual(result.rows[0].runtime_flags, {
      cohort: "a",
      concurrent_writer: { keep: true },
      presentation: { other_recipe: "v3" },
    });
  });

  await test("instance and recipe predicates prevent cross-instance or wrong-recipe writes", async () => {
    const expected = {};
    const next = { presentation: { channel_hub: "switchboard_v2" } };
    const wrongVerse = await db.query(CAS_SQL, [JSON.stringify(next), "22222222-2222-4222-8222-222222222222", 41, JSON.stringify(expected)]);
    const wrongRecipe = await db.query(CAS_SQL, [JSON.stringify(next), "33333333-3333-4333-8333-333333333333", 43, JSON.stringify(expected)]);
    assert.equal(wrongVerse.rowCount, 0);
    assert.equal(wrongRecipe.rowCount, 0);
    const untouched = await db.query("SELECT verse_id, runtime_flags FROM verse_recipe_instances WHERE verse_id IN (42,43) ORDER BY verse_id");
    assert.deepEqual(untouched.rows, [
      { verse_id: "42", runtime_flags: {} },
      { verse_id: "43", runtime_flags: {} },
    ]);
  });

  await test("presentation mutation leaves canonical config and revision unchanged", async () => {
    const row = (await db.query("SELECT builder_config, config_revision FROM verse_recipe_instances WHERE verse_id=41")).rows[0];
    assert.deepEqual(row.builder_config, { identity: "keep" });
    assert.equal(row.config_revision, "19");
  });
} finally {
  try { await db?.end(); } catch { /* noop */ }
  try { await engine.stop(); } catch { /* noop */ }
  try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* noop */ }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`Failures: ${failures.join(", ")}`);
  process.exit(1);
}
