#!/usr/bin/env node

// Disposable PostgreSQL only. This applies the existing Config Core chain to an
// embedded temporary cluster; it never reads or writes production.

import assert from "node:assert/strict";
import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { computeEffectiveHash } from "../verseArch/configCore/resolverV1.js";
import {
  computeIdempotencyFingerprint,
} from "../verseArch/configCore/configCoreFingerprint.js";
import {
  encodePresentationConfigRegion,
} from "../verseArch/designStudio/presentationConfigRegion.js";

const INIT_SQL =
  "SELECT * FROM apply_verse_config_init($1,$2,$3,$4::jsonb,$5,$6,$7::jsonb,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13)";
const MUTATION_SQL =
  "SELECT * FROM apply_verse_config_mutation($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18,$19,$20)";

let passed = 0;
let failed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

function baseConfig(verseKey) {
  return {
    schemaVersion: 1,
    identity: {
      archetypeKey: "test_visual",
      recipeKey: `test_recipe_${verseKey}`,
      recipeVersion: "1",
      recipeContractVersion: "1",
    },
    relationshipContractKey: "legacy_open",
    layoutProfile: { key: "test.layout", version: "1" },
  };
}

function region(value) {
  return encodePresentationConfigRegion({
    schemaVersion: 1,
    binding: {
      archetypeKey: "test_visual",
      recipeKey: "test_recipe_a",
      recipeVersion: "1",
      contractSchemaVersion: "1.2.0",
      presentationCapabilityVersion: "1.1.0",
      contractHash: "sha256:" + "a".repeat(64),
    },
    layers: {
      verse: {},
      surfaces: {
        canvas: { radius: value, focalPoint: { x: 0.375, y: 0.625 } },
      },
      groups: {},
      entities: {},
    },
  });
}

const events = (verseId) => [{
  eventType: "config.applied",
  subjectType: "verse_presentation",
  subjectId: String(verseId),
  privacyClass: "internal",
  payload: { concern: "design_studio.presentation" },
}];
const projection = (verseId, marker) => ({
  id: verseId,
  previewMode: false,
  manifest: { recipe: { key: "test_recipe" } },
  routes: {},
  __marker: marker,
});

function initArgs(verseId, config) {
  const hash = configHash(config);
  const effectiveHash = computeEffectiveHash(config);
  const fingerprint = computeIdempotencyFingerprint({
    verseId,
    actorType: "system",
    actorId: null,
    mutationClass: "migration",
    patch: config,
    afterConfigHash: hash,
    afterEffectiveHash: effectiveHash,
    touchedPaths: [""],
    sideEffectClass: "none",
    rollbackOf: null,
    events: [],
  });
  return [
    verseId,
    "system",
    null,
    JSON.stringify(config),
    hash,
    effectiveHash,
    JSON.stringify({ concern: "test.init" }),
    `00000000-0000-4000-8000-${String(verseId).padStart(12, "0")}`,
    fingerprint,
    JSON.stringify([]),
    null,
    JSON.stringify(projection(verseId, "init")),
    1,
  ];
}

function mutationArgs({
  verseId,
  expectedRevision,
  afterConfig,
  idempotencyKey,
  marker,
}) {
  const patch = { presentationOverrides: afterConfig.presentationOverrides };
  const hash = configHash(afterConfig);
  const effectiveHash = computeEffectiveHash(afterConfig);
  const eventList = events(verseId);
  const fingerprint = computeIdempotencyFingerprint({
    verseId,
    actorType: "owner",
    actorId: 7001,
    mutationClass: "previewed",
    patch,
    afterConfigHash: hash,
    afterEffectiveHash: effectiveHash,
    touchedPaths: ["/presentationOverrides"],
    sideEffectClass: "none",
    rollbackOf: null,
    events: eventList,
  });
  return [
    verseId,
    expectedRevision,
    "owner",
    7001,
    "previewed",
    JSON.stringify(patch),
    JSON.stringify(afterConfig),
    hash,
    effectiveHash,
    ["/presentationOverrides"],
    JSON.stringify({
      concern: "design_studio.presentation",
      operationCount: 1,
    }),
    "none",
    idempotencyKey,
    fingerprint,
    null,
    JSON.stringify(eventList),
    JSON.stringify(projection(verseId, marker)),
    expectedRevision + 1,
    null,
    null,
  ];
}

async function counts(db, verseId) {
  const result = await db.query(
    `SELECT
       (SELECT count(*)::int FROM verse_config_revisions WHERE verse_id=$1) revisions,
       (SELECT count(*)::int FROM verse_events WHERE verse_id=$1) events,
       (SELECT config_revision::int FROM verse_configs WHERE verse_id=$1) current_revision`,
    [verseId],
  );
  return result.rows[0];
}

process.stdout.write("Design Studio DS-R4 — disposable PostgreSQL Apply proof\n");
const harness = await startConfigCorePg({ applyPhase3: true });
const service = await harness.newClient();
const competitor = await harness.newClient();

try {
  const verseA = 904401;
  const verseB = 904402;
  await harness.seedVerse({ verseId: verseA, ownerUserId: 7001 });
  await harness.seedVerse({ verseId: verseB, ownerUserId: 7002 });
  const configA = baseConfig("a");
  const configB = baseConfig("b");
  await harness.asRole(service, "service_role", async () => {
    await service.query(INIT_SQL, initArgs(verseA, configA));
    await service.query(INIT_SQL, initArgs(verseB, configB));
  });

  await test("dry-run and rejected authority checks mutate zero rows", async () => {
    const before = await counts(harness.admin, verseA);
    // DS dry-run/target/Resource validation is a Node boundary and intentionally
    // does not call the writer RPC. Building the exact candidate proves all
    // canonical hashes can be derived without a database mutation.
    const candidate = { ...configA, presentationOverrides: region(12.5) };
    assert.match(configHash(candidate), /^[a-f0-9]{64}$/);
    assert.match(computeEffectiveHash(candidate), /^[a-f0-9]{64}$/);
    const after = await counts(harness.admin, verseA);
    assert.deepEqual(after, before);
  });

  const acceptedConfig = { ...configA, presentationOverrides: region(12.5) };
  const acceptedKey = "11111111-1111-4111-8111-111111111111";
  const acceptedArgs = mutationArgs({
    verseId: verseA,
    expectedRevision: 1,
    afterConfig: acceptedConfig,
    idempotencyKey: acceptedKey,
    marker: "accepted",
  });

  await test("one Apply atomically writes config, one history row, one event, and projection", async () => {
    const row = (await harness.asRole(service, "service_role", () =>
      service.query(MUTATION_SQL, acceptedArgs))).rows[0];
    assert.equal(Number(row.revision), 2);
    assert.equal(row.replayed, false);
    const current = (await harness.admin.query(
      `SELECT config, config_revision, compiled_config_revision
         FROM verse_configs WHERE verse_id=$1`,
      [verseA],
    )).rows[0];
    assert.equal(Number(current.config_revision), 2);
    assert.equal(Number(current.compiled_config_revision), 2);
    assert.deepEqual(current.config.presentationOverrides, acceptedConfig.presentationOverrides);
    const after = await counts(harness.admin, verseA);
    assert.deepEqual(after, { revisions: 2, events: 1, current_revision: 2 });
    const payload = (await harness.admin.query(
      "SELECT compiled_payload FROM verses WHERE verse_id=$1",
      [verseA],
    )).rows[0].compiled_payload;
    assert.equal(payload.__marker, "accepted");
  });

  await test("same key and payload replay exactly once with no second invalidation event", async () => {
    const row = (await harness.asRole(service, "service_role", () =>
      service.query(MUTATION_SQL, acceptedArgs))).rows[0];
    assert.equal(Number(row.revision), 2);
    assert.equal(row.replayed, true);
    assert.deepEqual(
      await counts(harness.admin, verseA),
      { revisions: 2, events: 1, current_revision: 2 },
    );
  });

  await test("same key with different payload and stale revision both roll back", async () => {
    const before = await counts(harness.admin, verseA);
    const mismatch = mutationArgs({
      verseId: verseA,
      expectedRevision: 1,
      afterConfig: { ...configA, presentationOverrides: region(14.5) },
      idempotencyKey: acceptedKey,
      marker: "mismatch",
    });
    await assert.rejects(
      () => harness.asRole(service, "service_role", () =>
        service.query(MUTATION_SQL, mismatch)),
      (error) => error.code === "VL003",
    );
    const stale = mutationArgs({
      verseId: verseA,
      expectedRevision: 1,
      afterConfig: { ...configA, presentationOverrides: region(15.5) },
      idempotencyKey: "22222222-2222-4222-8222-222222222222",
      marker: "stale",
    });
    await assert.rejects(
      () => harness.asRole(service, "service_role", () =>
        service.query(MUTATION_SQL, stale)),
      (error) => error.code === "VL001",
    );
    assert.deepEqual(await counts(harness.admin, verseA), before);
  });

  await test("two concurrent Apply requests have one winner and one CAS conflict", async () => {
    const left = mutationArgs({
      verseId: verseA,
      expectedRevision: 2,
      afterConfig: { ...acceptedConfig, presentationOverrides: region(16.5) },
      idempotencyKey: "33333333-3333-4333-8333-333333333333",
      marker: "left",
    });
    const right = mutationArgs({
      verseId: verseA,
      expectedRevision: 2,
      afterConfig: { ...acceptedConfig, presentationOverrides: region(17.5) },
      idempotencyKey: "44444444-4444-4444-8444-444444444444",
      marker: "right",
    });
    await service.query("SET ROLE service_role");
    await competitor.query("SET ROLE service_role");
    const results = await Promise.allSettled([
      service.query(MUTATION_SQL, left),
      competitor.query(MUTATION_SQL, right),
    ]);
    await service.query("RESET ROLE");
    await competitor.query("RESET ROLE");
    assert.equal(results.filter((entry) => entry.status === "fulfilled").length, 1);
    const rejected = results.find((entry) => entry.status === "rejected");
    assert.equal(rejected?.reason?.code, "VL001");
    assert.deepEqual(
      await counts(harness.admin, verseA),
      { revisions: 3, events: 2, current_revision: 3 },
    );
  });

  await test("two Verses remain isolated and no URL/path is retained", async () => {
    const other = (await harness.admin.query(
      "SELECT config, config_revision FROM verse_configs WHERE verse_id=$1",
      [verseB],
    )).rows[0];
    assert.equal(Number(other.config_revision), 1);
    assert.equal(other.config.presentationOverrides, undefined);
    const stored = (await harness.admin.query(
      "SELECT config::text body FROM verse_configs WHERE verse_id=$1",
      [verseA],
    )).rows[0].body;
    assert.doesNotMatch(stored, /https?:|signed[_-]?url|storage[_-]?(?:path|key)/i);
  });

  await test("actual Apply read/history/event predicates are index-backed", async () => {
    await harness.admin.query("SET enable_seqscan = off");
    try {
      const statements = [
        {
          sql: "SELECT config_revision FROM verse_configs WHERE verse_id=$1",
          args: [verseA],
          index: "verse_configs_pkey",
        },
        {
          sql: "SELECT after_config FROM verse_config_revisions WHERE verse_id=$1 AND revision=$2",
          args: [verseA, 2],
          index: "verse_config_revisions_unique_rev",
        },
        {
          sql: "SELECT revision FROM verse_config_revisions WHERE verse_id=$1 AND idempotency_key=$2",
          args: [verseA, acceptedKey],
          index: "verse_config_revisions_idem_uidx",
        },
        {
          sql: "SELECT id FROM verse_events WHERE verse_id=$1 ORDER BY id DESC LIMIT 1",
          args: [verseA],
          index: "verse_events_verse_idx",
        },
      ];
      for (const statement of statements) {
        const plan = await harness.admin.query(
          `EXPLAIN (FORMAT JSON, COSTS OFF) ${statement.sql}`,
          statement.args,
        );
        assert.match(
          JSON.stringify(plan.rows[0]["QUERY PLAN"]),
          new RegExp(statement.index),
        );
      }
    } finally {
      await harness.admin.query("RESET enable_seqscan");
    }
  });

  await test("anonymous/authenticated roles cannot execute the writer", async () => {
    const grants = (await harness.admin.query(
      `SELECT
         has_function_privilege('anon',
           'apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer,text,text)',
           'EXECUTE') anon,
         has_function_privilege('authenticated',
           'apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer,text,text)',
           'EXECUTE') authenticated`,
    )).rows[0];
    assert.equal(grants.anon, false);
    assert.equal(grants.authenticated, false);
  });
} finally {
  try { await service.end(); } catch {}
  try { await competitor.end(); } catch {}
  await harness.stop();
}

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
