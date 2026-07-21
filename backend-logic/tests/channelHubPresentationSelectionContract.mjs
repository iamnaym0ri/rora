#!/usr/bin/env node

process.env.SUPABASE_URL ||= "http://localhost:9/offline-test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "offline-test-key";

import assert from "node:assert/strict";
import fs from "node:fs";
import {
  CHANNEL_HUB_PERSISTED_PRESENTATION,
  CHANNEL_HUB_PRESENTATION,
  CHANNEL_HUB_PRESENTATION_OPERATOR,
  channelHubPresentationFlagsSnapshot,
  channelHubSwitchboardEnabled,
  nextChannelHubPresentationRuntimeFlags,
  projectRecipeStatePresentation,
  resolveChannelHubPresentation,
  summarizeRecipeInstanceForPublic,
} from "../verseArch/channelHub/presentationSelection.js";

const {
  makeRecipeInstancePresentationModel,
  makeRecipeInstancePresentationWriter,
} = await import("../verseArch/services/recipeInstanceService.js");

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

async function expectCode(fn, code) {
  await assert.rejects(fn, (error) => error?.code === code);
}

const channelHubInstance = (runtimeFlags = {}) => ({
  id: "11111111-1111-4111-8111-111111111111",
  verse_id: 41,
  recipe_key: "channel_hub",
  archetype_key: "chat_community",
  status: "active",
  runtime_flags: runtimeFlags,
  builder_config: { identity: "must-not-change" },
  config_revision: 19,
  rooms: [{ id: 2 }],
  channels: [{ id: 3 }],
  messages: [{ id: 4 }],
  resources: [{ id: 5 }],
  memberships: [{ id: 6 }],
});

console.log("Channel Hub presentation resolver and writer contract");

await test("missing/false/invalid environment values default to off", () => {
  for (const value of [undefined, "", "0", "false", "yes", "enabled", "garbage"]) {
    assert.equal(channelHubSwitchboardEnabled({ CHANNEL_HUB_SWITCHBOARD_ENABLED: value }), false);
  }
});

await test("current explicit rollout truth values enable the seam", () => {
  for (const value of ["1", "true", "TRUE", "on", " On "]) {
    assert.equal(channelHubSwitchboardEnabled({ CHANNEL_HUB_SWITCHBOARD_ENABLED: value }), true);
  }
});

await test("health projection contains only a boolean and safe default", () => {
  assert.deepEqual(channelHubPresentationFlagsSnapshot({
    CHANNEL_HUB_SWITCHBOARD_ENABLED: "true",
    SECRET: "never-project-this",
  }), {
    switchboardEnabled: true,
    safeDefault: CHANNEL_HUB_PRESENTATION.LEGACY,
  });
});

await test("global kill/off always resolves an active selected instance to legacy", () => {
  const instance = channelHubInstance({
    presentation: { channel_hub: CHANNEL_HUB_PERSISTED_PRESENTATION.SWITCHBOARD_V2 },
  });
  assert.equal(resolveChannelHubPresentation({ instance, switchboardEnabled: false }), CHANNEL_HUB_PRESENTATION.LEGACY);
});

await test("enabled plus the exact persisted value resolves Switchboard", () => {
  const instance = channelHubInstance({ presentation: { channel_hub: "switchboard_v2" } });
  assert.equal(resolveChannelHubPresentation({ instance, switchboardEnabled: true }), CHANNEL_HUB_PRESENTATION.SWITCHBOARD_V2);
});

await test("missing/null/malformed/unknown values fail closed to legacy", () => {
  for (const runtime_flags of [
    {},
    { presentation: null },
    { presentation: [] },
    { presentation: { channel_hub: null } },
    { presentation: { channel_hub: "SWITCHBOARD_V2" } },
    { presentation: { channel_hub: { unsafe: true } } },
    "malformed",
  ]) {
    assert.equal(
      resolveChannelHubPresentation({ instance: channelHubInstance(runtime_flags), switchboardEnabled: true }),
      CHANNEL_HUB_PRESENTATION.LEGACY
    );
  }
});

await test("missing, archived, predefined, and non-Channel-Hub lanes remain unselected", () => {
  assert.equal(resolveChannelHubPresentation({ instance: null, switchboardEnabled: true }), null);
  assert.equal(resolveChannelHubPresentation({
    instance: { ...channelHubInstance({}), status: "archived" },
    switchboardEnabled: true,
  }), null);
  assert.equal(resolveChannelHubPresentation({
    instance: { ...channelHubInstance({}), recipe_key: "hearth" },
    switchboardEnabled: true,
  }), null);
  assert.equal(resolveChannelHubPresentation({
    instance: { status: "active", recipe_key: "predefined", runtime_flags: {} },
    switchboardEnabled: true,
  }), null);
});

await test("two active Channel Hub instances resolve independently", () => {
  const selected = channelHubInstance({ presentation: { channel_hub: "switchboard_v2" } });
  const legacy = { ...channelHubInstance({}), id: "22222222-2222-4222-8222-222222222222", verse_id: 42 };
  assert.equal(resolveChannelHubPresentation({ instance: selected, switchboardEnabled: true }), CHANNEL_HUB_PRESENTATION.SWITCHBOARD_V2);
  assert.equal(resolveChannelHubPresentation({ instance: legacy, switchboardEnabled: true }), CHANNEL_HUB_PRESENTATION.LEGACY);
});

await test("pure set/clear preserves unrelated root and presentation keys", () => {
  const initial = { cohort: "a", nested: { keep: true }, presentation: { other_recipe: "v3" } };
  const selected = nextChannelHubPresentationRuntimeFlags({
    runtimeFlags: initial,
    operation: "set",
    value: "switchboard_v2",
  });
  assert.deepEqual(selected, {
    cohort: "a",
    nested: { keep: true },
    presentation: { other_recipe: "v3", channel_hub: "switchboard_v2" },
  });
  assert.deepEqual(initial, { cohort: "a", nested: { keep: true }, presentation: { other_recipe: "v3" } });
  assert.deepEqual(nextChannelHubPresentationRuntimeFlags({
    runtimeFlags: selected,
    operation: "clear",
  }), initial);
});

await test("pure writer input rejects malformed roots and unsupported values", async () => {
  assert.throws(
    () => nextChannelHubPresentationRuntimeFlags({ runtimeFlags: [], operation: "set", value: "switchboard_v2" }),
    (error) => error?.code === "runtime_flags_malformed"
  );
  assert.throws(
    () => nextChannelHubPresentationRuntimeFlags({ runtimeFlags: {}, operation: "set", value: "future" }),
    (error) => error?.code === "presentation_value_invalid"
  );
});

await test("model uses exact JSONB compare-and-swap and updates only runtime_flags", async () => {
  const calls = [];
  const builder = {
    update(payload) { calls.push(["update", payload]); return this; },
    eq(...args) { calls.push(["eq", ...args]); return this; },
    filter(...args) { calls.push(["filter", ...args]); return this; },
    select(value) { calls.push(["select", value]); return this; },
    async maybeSingle() { return { data: { id: "instance" }, error: null }; },
  };
  const client = { from(table) { calls.push(["from", table]); return builder; } };
  const model = makeRecipeInstancePresentationModel(client);
  const expected = { cohort: "a" };
  const next = { cohort: "a", presentation: { channel_hub: "switchboard_v2" } };
  await model.compareAndSwapRuntimeFlags({
    instanceId: "instance",
    verseId: 41,
    expectedRuntimeFlags: expected,
    nextRuntimeFlags: next,
  });
  assert.deepEqual(calls.find(([name]) => name === "update"), ["update", { runtime_flags: next }]);
  assert.deepEqual(calls.find(([name]) => name === "filter"), ["filter", "runtime_flags", "eq", JSON.stringify(expected)]);
  assert.ok(calls.some((entry) => entry[0] === "eq" && entry[1] === "recipe_key" && entry[2] === "channel_hub"));
  assert.ok(calls.some((entry) => entry[0] === "eq" && entry[1] === "status" && entry[2] === "active"));
});

await test("operational writer retries conflicts, preserves unrelated state, and is idempotent", async () => {
  let instance = channelHubInstance({
    cohort: "a",
    presentation: { other_recipe: "v3" },
  });
  const immutableState = structuredClone({
    builder_config: instance.builder_config,
    config_revision: instance.config_revision,
    rooms: instance.rooms,
    channels: instance.channels,
    messages: instance.messages,
    resources: instance.resources,
    memberships: instance.memberships,
  });
  let conflictOnce = true;
  let casCalls = 0;
  const audits = [];
  const logs = [];
  const model = {
    async compareAndSwapRuntimeFlags({ expectedRuntimeFlags, nextRuntimeFlags }) {
      casCalls += 1;
      if (conflictOnce) {
        conflictOnce = false;
        instance.runtime_flags = { ...instance.runtime_flags, concurrent_writer: { keep: true } };
        return null;
      }
      assert.deepEqual(expectedRuntimeFlags, instance.runtime_flags);
      instance = { ...instance, runtime_flags: structuredClone(nextRuntimeFlags) };
      return structuredClone(instance);
    },
  };
  const writer = makeRecipeInstancePresentationWriter({
    readActiveInstance: async () => structuredClone(instance),
    model,
    audit: async (event) => { audits.push(event); },
    log: { info(fields, message) { logs.push({ fields, message }); } },
  });

  const input = {
    verseId: 41,
    value: "switchboard_v2",
    operator: CHANNEL_HUB_PRESENTATION_OPERATOR,
    confirm: true,
  };
  const selected = await writer.set(input);
  assert.equal(selected.changed, true);
  assert.equal(selected.presentationKey, CHANNEL_HUB_PRESENTATION.SWITCHBOARD_V2);
  assert.deepEqual(instance.runtime_flags, {
    cohort: "a",
    concurrent_writer: { keep: true },
    presentation: { other_recipe: "v3", channel_hub: "switchboard_v2" },
  });
  assert.deepEqual({
    builder_config: instance.builder_config,
    config_revision: instance.config_revision,
    rooms: instance.rooms,
    channels: instance.channels,
    messages: instance.messages,
    resources: instance.resources,
    memberships: instance.memberships,
  }, immutableState);
  assert.equal(casCalls, 2);
  assert.equal(audits.length, 1);
  assert.equal(logs.length, 1);
  assert.equal(JSON.stringify(audits).includes("runtime_flags"), false);
  assert.equal(JSON.stringify(logs).includes("concurrent_writer"), false);

  const replay = await writer.set(input);
  assert.equal(replay.changed, false);
  assert.equal(casCalls, 2);
  assert.equal(audits.length, 1);

  const cleared = await writer.clear({
    verseId: 41,
    operator: CHANNEL_HUB_PRESENTATION_OPERATOR,
    confirm: true,
  });
  assert.equal(cleared.changed, true);
  assert.equal(cleared.presentationKey, CHANNEL_HUB_PRESENTATION.LEGACY);
  assert.deepEqual(instance.runtime_flags, {
    cohort: "a",
    concurrent_writer: { keep: true },
    presentation: { other_recipe: "v3" },
  });
  const clearReplay = await writer.clear({
    verseId: 41,
    operator: CHANNEL_HUB_PRESENTATION_OPERATOR,
    confirm: true,
  });
  assert.equal(clearReplay.changed, false);
});

await test("unauthorized and wrong-recipe mutations are denied", async () => {
  const writer = makeRecipeInstancePresentationWriter({
    readActiveInstance: async () => ({ ...channelHubInstance({}), recipe_key: "hearth" }),
    model: { compareAndSwapRuntimeFlags: async () => assert.fail("must not write") },
    audit: async () => assert.fail("must not audit"),
    log: { info: () => assert.fail("must not log") },
  });
  await expectCode(() => writer.set({
    verseId: 41,
    value: "switchboard_v2",
    operator: { type: "owner", purpose: "layout" },
    confirm: true,
  }), "presentation_operator_forbidden");
  await expectCode(() => writer.set({
    verseId: 41,
    value: "switchboard_v2",
    operator: CHANNEL_HUB_PRESENTATION_OPERATOR,
    confirm: true,
  }), "presentation_recipe_mismatch");
});

await test("public recipe projection excludes raw and nested operational flags", () => {
  const instance = channelHubInstance({
    presentation: { channel_hub: "switchboard_v2" },
    arbitrary_internal: { sentinel: "NEVER_PUBLIC", secret: "also-never" },
  });
  const response = {
    recipe_instance: summarizeRecipeInstanceForPublic(instance),
    ...projectRecipeStatePresentation(instance, { switchboardEnabled: true }),
  };
  assert.equal(response.presentationKey, CHANNEL_HUB_PRESENTATION.SWITCHBOARD_V2);
  assert.equal(Object.hasOwn(response.recipe_instance, "runtime_flags"), false);
  assert.equal(JSON.stringify(response).includes("NEVER_PUBLIC"), false);
  assert.equal(JSON.stringify(response).includes("arbitrary_internal"), false);
});

await test("recipe-state handler uses the sanitized projection and one resolved top-level key", () => {
  const source = fs.readFileSync(
    new URL("../verseArch/verseService.js", import.meta.url),
    "utf8"
  );
  assert.ok(source.includes("out.recipe_instance      = summarizeRecipeInstanceForPublic(instance)"));
  assert.ok(source.includes("out.presentationKey      = projectRecipeStatePresentation(instance).presentationKey"));
  assert.ok(source.includes("presentationKey: null"));
  assert.equal(source.includes("function summarizeRecipeInstance("), false);
});

await test("public health exposes safe presentation state without raw environment contents", () => {
  const source = fs.readFileSync(new URL("../server.js", import.meta.url), "utf8");
  assert.ok(source.includes("channelHubPresentation: channelHubPresentationFlagsSnapshot()"));
  assert.equal(source.includes("CHANNEL_HUB_SWITCHBOARD_ENABLED:"), false);
});

await test("clearing the key or applying global kill restores legacy without mutation", () => {
  const selectedFlags = { keep: true, presentation: { channel_hub: "switchboard_v2" } };
  const instance = channelHubInstance(selectedFlags);
  const before = structuredClone(instance);
  assert.equal(resolveChannelHubPresentation({ instance, switchboardEnabled: false }), CHANNEL_HUB_PRESENTATION.LEGACY);
  assert.deepEqual(instance, before);
  const cleared = nextChannelHubPresentationRuntimeFlags({ runtimeFlags: selectedFlags, operation: "clear" });
  assert.deepEqual(cleared, { keep: true });
  assert.equal(resolveChannelHubPresentation({
    instance: channelHubInstance(cleared),
    switchboardEnabled: true,
  }), CHANNEL_HUB_PRESENTATION.LEGACY);
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`Failures: ${failures.join(", ")}`);
  process.exit(1);
}
