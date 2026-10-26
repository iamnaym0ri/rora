#!/usr/bin/env node
// Command Panel V2 — Phase 4 section-rebuild contract checks.
// Pure: no network, database, browser, or filesystem writes.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  OperationalTelemetryReadError,
  readOperationalTelemetry,
} from "../../rora-frontend/src/commands/operationalTelemetry.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const require = createRequire(import.meta.url);
const compilerContract = require(resolve(ROOT, "backend-logic/verseArch/templateCompiler/commandPanelContract.cjs"));
const catalog = require(resolve(ROOT, "backend-logic/verseArch/templateCompiler/diversityCatalog.cjs"));
const panelContract = await import(pathToFileURL(resolve(ROOT, "rora-frontend/src/commands/commandPanelContract.js")).href);
const metricGrid = await import(pathToFileURL(resolve(ROOT, "rora-frontend/src/blocks/features/commandPanelMetricGrid.js")).href);
const { buildDestinationBehaviour } = await import("./commandPanelFreeze/destinations.mjs");
const verseModel = await import(pathToFileURL(resolve(ROOT, "backend-logic/verseArch/verseModel.js")).href);
const { verseMemberNoteSchema } = await import(pathToFileURL(resolve(ROOT, "backend-logic/verseArch/schemas/verseMemberNoteSchema.js")).href);

const source = (path) => readFileSync(resolve(ROOT, path), "utf8");
let passed = 0;
function check(label, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${label}`);
}
async function checkAsync(label, fn) {
  await fn();
  passed += 1;
  console.log(`PASS ${label}`);
}

await checkAsync("the shared read boundary returns Phase 3 envelopes by identity", async () => {
  const telemetry = {
    available: true,
    historyStartsAt: null,
    rows: [{ values: { value: { state: "ok", value: 0 } } }],
  };
  const calls = [];
  const transport = {
    async get(url, options) {
      calls.push([url, options]);
      return { data: { telemetry } };
    },
  };
  const read = await readOperationalTelemetry({ transport, verseId: 41, scope: "analytics", window: "7d" });
  assert.equal(read, telemetry);
  assert.deepEqual(calls, [["/verses/41/operational-telemetry", { params: { scope: "analytics", window: "7d" } }]]);
});

await checkAsync("a transport failure remains unavailable and cannot become numeric zero", async () => {
  const transport = {
    async get() {
      const error = new Error("forced");
      error.response = { status: 503, data: { error: "Forced telemetry outage", traceId: "phase4-test" } };
      throw error;
    },
  };
  await assert.rejects(
    readOperationalTelemetry({ transport, verseId: 41 }),
    (error) => error instanceof OperationalTelemetryReadError
      && error.reason === "read_failed"
      && error.message === "Forced telemetry outage"
      && !Object.hasOwn(error, "value"),
  );
});

check("all seven recipes declare the migrated operational-control volume", () => {
  const actual = {};
  for (const definition of Object.values(catalog.ARCHETYPE_DEFINITIONS)) {
    for (const [recipeKey, recipe] of Object.entries(definition?.recipes || {})) {
      const capabilities = compilerContract.buildCommandPanelCapabilities(recipeKey, recipe);
      actual[recipeKey] = capabilities.operationalControls.reduce((sum, control) => sum + control.commandIds.length, 0);
    }
  }
  // SHEET ELIMINATION raised these deliberately. Every increase is a command
  // that used to hand off to a sheet and now renders as a declared control
  // surface, so it had to be named by a control to be reachable in the panel.
  // The three recipes with no sheet destinations are unchanged, which is the
  // check that the increase is migration and not drift.
  //
  //   hearth       4 -> 7   + comms:invite, moderation:report-verse, audit:history
  //   open_hours   4 -> 7   + the same three
  //   channel_hub  6 -> 13  + comms:request-access, moderation:report-channel,
  //                           moderation:report-verse, nav:open-rules,
  //                           audit:history, moderation:queue,
  //                           moderation:restricted-channels
  //   reader       3 -> 4   + reader:report-archive
  //   discovery_loop / collection_atlas / showcase_wall — unchanged, they have
  //   no sheet-shaped rows at all.
  //
  // 2026-08-27, +1 on the three recipes that have invites: `access:invite-links`
  // joined the `access` group beside `comms:invite`. It is not a sheet
  // migration — there was no sheet — it is the missing half of a revoke
  // endpoint that had existed since invites shipped with nothing able to
  // enumerate what there was to revoke. The four recipes WITHOUT an invite
  // plane are unchanged, which is the check that this is the new control and
  // not drift.
  //
  //   hearth       7 -> 8
  //   open_hours   7 -> 8
  //   channel_hub  13 -> 14
  //
  // 2026-10-26, VERSE-B6S2 CP-04 (S2-17, owner O1/O3): Reader and Showcase
  // declare the shared invite mint and ledger in Members, and Showcase its
  // member report entry. The HTTP side already served every recipe; only the
  // declarations were missing. Channel Hub and the other four are unchanged,
  // which is the check that this is the declared delta and not drift.
  //
  //   reader         4 -> 6   + comms:invite, access:invite-links
  //   showcase_wall  1 -> 4   + comms:invite, access:invite-links, showcase:report-wall
  //
  // 2026-10-26, VERSE-B6S2 CP-07 (C6-S2-DECL applied, turn 29, owner O13):
  // Showcase's wall operations become reachable from the panel. Every command
  // already existed (search-only); only the declarations are new. Channel Hub's
  // autoFocus removal changes no command, so every other recipe is unchanged.
  //
  //   showcase_wall  4 -> 10  + showcase:edit-statement, showcase:share-wall,
  //                             showcase:open-works, showcase:open-sets,
  //                             showcase:open-materials, showcase:add-material
  assert.deepEqual(actual, {
    hearth: 8,
    open_hours: 8,
    discovery_loop: 3,
    collection_atlas: 2,
    channel_hub: 14,
    reader: 6,
    showcase_wall: 10,
  });
});

check("Verse Home, Verse Logs, Recipe Controls, and Setup are compiler-declared embedded sections", () => {
  for (const definition of Object.values(catalog.ARCHETYPE_DEFINITIONS)) {
    for (const [recipeKey, recipe] of Object.entries(definition?.recipes || {})) {
      const capabilities = compilerContract.buildCommandPanelCapabilities(recipeKey, recipe);
      const byKey = new Map(capabilities.sections.map((section) => [section.key, section]));
      assert.equal(byKey.get("overview")?.label, "Verse Home", recipeKey);
      assert.equal(byKey.get("overview")?.supply, "embedded", recipeKey);
      assert.equal(byKey.get("logs")?.label, "Verse Logs", recipeKey);
      assert.equal(byKey.get("logs")?.supply, "embedded", recipeKey);
      assert.equal(byKey.get("logs")?.actorCapability, "verse.settings.manage", recipeKey);
      assert.equal(byKey.get("recipe")?.supply, "embedded", recipeKey);
      assert.equal(byKey.get("setup")?.supply, "embedded", recipeKey);
    }
  }
});

check("stored manifests normalize Phase 4 embedded sections without a recipe branch", () => {
  const sections = panelContract.readCommandPanelSections({
    runtime: {
      commandPanel: {
        capabilities: {
          sections: [
            { key: "overview", label: "Overview", groups: ["navigation"] },
            { key: "recipe", label: "Recipe", groups: ["recipe"] },
            { key: "setup", label: "Setup", groups: ["setup"] },
          ],
        },
      },
    },
  });
  const byKey = new Map(sections.map((section) => [section.key, section]));
  assert.equal(byKey.get("overview")?.label, "Verse Home");
  assert.equal(byKey.get("overview")?.supply, "embedded");
  assert.equal(byKey.get("logs")?.label, "Verse Logs");
  assert.equal(byKey.get("logs")?.supply, "embedded");
  assert.equal(byKey.get("logs")?.actorCapability, "verse.settings.manage");
  assert.equal(byKey.get("recipe")?.supply, "embedded");
  assert.equal(byKey.get("setup")?.supply, "embedded");
});

check("metric grids select only complete rows", () => {
  assert.equal(metricGrid.completeMetricGridColumns(7), 7);
  assert.equal(metricGrid.completeMetricGridColumns(8), 4);
  assert.equal(metricGrid.completeMetricGridColumns(14), 7);
  assert.equal(metricGrid.completeMetricGridColumns(15), 5);
  assert.equal(metricGrid.completeMetricGridColumns(11), 11);
});

check("metric breakdowns exist only for dimensions declared by the recipe contract", () => {
  const slicedRows = [
    {
      metricKey: "entity.messages.count",
      sliced: true,
      coordinate: { kind: "channel", key: "general" },
      values: { value: { state: "ok", value: 3 } },
    },
  ];
  assert.deepEqual(metricGrid.declaredMetricBreakdowns([], slicedRows), [],
    "undeclared structure must be omitted even if a stale sliced row is present");

  const declared = metricGrid.declaredMetricBreakdowns([
    { key: "channel", label: "Channel", values: { general: "general" } },
  ], slicedRows);
  assert.equal(declared.length, 1);
  assert.equal(declared[0].dimension.key, "channel");
  assert.deepEqual(declared[0].rows, slicedRows);
});

check("rendering primitives preserve zero, unavailable, not-applicable, and no-history states", () => {
  const rendering = source("rora-frontend/src/blocks/features/commandPanelTelemetry.jsx");
  assert.match(rendering, /data-value-state=\{state\}/);
  assert.match(rendering, /state === "ok" \? formatTelemetryValue/);
  // NAMING AND TONE PASS. This used to pin the literal expression
  //   state === "not_applicable" ? "n/a" : "Unavailable"
  // which made the GUARANTEE — that a non-ok value is visibly distinct and is
  // never rendered as a number — depend on one ternary staying written that way.
  // The stand-in word is now chosen by tone, so the assertion checks the
  // property instead: `ok` formats, everything else substitutes a word, and the
  // three non-ok tones substitute DIFFERENT words so a person can tell "nothing
  // recorded yet" from "we couldn't read it".
  assert.match(rendering, /: telemetryToneWord\(envelope\)/,
    "a non-ok value substitutes a word rather than a number");
  assert.doesNotMatch(rendering, /envelope\.value\s*\|\|\s*0/);

  const words = [...rendering.matchAll(/\[TELEMETRY_TONE\.[A-Z_]+\]: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(words.length >= 3, `expected a word per non-ok tone, saw ${words.length}`);
  assert.equal(new Set(words).size, words.length,
    `the tones must not share a word — saw ${JSON.stringify(words)}`);

  // The three-state contract itself is unchanged and stays the thing other
  // surfaces key off; tone is additive beside it.
  assert.match(rendering, /if \(envelope\.state === "ok"\) return "ok";/);
  assert.match(rendering, /if \(envelope\.state === "not_applicable"\) return "not_applicable";/);
  assert.match(rendering, /return "unavailable";/);
  assert.match(rendering, /data-value-tone=\{tone\}/);

  // A Verse with no history says so, and says it is expected.
  assert.match(rendering, /data-history-state="none"/);
  assert.match(rendering, /<strong>Nothing to show over time yet<\/strong>/);
});

// NAMING AND TONE PASS — every reason a payload can carry must have a tone.
//
// The four kinds of silence were distinguishable in the PAYLOAD from the start
// and indistinguishable on SCREEN: everything that was not `ok` rendered the
// word "Unavailable" in pink. Tone fixes that by mapping `reason` to one of
// four treatments — which means an UNMAPPED reason silently falls back to
// `failed`, and a brand-new Verse gets told something is broken.
//
// That already happened once inside this pass: the heartbeat and probe planes
// have their own reason vocabularies, `platform_heartbeat_started_after_window`
// was not in the map, and a Verse younger than its telemetry window rendered
// "Couldn't read" over its coverage — the heartbeat's own youth shown as an
// outage, which is the exact thing that reason token exists to prevent.
//
// So this asserts the RELATION rather than a list: every reason constant the
// three producing vocabularies define must appear in the renderer's tone map.
await checkAsync("every reason the payload can carry is mapped to one of the four tones", async () => {
  const rendering = source("rora-frontend/src/blocks/features/commandPanelTelemetry.jsx");

  const toneBlock = rendering.split("const REASON_TONE = Object.freeze({")[1]?.split("});")[0];
  assert.ok(toneBlock, "REASON_TONE is where this test thinks it is");
  const mapped = new Set([...toneBlock.matchAll(/^\s{2}([a-z_]+):/gm)].map((m) => m[1]));

  const copyBlock = rendering.split("const VALUE_REASON_COPY = Object.freeze({")[1]?.split("});")[0];
  assert.ok(copyBlock, "VALUE_REASON_COPY is where this test thinks it is");
  const explained = new Set([...copyBlock.matchAll(/^\s{2}([a-z_]+):/gm)].map((m) => m[1]));

  const { VALUE_REASON } = await import("../roraArch/contracts/valueState.js");
  const { COVERAGE_REASON } = await import("../verseArch/platformHeartbeat/platformHeartbeatContract.js");
  const { PROBE_FRESHNESS_REASON } = await import("../verseArch/platformProbe/platformProbeContract.js");

  const produced = new Set([
    ...Object.values(VALUE_REASON),
    ...Object.values(COVERAGE_REASON),
    ...Object.values(PROBE_FRESHNESS_REASON),
  ].filter((value) => typeof value === "string"));

  const untoned = [...produced].filter((reason) => !mapped.has(reason)).sort();
  assert.deepEqual(untoned, [],
    `these reasons have no tone and would render as a failure: ${untoned.join(", ")}`);

  const unexplained = [...produced].filter((reason) => !explained.has(reason)).sort();
  assert.deepEqual(unexplained, [],
    `these reasons have no plain-language sentence: ${unexplained.join(", ")}`);

  // And the tone vocabulary itself stays four — a fifth would need a colour and
  // a word, and neither is derivable.
  const toneBlockNames = rendering.split("export const TELEMETRY_TONE = Object.freeze({")[1]?.split("});")[0];
  const tones = [...toneBlockNames.matchAll(/^\s{2}([A-Z_]+):/gm)].map((m) => m[1]);
  assert.deepEqual(tones, ["OK", "PENDING", "NOT_HERE", "FAILED"]);
});

check("the freeze classifier follows the shared read route and visible states", () => {
  const behaviour = buildDestinationBehaviour();
  for (const destination of [
    behaviour.embedded.overview,
    behaviour.embedded.insights,
    // SHEET ELIMINATION — these two moved from sheets to embedded sections.
    // The property being protected is unchanged and still worth protecting:
    // both read the ONE shared telemetry route and render the visible states
    // rather than substituting a zero.
    behaviour.embedded.analytics,
    behaviour.embedded.diagnostics,
  ]) {
    assert.ok(destination.http.direct.some((call) => (
      call.method === "GET" && call.url === "/verses/:x/operational-telemetry"
    )));
    assert.equal(destination.http.direct.some((call) => call.method === "POST"), false);
    assert.equal(destination.outcome.inlineError, true);
    assert.equal(destination.outcome.busyState, true);
  }
  // PHASE 7.1 §7.1 — `ROLE_DELETE` added. This list is a FROZEN SNAPSHOT of what
  // crosses the confirmation boundary in the Members section, and Phase 6
  // deliberately put role deletion through that same boundary. Phase 7 found
  // this red and left it red so it stayed visible rather than being fixed
  // invisibly inside an unrelated phase; this is the named repair.
  //
  // It is an AUDIT MISMATCH, not a behaviour regression: the boundary widened
  // on purpose, the expectation did not follow, and the property this
  // assertion protects — that every destructive Members action is confirmed and
  // nothing else is — is exactly as strong with the sixth entry as with five.
  //
  // VERSE-B6S2 CP03-FREEZE-04 (26 Oct 2026): android's members task pages moved
  // this boundary into the pages themselves. Every member action and the role
  // removal now pass an in-page review step ("Review change" -> "Confirm
  // change"; "Remove role" -> the removal page) instead of the shared
  // confirmDestructive map. The freeze records the same value. Which actions
  // cross it is checked per action by the execution contract's [confirmation]
  // checks, which also prove a direct submit still fails.
  assert.deepEqual(behaviour.embedded.members.confirmation, {
    mechanism: "reviewStep",
    actions: ["setConfirm", "setRemoving"],
    prompts: [],
  });
});

check("Insights and stats no longer call legacy analytics or moderation summaries", () => {
  const rendering = [
    source("rora-frontend/src/blocks/features/commandPanelInsightsSection.jsx"),
    source("rora-frontend/src/blocks/features/actionSheetBlock.jsx"),
    // SHEET ELIMINATION — the Verse/channel stats rendering moved out of the
    // sheet host and into the embedded Analytics section. The file follows the
    // code; the two properties asserted below are unchanged.
    source("rora-frontend/src/blocks/features/commandPanelTelemetrySections.jsx"),
  ].join("\n");
  assert.doesNotMatch(rendering, /analytics\/summary/);
  assert.doesNotMatch(rendering, /getModerationSummary/);
  assert.doesNotMatch(rendering, /buildRecipeStatsRows/);

  // PHASE 5c — one deliberate diff, and the property it protects is STRONGER
  // than before, not weaker.
  //
  // Phase 4 asserted the copy "No Verse-wide value is substituted", which was
  // how the Channel Stats sheet refused to approximate a channel number while
  // Phase 3 had no channel coordinate. That coordinate now exists, so the sheet
  // renders REAL per-channel values and the refusal is paid rather than
  // repeated. What must not come back is the thing the copy was there to
  // prevent: a Verse-wide total standing in for a channel's number.
  //
  // So the assertion moves from "the refusal is printed" to the two facts that
  // make a substitution impossible — only declared dimensions create sections,
  // and each section renders only rows the server marked as slices of that same
  // dimension. No recipe-specific concept is printed when it is undeclared.
  assert.match(rendering, /dimensionSections\.map/,
    "the renderer must be driven by the declared dimension collection");
  assert.match(rendering, /data-dimension=\{dimension\.key\}/,
    "each rendered breakdown must retain its contract identity");
  assert.doesNotMatch(rendering, /channel-stats-not-applicable|This recipe has no channels/,
    "an undeclared channel concept must not appear as explanatory UI");
  assert.doesNotMatch(rendering, /coordinate\?\.kind === "channel"/,
    "the shared renderer must not contain a Channel Hub branch");
});

check("member history reuses the audit stream and historical roster reads are owner opt-in", () => {
  const members = source("rora-frontend/src/blocks/features/commandPanelMembersSection.jsx");
  const service = source("backend-logic/verseArch/verseService.js");
  const routes = source("backend-logic/verseArch/moderationRoutes.js");
  // Either quote style (the members task pages write single quotes); the read
  // is still the owner's opt-in.
  assert.match(members, /(?:isOwner|owner) \? \{ include_historical: ["']true["'] \}/);
  assert.match(members, /REFRESH_VERSE_MEMBERS/);
  assert.match(service, /access\.isOwner === true && req\.query\.include_historical === "true"/);
  assert.match(routes, /\/:id\/members\/:subaccountId\/notes/);
  assert.match(routes, /recordVerseAuditEvent/);
});

await checkAsync("historical roster opt-in returns status while the default remains active-only", async () => {
  const memberships = [
    { id: 1, verse_id: 41, user_id: 10, subaccount_id: 100, role: "member", status: "active", joined_at: "2026-01-01T00:00:00Z" },
    { id: 2, verse_id: 41, user_id: 11, subaccount_id: 101, role: "member", status: "left", joined_at: "2026-01-02T00:00:00Z" },
    { id: 3, verse_id: 41, user_id: 12, subaccount_id: 102, role: "member", status: "banned", joined_at: "2026-01-03T00:00:00Z" },
  ];
  const subaccounts = memberships.map((row) => ({
    id: row.subaccount_id,
    user_id: row.user_id,
    verse_id: row.verse_id,
    profiledata: { displayName: `Member ${row.user_id}` },
  }));
  const makeDb = () => ({
    from(table) {
      let rows = table === "verse_memberships" ? memberships : subaccounts;
      const query = {
        select() { return query; },
        eq(column, value) { rows = rows.filter((row) => String(row[column]) === String(value)); return query; },
        in(column, values) { rows = rows.filter((row) => values.map(String).includes(String(row[column]))); return query; },
        order(column) { rows = [...rows].sort((left, right) => String(left[column]).localeCompare(String(right[column]))); return query; },
        then(resolvePromise, rejectPromise) {
          return Promise.resolve({ data: rows.map((row) => ({ ...row })), error: null }).then(resolvePromise, rejectPromise);
        },
      };
      return query;
    },
  });
  const active = await verseModel.listVerseMembershipsForRail({ verseId: 41 }, makeDb());
  const historical = await verseModel.listVerseMembershipsForRail({ verseId: 41, includeHistorical: true }, makeDb());
  assert.deepEqual(active.map((row) => row.status), ["active"]);
  assert.deepEqual(historical.map((row) => row.status), ["active", "left", "banned"]);
});

check("owner notes are bounded, non-empty, and strict", () => {
  assert.equal(verseMemberNoteSchema.safeParse({ note: "Follow up after timeout" }).success, true);
  assert.equal(verseMemberNoteSchema.safeParse({ note: "" }).success, false);
  assert.equal(verseMemberNoteSchema.safeParse({ note: "x".repeat(281) }).success, false);
  assert.equal(verseMemberNoteSchema.safeParse({ note: "ok", actor_user_id: 99 }).success, false);
});

check("H14 exposes partial placement while retaining the primary resource", () => {
  const resources = source("backend-logic/verseArch/resources/verseResourceService.js");
  assert.match(resources, /state: "partially_applied"/);
  assert.match(resources, /applied: \["resource_created"\]/);
  assert.match(resources, /notApplied: \["requested_placement_attached"\]/);
  assert.doesNotMatch(resources, /H14[\s\S]{0,500}deleteResource/);
});

check("resource removal semantics name deleted bytes, links, and absent restore", () => {
  const resources = source("backend-logic/verseArch/resources/verseResourceService.js");
  assert.match(resources, /resourceRow: "soft_deleted"/);
  // SR-TEST-INH-01 (turn 29), restated with evidence: since c326823e (9 Sep)
  // the removal names a THIRD byte state, `retained_current_reference` (bytes
  // kept because a current reference still holds them), and both parts follow
  // the one fenced cleanup. The answers are proven on postgres:17 (resource
  // integrity P8 / P11 `removal`).
  assert.match(resources, /storedBytes: cleanup\.completed \? \(finalRow\.metadata\?\.bytesDisposition === 'retained_current_reference' \? 'retained_current_reference' : 'deleted'\) : "cleanup_retry_required"/);
  assert.match(resources, /placementLinks: cleanup\.completed \? "deleted" : "cleanup_retry_required"/);
  assert.match(resources, /restoreAvailableHere: false/);
});

check("H32 reset depends on scope identity and both susceptible wrappers stabilize their loaders", () => {
  const shared = source("rora-frontend/src/blocks/features/RecipeResourceMaterials.jsx");
  const hearth = source("rora-frontend/src/blocks/features/HearthRoomMaterials.jsx");
  const openHours = source("rora-frontend/src/blocks/features/OpenHoursResourceMaterials.jsx");
  assert.match(shared, /setAttachOpen\(false\);[\s\S]*?\}, \[verseId, scopeType, scopeId\]\);/);
  assert.match(shared, /confirmDestructive\(DESTRUCTIVE_ACTION\.RESOURCE_DETACH/);
  assert.match(hearth, /const loadResources = useCallback\(/);
  assert.match(openHours, /const loadOpenHoursResources = useCallback\(/);
  assert.match(openHours, /const loadCadenceResources = useCallback\(/);
});

check("Channel Hub exposes the existing authenticated archive route through its edit control", () => {
  const sheet = source("rora-frontend/src/blocks/features/actionSheetBlock.jsx");
  assert.match(sheet, /data-role="channel-archive"/);
  assert.match(sheet, /axios\.delete\(`/);
  assert.match(sheet, /CHANNEL_ARCHIVE/);
});

console.log(`Command Panel Phase 4 contract — ${passed}/${passed} checks passed`);
