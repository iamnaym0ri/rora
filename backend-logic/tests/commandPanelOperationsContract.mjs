#!/usr/bin/env node
// Command Panel V2 — Phase 2 operations-contract build gate.
// Pure: no network, database, browser, or filesystem writes.

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  ARCHETYPE_BY_RECIPE,
  DESIGN_AUTHORITY_STATES,
  RECIPE_LAYOUT_PAIRS,
  RETIRED_RECIPE_KEYS,
  buildContext,
  generateMatrix,
} from "./commandPanelFreeze/contexts.mjs";
import { buildInventory } from "./commandPanelFreeze/inventory.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const require = createRequire(import.meta.url);
// import() takes a URL: a bare absolute path is refused on Windows ("protocol 'c:'").
const importFromRoot = (relativePath) => import(pathToFileURL(resolve(ROOT, relativePath)).href);
const compilerContract = require(resolve(ROOT, "backend-logic/verseArch/templateCompiler/commandPanelContract.cjs"));
const catalog = require(resolve(ROOT, "backend-logic/verseArch/templateCompiler/diversityCatalog.cjs"));
const registry = await importFromRoot("rora-frontend/src/commands/commandRegistry.js");
const panelContract = await importFromRoot("rora-frontend/src/commands/commandPanelContract.js");
const authority = await importFromRoot("rora-frontend/src/commands/verseAuthority.js");
const resourcesCore = await importFromRoot("rora-frontend/src/api/verseResourcesCore.js");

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

function manifestFor(recipeKey, archetype, capabilities) {
  return {
    recipe: { key: recipeKey },
    archetype,
    isSelfVerse: true,
    runtime: {
      blockMode: "self_verse",
      commandPanel: {
        contractVersion: compilerContract.CONTRACT_VERSION,
        enabled: true,
        recipeKey,
        archetype,
        capabilities,
      },
    },
  };
}

function unionCommandsForRecipe(recipeKey) {
  const pair = RECIPE_LAYOUT_PAIRS.find((item) => item.recipeKey === recipeKey)
    || { recipeKey, layoutId: null };
  const byId = new Map();
  let manifest = null;
  for (const designAuthority of DESIGN_AUTHORITY_STATES) {
    for (const fixture of [
      { role: { key: "owner", value: "owner" }, ownership: "owner" },
      { role: { key: "mod", value: "mod" }, ownership: "legacy" },
      { role: { key: "member", value: "member" }, ownership: "legacy" },
    ]) {
      const context = buildContext({
        recipeKey,
        layoutId: pair.layoutId,
        role: fixture.role,
        lifecycle: "active",
        designAuthority,
        panelEnabled: true,
        ownership: fixture.ownership,
      });
      manifest ||= context.manifest;
      for (const command of registry.getVerseCommands(context)) byId.set(command.id, command);
    }
  }
  return { manifest, commands: Array.from(byId.values()) };
}

const recipeKeys = Object.keys(ARCHETYPE_BY_RECIPE).sort();

check("all seven catalog recipes satisfy declared section and control supply", () => {
  assert.equal(recipeKeys.length, 7);
  for (const recipeKey of recipeKeys) {
    const result = panelContract.validateCommandPanelSupply(unionCommandsForRecipe(recipeKey));
    assert.equal(result.valid, true, `${recipeKey}: ${result.errors.map((error) => error.message).join("; ")}`);
  }
});

check("every recipe declares the four Phase 2 structured value kinds", () => {
  for (const [archetypeKey, definition] of Object.entries(catalog.ARCHETYPE_DEFINITIONS)) {
    for (const [recipeKey, recipe] of Object.entries(definition?.recipes || {})) {
      const capabilities = compilerContract.buildCommandPanelCapabilities(recipeKey, recipe);
      assert.ok(capabilities.countableEntities.length > 0, `${recipeKey} has no countable entities`);
      assert.ok(capabilities.attachmentScopes.length > 0, `${recipeKey} has no attachment scopes`);
      assert.ok(capabilities.operationalControls.length > 0, `${recipeKey} has no operational controls`);
      assert.ok(capabilities.healthSignals.length > 0, `${recipeKey} has no health signals`);
      assert.ok(capabilities.sections.length > 0, `${recipeKey} has no derived sections`);
      assert.equal(ARCHETYPE_BY_RECIPE[recipeKey], archetypeKey);
    }
  }
});

check("declared-but-unsupplied sections fail the build gate", () => {
  const capabilities = compilerContract.buildCommandPanelCapabilities("test_recipe", {
    commandPanelCapabilities: {
      recipe: false,
      owner: false,
      moderation: false,
      support: true,
      stats: false,
      design: false,
      setup: false,
      diagnostics: false,
      countableEntities: [{ key: "records", singularLabel: "Record", pluralLabel: "Records" }],
      attachmentScopes: [{ key: "verse", label: "Attach Verse", scopeType: "verse", target: { kind: "none" } }],
      operationalControls: [{ key: "library", label: "Library", commandIds: ["resources:open-library"] }],
      healthSignals: [{ key: "record-reads", label: "Record reads", kind: "read" }],
    },
  });
  const manifest = manifestFor("test_recipe", "test_archetype", capabilities);
  const commands = registry.getVerseCommands({
    manifest,
    rawPayload: { verse: { id: 1, status: "active", is_self_verse: true } },
    verseId: 1,
    viewerUserId: 1,
    ownerUserId: 1,
    membership: { role: "owner", status: "active" },
    role: "owner",
  });
  const result = panelContract.validateCommandPanelSupply({ manifest, commands });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.code === "DECLARED_SECTION_UNSUPPLIED" && error.section === "support"));
});

check("a hypothetical eighth recipe configures a working panel without panel edits", () => {
  const capabilities = compilerContract.buildCommandPanelCapabilities("test_recipe", {
    commandPanelCapabilities: {
      navigation: true,
      communication: true,
      resources: true,
      recipe: false,
      owner: false,
      moderation: false,
      support: false,
      stats: false,
      design: false,
      setup: false,
      verse: true,
      diagnostics: true,
      countableEntities: [{ key: "records", singularLabel: "Record", pluralLabel: "Records" }],
      attachmentScopes: [{ key: "verse", label: "Attach Verse", scopeType: "verse", target: { kind: "none" } }],
      operationalControls: [{ key: "library", label: "Library", commandIds: ["resources:open-library"] }],
      healthSignals: [
        { key: "record-writes", label: "Record writes", kind: "write" },
        { key: "record-reads", label: "Record reads", kind: "read" },
      ],
      memberAccount: { state: "not_applicable", reason: "No account surface is part of this recipe." },
      memberMessaging: { state: "deferred" },
      sectionStates: { support: "not_applicable" },
    },
  });
  const manifest = manifestFor("test_recipe", "test_archetype", capabilities);
  const input = {
    manifest,
    rawPayload: { verse: { id: 8, status: "active", is_self_verse: true, archetype: "test_archetype" } },
    verseId: 8,
    viewerUserId: 8,
    ownerUserId: 8,
    membership: { role: "owner", status: "active" },
    role: "owner",
  };
  const commands = registry.getVerseCommands(input);
  const actor = registry.getVerseCommandsContext(input).actor;
  const supply = panelContract.validateCommandPanelSupply({ manifest, commands });
  assert.equal(supply.valid, true, supply.errors.map((error) => error.message).join("; "));
  const sections = panelContract.resolveCommandPanelSections({
    manifest,
    commands,
    canActor: (capability) => authority.can(actor, capability),
    isInsider: actor.isInsider,
  });
  assert.deepEqual(sections.map((section) => section.key), ["overview", "resources", "members", "diagnostics"]);
  assert.ok(commands.some((command) => command.id === "resources:open-library"));
});

// SHEET ELIMINATION — the exit test's decisive clause.
//
// Phase 2 proved a synthetic eighth recipe could configure sections, rows and
// capabilities with zero panel edits. It could not reach CONTROLS, because a
// control was three fields and a button. This is the same proof extended to a
// declared SURFACE: a field, a dynamic option source, a static enum, a derived
// value and a submit — the whole vocabulary — declared by a recipe that does
// not exist, compiled by the shared contract, with no panel file naming it.
check("a synthetic eighth recipe declares a working control surface with no panel edits", () => {
  const capabilities = compilerContract.buildCommandPanelCapabilities("test_recipe", {
    commandPanelCapabilities: {
      navigation: true,
      communication: true,
      resources: true,
      recipe: true,
      owner: true,
      verse: true,
      countableEntities: [{ key: "records", singularLabel: "Record", pluralLabel: "Records" }],
      attachmentScopes: [{ key: "verse", label: "Attach Verse", scopeType: "verse", target: { kind: "none" } }],
      optionSources: [
        {
          key: "containers",
          label: "Container",
          from: "verseRooms",
          valuePath: "id",
          labelPath: "name",
          emptyReason: "Nothing to file this under yet.",
        },
        { key: "themes", from: "manifestRuntime", path: "designPresets" },
      ],
      operationalControls: [{
        key: "library",
        label: "Library",
        commandIds: ["resources:open-library"],
        surfaces: [{
          commandId: "resources:open-library",
          kind: "form",
          submitLabel: "File record",
          busyLabel: "Filing…",
          subject: {
            source: "containers",
            seedFrom: "command.payload.containerSlug",
            matchOn: "name",
            fallbackFrom: "route.activeRoomId",
            summary: "Filing into {label}",
            missing: "Pick a container first.",
          },
          fields: [
            { key: "title", type: "text", label: "Title", maxLength: 40, required: true },
            { key: "handle", type: "text", label: "Handle", format: "slug", deriveFrom: "title" },
            { key: "body", type: "longtext", label: "Body", maxLength: 200, rows: 3, nullWhenEmpty: true },
            { key: "copies", type: "number", label: "Copies", min: 1, max: 30, default: 1 },
            { key: "sealed", type: "toggle", label: "Sealed" },
            {
              key: "grade",
              type: "choice",
              label: "Grade",
              default: "plain",
              options: [{ value: "plain", label: "plain" }, { value: "rich", label: "rich" }],
            },
            { key: "theme", type: "choice", label: "Theme", optionsFrom: "themes", omitWhenSingleOption: true },
            {
              key: "sealNote",
              type: "text",
              label: "Seal note",
              maxLength: 80,
              visibleWhen: { field: "grade", equals: "rich" },
            },
          ],
          submit: {
            via: "request",
            method: "POST",
            endpoint: "/verses/{verseId}/containers/{subjectId}/records",
            enabledWhenAnyPresent: ["title", "handle"],
            body: {
              handle: { field: "handle" },
              display_name: { field: "title", fallbackField: "handle" },
              body_text: { field: "body" },
              copy_count: { field: "copies" },
              is_sealed: { field: "sealed" },
              grade: { field: "grade" },
              origin: { value: "panel" },
            },
            errorMessages: { HANDLE_TAKEN: "That handle is already used." },
            fallbackErrorMessage: "Failed to file the record.",
          },
          onSuccess: { refresh: "verseRooms", completeSetupTask: "file-first-record", reset: true },
        }],
      }],
      healthSignals: [{ key: "record-writes", label: "Record writes", kind: "write" }],
      memberAccount: { state: "not_applicable", reason: "No account surface is part of this recipe." },
      memberMessaging: { state: "deferred" },
      sectionStates: { support: "not_applicable" },
    },
  });

  const control = capabilities.operationalControls[0];
  const surface = control.surfaces[0];
  // The declaration survives compilation intact and normalized.
  assert.equal(control.section, "recipe", "a control with no declared section still defaults to recipe");
  assert.equal(surface.fields.length, 8);
  assert.equal(surface.fields.find((f) => f.key === "handle").deriveFrom, "title");
  assert.equal(surface.fields.find((f) => f.key === "handle").format, "slug");
  assert.equal(surface.fields.find((f) => f.key === "theme").optionsFrom, "themes");
  assert.deepEqual(surface.fields.find((f) => f.key === "sealNote").visibleWhen, { field: "grade", equals: "rich" });
  assert.equal(surface.submit.body.origin.value, "panel", "a literal binding survives");
  assert.equal(surface.submit.body.display_name.fallbackField, "handle");
  assert.equal(surface.onSuccess.completeSetupTask, "file-first-record");

  const manifest = manifestFor("test_recipe", "test_archetype", capabilities);
  const input = {
    manifest,
    rawPayload: { verse: { id: 8, status: "active", is_self_verse: true, archetype: "test_archetype" } },
    verseId: 8,
    viewerUserId: 8,
    ownerUserId: 8,
    membership: { role: "owner", status: "active" },
    role: "owner",
  };
  const commands = registry.getVerseCommands(input);
  const supply = panelContract.validateCommandPanelSupply({ manifest, commands });
  assert.equal(supply.valid, true, supply.errors.map((error) => error.message).join("; "));

  // The panel reads it back through the same reader every live recipe uses.
  const readControls = panelContract.readOperationalControls(manifest);
  assert.equal(readControls[0].surfaces.length, 1);
  assert.equal(readControls[0].section, "recipe");
  assert.equal(panelContract.readOptionSources(manifest).length, 2);
  assert.equal(panelContract.readOptionSources(manifest)[0].from, "verseRooms");
});

check("the frontend preserves request filters and scopes each surface to referenced sources", () => {
  const capabilities = compilerContract.buildCommandPanelCapabilities("test_recipe", {
    commandPanelCapabilities: {
      moderation: true,
      optionSources: [
        { key: "rooms", from: "verseRooms", valuePath: "id", labelPath: "name" },
        {
          key: "queue",
          from: "request",
          endpoint: "/verses/{verseId}/moderation/reports",
          path: "reports",
          query: ["status"],
          valuePath: "id",
          labelPath: "reason",
        },
        {
          key: "unused-request",
          from: "request",
          endpoint: "/verses/{verseId}/channels/restricted",
          path: "channels",
          valuePath: "id",
          labelPath: "label",
        },
      ],
      operationalControls: [{
        key: "review",
        label: "Review",
        section: "moderation",
        commandIds: ["moderation:queue"],
        surfaces: [{
          commandId: "moderation:queue",
          kind: "queue",
          fields: [{ key: "room", type: "choice", label: "Room", optionsFrom: "rooms" }],
          rows: {
            source: "queue",
            query: { status: { value: "open" } },
            idPath: "id",
            emptyMessage: "No reports.",
          },
        }],
      }],
    },
  });
  const manifest = manifestFor("test_recipe", "test_archetype", capabilities);
  const sources = panelContract.readOptionSources(manifest);
  assert.deepEqual(sources.find((source) => source.key === "queue").query, ["status"]);
  assert.deepEqual(
    panelContract.readSurfaceSourceKeys(capabilities.operationalControls[0].surfaces[0]),
    ["queue", "rooms"],
    "an unrelated request source must not be fetched by this surface",
  );
});

check("Channel Hub declares selectable room and nested channel targets", () => {
  const archetypeKey = ARCHETYPE_BY_RECIPE.channel_hub;
  const definition = catalog.getRecipeDefinition(archetypeKey, "channel_hub");
  const capabilities = compilerContract.buildCommandPanelCapabilities("channel_hub", definition);
  const sources = new Map(capabilities.optionSources.map((source) => [source.key, source]));
  const roomControl = capabilities.operationalControls.find((control) => control.key === "rooms");
  const surfaces = new Map(roomControl.surfaces.map((surface) => [surface.commandId, surface]));

  assert.equal(sources.get("channels")?.childrenPath, "channels");
  assert.equal(sources.get("channels")?.parentLabelPath, "name");
  assert.equal(surfaces.get("owner:edit-room")?.subject?.selectable, true);
  assert.equal(surfaces.get("owner:create-channel")?.subject?.selectable, true);
  assert.equal(surfaces.get("owner:edit-channel")?.subject?.source, "channels");
  assert.equal(surfaces.get("owner:edit-channel")?.subject?.selectable, true);
  assert.equal(surfaces.get("owner:edit-channel")?.submit?.endpoint, "/verses/{verseId}/channels/{subjectId}");
});

check("Channel Hub editor commands remain selectable without a route target", () => {
  const pair = RECIPE_LAYOUT_PAIRS.find((item) => item.recipeKey === "channel_hub");
  const context = buildContext({
    recipeKey: "channel_hub",
    layoutId: pair.layoutId,
    role: { key: "owner", value: "owner" },
    lifecycle: "active",
    designAuthority: "sealed",
    panelEnabled: true,
    ownership: "owner",
  });
  const verseRooms = [
    ...context.verseRooms,
    {
      id: 503,
      name: "Second room",
      slug: "second-room",
      status: "active",
      channels: [{ id: 9003, name: "questions", slug: "questions", status: "active" }],
    },
  ];
  const commands = registry.getVerseCommands({ ...context, verseRooms, routeState: {} });
  const byId = new Map(commands.map((command) => [command.id, command]));

  assert.equal(byId.get("owner:create-channel")?.enabled, true);
  assert.equal(byId.get("owner:edit-room")?.enabled, true);
  assert.deepEqual(byId.get("owner:edit-room")?.payload, {});
  assert.equal(byId.get("owner:edit-channel")?.enabled, true);
  assert.deepEqual(byId.get("owner:edit-channel")?.payload, {});
  assert.equal(byId.get("comms:invite")?.intent, "OPEN_COMMAND_PANEL");
  assert.equal(byId.get("comms:invite")?.payload?.initialSection, "members");
  // The setup row LEAVES the panel. `OPEN_COMMAND_PANEL{ initialSection: "setup" }`
  // was a no-op from inside the Setup section this row is listed in — it showed
  // the operator the section they were already reading. It now reveals the
  // Verse's own floating checklist and verifies the reveal in the DOM.
  assert.equal(byId.get("setup:open-checklist")?.intent, "OPEN_OWNER_SETUP");
  assert.deepEqual(byId.get("setup:open-checklist")?.payload, {});
  assert.equal(byId.get("nav:channel:9003")?.payload?.roomId, 503);
  assert.equal(byId.get("nav:channel:9003")?.payload?.roomKey, "second-room");
});

// SHEET ELIMINATION §D1 — a control may declare its section, and that makes the
// section embedded FOR THIS RECIPE. Four platform sections can only hand off
// today because their supply is `commands`; this is the mechanism that lets a
// declared surface render in one of them without changing the platform default
// for every other recipe.
check("a control declaring a section makes that section embedded for that recipe only", () => {
  const withControl = compilerContract.buildCommandPanelCapabilities("test_recipe", {
    commandPanelCapabilities: {
      moderation: true,
      optionSources: [{ key: "queue", from: "request", endpoint: "/verses/{verseId}/moderation/reports", path: "reports", valuePath: "id", labelPath: "reason" }],
      operationalControls: [{
        key: "review",
        label: "Review",
        section: "moderation",
        commandIds: ["moderation:queue"],
        surfaces: [{
          commandId: "moderation:queue",
          kind: "queue",
          rows: { source: "queue", idPath: "id", emptyMessage: "No reports for this filter." },
          rowActions: [{
            key: "resolve",
            label: "Resolve",
            tone: "primary",
            confirm: "moderation.resolve",
            visibleWhen: { rowPath: "status", equals: "open" },
            submit: { via: "request", method: "PATCH", endpoint: "/verses/{verseId}/moderation/reports/{rowId}", body: { status: { value: "resolved" } } },
          }],
        }],
      }],
    },
  });
  const moderation = withControl.sections.find((section) => section.key === "moderation");
  assert.equal(moderation.supply, "embedded", "a section receiving a declared surface becomes embedded");

  // And the platform default is untouched for a recipe that declares nothing.
  const without = compilerContract.buildCommandPanelCapabilities("other_recipe", {
    commandPanelCapabilities: { moderation: true },
  });
  assert.equal(
    without.sections.find((section) => section.key === "moderation").supply,
    "commands",
    "supply derivation must stay per-recipe and additive",
  );
});

// SHEET ELIMINATION §3.8 / §B9 — a declaration naming a field type, a source,
// a confirmation or a command that does not exist fails at BUILD, not at
// render. Each of these is the failure a migrated control would otherwise show
// an operator as a blank field or a silently absent action.
check("a control surface naming something that does not exist fails the build", () => {
  const build = (commandPanelCapabilities) => () =>
    compilerContract.buildCommandPanelCapabilities("test_recipe", { commandPanelCapabilities });
  const surfaceWith = (surface, extra = {}) => ({
    optionSources: [{ key: "known", from: "recipeState", path: "things" }],
    operationalControls: [{ key: "c", label: "C", commandIds: ["x:y"], surfaces: [{ commandId: "x:y", kind: "form", ...surface }] }],
    ...extra,
  });

  assert.throws(build(surfaceWith({ fields: [{ key: "a", type: "colour", label: "A" }] })), /type: must be one of/);
  assert.throws(build(surfaceWith({ fields: [{ key: "a", type: "text", label: "A", format: "postcode" }] })), /format: must be one of/);
  assert.throws(build(surfaceWith({ fields: [{ key: "a", type: "choice", label: "A", optionsFrom: "missing" }] })), /names no declared optionSources/);
  assert.throws(build(surfaceWith({ fields: [{ key: "a", type: "text", label: "A", deriveFrom: "ghost" }] })), /deriveFrom names no declared field/);
  assert.throws(build(surfaceWith({ fields: [{ key: "a", type: "text", label: "A", visibleWhen: { field: "ghost", equals: 1 } }] })), /visibleWhen names no declared field/);
  assert.throws(build(surfaceWith({ confirm: "channel.obliterate" })), /names no registered destructive action/);
  assert.throws(build({
    optionSources: [],
    operationalControls: [{ key: "c", label: "C", commandIds: ["x:y"], surfaces: [{ commandId: "not:mine", kind: "form" }] }],
  }), /is not one of this control's commandIds/);
  assert.throws(build(surfaceWith({ kind: "queue" })), /rows: is required for a queue surface/);
  assert.throws(build({
    operationalControls: [{ key: "c", label: "C", commandIds: ["x:y"], section: "nowhere", surfaces: [] }],
  }), /names an unknown platform section/);
  assert.throws(build(surfaceWith({
    fields: [{ key: "a", type: "text", label: "A" }],
    submit: { via: "request", method: "POST", endpoint: "/verses/{verseId}/x", body: { wire: { field: "ghost" } } },
  })), /names no declared field/);
  // The endpoint validator is the attachment scope's, unchanged: a control
  // surface must not be able to reach a route an attachment scope could not.
  assert.throws(build(surfaceWith({
    submit: { via: "request", method: "POST", endpoint: "https://elsewhere.example/verses/{verseId}/x" },
  })), /must be a relative verse-scoped path template/);
  assert.throws(build(surfaceWith({
    submit: { via: "request", method: "POST", endpoint: "/verses/{verseId}/../{verseId}/x" },
  })), /must be a relative verse-scoped path template/);
  assert.throws(build({
    optionSources: [{ key: "bad", from: "window", path: "x" }],
    operationalControls: [{ key: "c", label: "C", commandIds: ["x:y"] }],
  }), /from: must be one of/);
  assert.throws(build({
    optionSources: [{ key: "bad", from: "request", endpoint: "/verses/{verseId}/x?all=1" }],
    operationalControls: [{ key: "c", label: "C", commandIds: ["x:y"] }],
  }), /must be a relative verse-scoped path template/);
  assert.throws(build(surfaceWith({
    onSuccess: { refresh: "everything" },
  })), /onSuccess\.refresh: must be one of/);
});

// The confirmation catalogue is duplicated across the compiler/browser
// boundary because the compiler cannot import a browser ESM module. Duplicated
// without a paired assertion is how two copies drift, and a drifted copy here
// means a declaration passes the build and is then refused at runtime in front
// of an operator. Same discipline as the verse authority parity proof.
check("the declared confirmation vocabulary matches the panel's catalogue exactly", async () => {
  const confirmation = await importFromRoot("rora-frontend/src/commands/commandConfirmation.js");
  assert.deepEqual(
    compilerContract.CONTROL_VOCABULARY.confirmActions.slice().sort(),
    Object.values(confirmation.DESTRUCTIVE_ACTION).slice().sort(),
  );
});

check("pre-v2 manifests keep platform scopes and their declared account adapter", () => {
  const legacyManifest = {
    recipe: { key: "legacy_room", displayName: "Legacy Room", shellKind: "single-room" },
    runtime: { commandPanel: { capabilities: {} }, channelHubAccount: { style: "compact" } },
  };
  assert.deepEqual(
    panelContract.readAttachmentScopes(legacyManifest).map((scope) => scope.key),
    ["verse", "current-channel", "main-room"],
  );
  assert.equal(panelContract.readAttachmentScopes(legacyManifest)[2].scopeType, "legacy_room");
  assert.equal(panelContract.readMemberAccount(legacyManifest).state, "available");
  assert.equal(panelContract.readMemberAccount(legacyManifest).intent, "OPEN_CHANNEL_HUB_ACCOUNT");
});

check("section resolution fails closed without actor and insider facts", () => {
  const { manifest, commands } = unionCommandsForRecipe("channel_hub");
  const sections = panelContract.resolveCommandPanelSections({ manifest, commands });
  assert.ok(!sections.some((section) => section.audience === "insiders"));
  assert.ok(!sections.some((section) => section.actorCapability));
});

check("the full certification matrix remains 3,024 generated / 1,008 mountable", () => {
  const matrix = generateMatrix({ full: true });
  assert.equal(matrix.declaredProduct, 3024);
  assert.equal(matrix.generated, 3024);
  assert.equal(matrix.mountable, 1008);
  let checked = 0;
  for (const entry of matrix.cases) {
    if (entry.expectation === "not-mountable") continue;
    checked += 1;
    const commands = registry.getVerseCommands(entry.context);
    if (!entry.panelEnabled) {
      assert.deepEqual(commands, [], `${entry.id} should be panel-off`);
      continue;
    }
    const actor = registry.getVerseCommandsContext(entry.context).actor;
    const sections = panelContract.resolveCommandPanelSections({
      manifest: entry.context.manifest,
      commands,
      canActor: (capability) => authority.can(actor, capability),
      isInsider: actor.isInsider,
    });
    for (const section of sections.filter((item) => item.supply === "commands")) {
      assert.ok(commands.some((command) => section.groups.includes(command.group)), `${entry.id}/${section.key} is empty`);
    }
  }
  assert.equal(checked, 1008);
});

check("retired recipes remain covered by the same supply gate", () => {
  assert.deepEqual([...RETIRED_RECIPE_KEYS].sort(), ["collection_atlas", "discovery_loop", "hearth", "open_hours"]);
});

check("the frozen role-gated capability worklist is empty", () => {
  const inventory = buildInventory();
  const missing = inventory.commands.filter((command) => command.requiredRole && !command.requiredCapability);
  assert.deepEqual(missing.map((command) => `${command.recipeKey}/${command.id}`), []);
});

check("schema rejects an unsafe declared attachment endpoint", () => {
  assert.throws(() => compilerContract.buildCommandPanelCapabilities("test_recipe", {
    commandPanelCapabilities: {
      attachmentScopes: [{
        key: "unsafe",
        label: "Unsafe",
        scopeType: "verse",
        target: { kind: "none" },
        transport: "declared_endpoint",
        endpoint: "https://example.invalid/{verseId}/{scopeId}/{resourceId}",
      }],
    },
  }), /relative verse-scoped path template/);
});

await checkAsync("declared attachment transports preserve both live routes", async () => {
  const calls = [];
  const client = resourcesCore.createVerseResourcesClient({
    post: async (url, payload) => {
      calls.push({ url, payload });
      return { data: { ok: true } };
    },
  });
  await client.attachDeclaredScope(11, 22, {
    scopeType: "channel",
    scopeId: "33",
    transport: "resource_link",
  });
  await client.attachDeclaredScope(11, 22, {
    scopeType: "open_hours_cadence",
    scopeId: "44",
    transport: "declared_endpoint",
    endpoint: "/verses/{verseId}/open-hours/cadences/{scopeId}/resources/{resourceId}/links",
  });
  assert.deepEqual(calls, [
    { url: "/verses/11/resources/22/links", payload: { scope_type: "channel", scope_id: "33" } },
    { url: "/verses/11/open-hours/cadences/44/resources/22/links", payload: {} },
  ]);
});

console.log(`Command Panel operations contract — ${passed}/${passed} checks passed`);
