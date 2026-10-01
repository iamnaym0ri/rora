// Command Panel V2 — Phase 0a. Command-inventory derivation.
// ---------------------------------------------------------------------------
// Executes the REAL providers through the REAL composition entry point against
// generated fixture contexts, and records what comes out. Nothing is typed by
// hand: ids, labels, groups, roles, payload shapes and the per-role tri-state
// are all observed from execution.
//
// The freeze records WHAT IS, defects included. Where a row is known-broken the
// ledger id rides along in `knownDefects` — it is never quietly corrected.
//
// Pure. No network, no DB, no React.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  RECIPE_LAYOUT_PAIRS, ROLE_INPUTS, ARCHETYPE_BY_RECIPE, DESIGN_AUTHORITY_STATES, RETIRED_RECIPE_KEYS,
  capabilitiesForRecipe, buildContext,
} from "./contexts.mjs";
import { buildIntentSurface } from "./intentSurface.mjs";
import { COMMAND_DEFECTS, INTENT_ANNOTATIONS, ANNOTATION_PROVENANCE, GLOBAL_EXECUTION_DEFECTS } from "./annotations.mjs";
import { buildDestinationBehaviour } from "./destinations.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const FRONTEND = (p) => resolve(REPO_ROOT, "rora-frontend/src", p);
// import() takes a URL: a bare absolute path is refused on Windows ("protocol 'c:'").
const importPath = (p) => import(pathToFileURL(p).href);

const registry  = await importPath(FRONTEND("commands/commandRegistry.js"));
const normalize = await importPath(FRONTEND("commands/commandNormalize.js"));
const providerRegistry = await importPath(FRONTEND("commands/providers/recipeProviderRegistry.js"));
const panelContract = await importPath(FRONTEND("commands/commandPanelContract.js"));
// Phase 0 — the panel's own allowlist, IMPORTED rather than restated. A row can
// only be credited with a typed result if the registry actually lets the panel
// run it, and this is the module that decides that at runtime.
const handlerRegistry = await importPath(FRONTEND("commands/commandHandlerRegistry.js"));
const panelExecutableIntents = new Set(Object.keys(handlerRegistry.PANEL_HANDLERS));

// ── Section mapping ─────────────────────────────────────────────────────────
// Imported from the panel's legacy-manifest fallback contract. Compiled v2
// manifests carry the same descriptors; importing the actual reader keeps the
// freeze classifier aligned with runtime instead of parsing JSX source.
export function extractSections() {
  return panelContract.FALLBACK_PANEL_SECTIONS.map((section) => ({
    key: section.key,
    label: section.label,
    groups: section.groups.slice(),
    ownerOnly: !!section.actorCapability,
  }));
}
const SECTIONS = extractSections();

function sectionForGroup(groupKey) {
  const key = String(groupKey || "other").toLowerCase();
  for (const section of SECTIONS) if (section.groups.includes(key)) return section.key;
  return "overview";
}

// ── Payload shape ───────────────────────────────────────────────────────────
// Keys and value TYPES only, never values — a payload carrying a room object
// must freeze as a shape, not as fixture data.
function payloadShape(payload, depth = 0) {
  if (payload === null) return "null";
  if (Array.isArray(payload)) return depth > 2 ? "array" : [payloadShape(payload[0], depth + 1)];
  const t = typeof payload;
  if (t !== "object") return t;
  if (depth > 2) return "object";
  const out = {};
  for (const key of Object.keys(payload).sort()) out[key] = payloadShape(payload[key], depth + 1);
  return out;
}

// ── Dynamic row families ────────────────────────────────────────────────────
// Ids built from live data (`nav:room:501`) must freeze as a TEMPLATE, or the
// baseline would encode fixture room ids. Detected by observing which emitted
// ids contain a fixture identifier.
const DYNAMIC_FAMILIES = [
  { family: "nav:room:<roomId>",    test: /^nav:room:\d+$/,    varies: ["roomId", "label", "payload.room"] },
  { family: "nav:channel:<channelId>", test: /^nav:channel:\d+$/, varies: ["channelId", "label", "payload.channel", "payload.channelKey", "payload.channelSlug"] },
];
function dynamicFamilyFor(id) {
  return DYNAMIC_FAMILIES.find((f) => f.test.test(id)) || null;
}

// ── Provider attribution ────────────────────────────────────────────────────
// `getVerseCommands` erases which provider produced a row (only `source`
// survives, and several providers share a source tag). Re-run each provider in
// isolation over the same context to attribute every id honestly.
const GENERIC_PROVIDERS = [
  ["global",    FRONTEND("commands/providers/globalCommands.js")],
  ["archetype", FRONTEND("commands/providers/archetypeCommands.js")],
  ["members",   FRONTEND("commands/providers/memberCommands.js")],
  ["resources", FRONTEND("commands/providers/resourceCommands.js")],
  ["manifest",  FRONTEND("commands/providers/manifestCommands.js")],
  ["runtime",   FRONTEND("commands/providers/runtimeCommands.js")],
];
const genericProviderFns = [];
for (const [name, path] of GENERIC_PROVIDERS) {
  const mod = await importPath(path);
  genericProviderFns.push({ name, fn: mod.buildCommands });
}

function attributeProviders(ctx) {
  const attribution = new Map();
  const record = (name, rows) => {
    for (const row of rows || []) if (row?.id && !attribution.has(row.id)) attribution.set(row.id, name);
  };
  for (const { name, fn } of genericProviderFns) {
    try { record(name, fn(ctx)); } catch { /* provider failure is itself frozen below */ }
  }
  const recipeFn = providerRegistry.getRecipeCommandProvider(ctx.recipeKey);
  if (recipeFn) {
    try { record(`recipe:${ctx.recipeKey}`, recipeFn(ctx)); } catch { /* ditto */ }
  }
  return attribution;
}

// ── Per-recipe inventory ────────────────────────────────────────────────────
const CANONICAL_PAIRS = RECIPE_LAYOUT_PAIRS.filter((p) => p.canonical);

// Retired recipes have no layout, but their providers still run for surviving
// instances. Swept on the same axes with `layoutId: null` and tagged `retired`,
// so half the authored surface is not silently outside the baseline.
const RETIRED_SWEEP = RETIRED_RECIPE_KEYS.map((recipeKey) => ({ recipeKey, layoutId: null, canonical: true, retired: true }));
const SWEEP = [...CANONICAL_PAIRS.map((p) => ({ ...p, retired: false })), ...RETIRED_SWEEP];

export function buildInventory() {
  const surface = buildIntentSurface();
  const behaviour = buildDestinationBehaviour();
  const armByIntent = new Map();
  for (const arm of surface.arms) for (const intent of arm.intents) armByIntent.set(intent, arm);

  const commands = new Map();   // key: `${recipeKey}::${frozenId}`
  const dynamicTemplates = new Map();

  // Design authority is a real inventory axis, not just a matrix axis: a sealed
  // binding WITHDRAWS the legacy design rows and ADDS `design:studio`. Sweeping
  // only one authority state would freeze a baseline missing three commands —
  // which is exactly what an earlier draft of this file did, and what the suite
  // caught. `emitted-enabled` beats `emitted-disabled` beats `not-emitted` when
  // a row appears differently across states, and the per-state presence is kept
  // alongside so neither dimension can drift unnoticed.
  const STATE_RANK = { "emitted-enabled": 2, "emitted-disabled": 1, "not-emitted": 0 };

  for (const pair of SWEEP) {
    const { recipeKey } = pair;
    for (const designAuthority of DESIGN_AUTHORITY_STATES) {
      for (const role of ROLE_INPUTS) {
        const ctx = buildContext({
          recipeKey, layoutId: pair.layoutId, role,
          lifecycle: "active", designAuthority, panelEnabled: true,
        });
        const panelCtx = registry.getVerseCommandsContext(ctx);
        const attribution = attributeProviders(panelCtx);
        const rendered = registry.getVerseCommands(ctx);

        for (const cmd of rendered) {
          const family = dynamicFamilyFor(cmd.id);
          const frozenId = family ? family.family : cmd.id;
          const key = `${recipeKey}::${frozenId}`;

          if (family && !dynamicTemplates.has(key)) {
            dynamicTemplates.set(key, {
              recipeKey,
              family: family.family,
              provider: attribution.get(cmd.id) || "unknown",
              group: cmd.group,
              section: sectionForGroup(cmd.group),
              intent: cmd.intent,
              payloadShape: payloadShape(cmd.payload),
              varies: family.varies,
              appearsWhen: family.family.startsWith("nav:room")
                ? "one row per non-archived room in verseRooms"
                : "one row per channel of the active room",
              labelPattern: cmd.label.replace(/(room:|channel: #).*/, "$1<name>"),
            });
          }

          if (!commands.has(key)) {
            commands.set(key, {
              id: frozenId,
              dynamic: !!family,
              recipeKey,
              retired: !!pair.retired,
              archetypeKey: ARCHETYPE_BY_RECIPE[recipeKey] || null,
              provider: attribution.get(cmd.id) || "unknown",
              source: cmd.source,
              group: cmd.group,
              section: sectionForGroup(cmd.group),
              label: family ? null : cmd.label,
              description: family ? null : cmd.description,
              keywords: family ? null : cmd.keywords,
              requiredRole: cmd.requiredRole,
              // PHASE 1 — `requiredRoleRank` is gone with the rank model it read.
              // A row's gate is now the capability it declares; a row that still
              // only declares a role string freezes `null` here, which was the
              // Phase 2 provider-conversion worklist and must now stay empty.
              requiredCapability: cmd.requiredCapability ?? null,
              danger: cmd.danger,
              requiresConfirmation: cmd.requiresConfirmation,
              intent: cmd.intent,
              payloadShape: payloadShape(cmd.payload),
              embeddedSection: typeof cmd.payload?.initialSection === "string" ? cmd.payload.initialSection : null,
              priority: cmd.priority,
              telemetryKey: cmd.telemetryKey,
              badge: typeof cmd.badge === "number" ? "<number>" : cmd.badge,
              roleStates: {},
              designAuthorityStates: {},
              // PHASE 1 — the H17 repair, frozen as a measurement rather than a
              // claim: what this row does for the canonical owner when their
              // membership row is present vs absent.
              ownerMembershipStates: {},
            });
          }
          const entry = commands.get(key);
          const next = cmd.enabled ? "emitted-enabled" : "emitted-disabled";
          const prev = entry.roleStates[role.key];
          if (!prev || STATE_RANK[next] > STATE_RANK[prev]) entry.roleStates[role.key] = next;
          entry.designAuthorityStates[designAuthority] = true;
        }
      }
    }
  }

  // PHASE 1 — the canonical-owner sweep, run separately so the ROLE axis above
  // stays exactly the shape Phase 0a froze and the two diffs never blur.
  const OWNERSHIP_FIXTURES = [
    { key: "owner_active",  ownership: "owner",   role: { key: "owner", value: "owner" } },
    { key: "owner_drifted", ownership: "drifted", role: { key: "missing", value: null } },
  ];
  for (const pair of SWEEP) {
    for (const designAuthority of DESIGN_AUTHORITY_STATES) {
      for (const fixture of OWNERSHIP_FIXTURES) {
        const rendered = registry.getVerseCommands(buildContext({
          recipeKey: pair.recipeKey, layoutId: pair.layoutId, role: fixture.role,
          lifecycle: "active", designAuthority, panelEnabled: true, ownership: fixture.ownership,
        }));
        for (const cmd of rendered) {
          const family = dynamicFamilyFor(cmd.id);
          const entry = commands.get(`${pair.recipeKey}::${family ? family.family : cmd.id}`);
          if (!entry) continue;
          const next = cmd.enabled ? "emitted-enabled" : "emitted-disabled";
          const prev = entry.ownerMembershipStates[fixture.key];
          if (!prev || STATE_RANK[next] > STATE_RANK[prev]) entry.ownerMembershipStates[fixture.key] = next;
        }
      }
    }
  }

  // Anything a role never saw is `not-emitted` — the third state §3.3 requires.
  for (const entry of commands.values()) {
    for (const role of ROLE_INPUTS) {
      if (!entry.roleStates[role.key]) entry.roleStates[role.key] = "not-emitted";
    }
    for (const fixture of OWNERSHIP_FIXTURES) {
      if (!entry.ownerMembershipStates[fixture.key]) entry.ownerMembershipStates[fixture.key] = "not-emitted";
    }
    for (const state of DESIGN_AUTHORITY_STATES) {
      if (!entry.designAuthorityStates[state]) entry.designAuthorityStates[state] = false;
    }
  }

  // Capability gating — re-run with the row's own group forced off and observe
  // whether the row survives. Derived, not assumed from the provider's source.
  for (const entry of commands.values()) {
    entry.capabilityGate = probeCapabilityGate(entry);
  }

  // SHEET ELIMINATION — WHERE THE PANEL RENDERS THIS ROW.
  //
  // Every other destination property is derived from the INTENT's handler arm,
  // and a migration does not touch the arm: the intent still exists, the panel
  // simply stops firing it and renders a declared surface instead. So the first
  // migration landed with the freeze unchanged at 8813/8813 — it could not see
  // the thing the phase exists to do.
  //
  // This is the coordinate that can. It is read from the same catalog the
  // compiler reads, per recipe, so every migration produces exactly one visible
  // diff per affected row and a deletion cannot hide inside a green run.
  const surfaceKindByRecipeCommand = new Map();
  for (const pair of SWEEP) {
    const { capabilities } = capabilitiesForRecipe(pair.recipeKey);
    for (const control of capabilities.operationalControls || []) {
      for (const surface of control.surfaces || []) {
        surfaceKindByRecipeCommand.set(`${pair.recipeKey}::${surface.commandId}`, {
          kind: surface.kind,
          section: control.section,
        });
      }
    }
  }

  // Join the destination side. Confirmation and outcome are read out of the
  // real destination component, not asserted here.
  const rows = Array.from(commands.values()).map((entry) => {
    const arm = armByIntent.get(entry.intent) || null;
    const declaredSurface = surfaceKindByRecipeCommand.get(`${entry.recipeKey}::${entry.id}`) || null;
    const ann = INTENT_ANNOTATIONS[entry.intent] || null;
    const dest = resolveDestinationBehaviour(entry, arm, behaviour);
    return {
      ...entry,
      intentResolves: !!arm,
      destinationShapes: arm ? arm.destinationShapes : [],
      destinationSheets: arm ? arm.sheets : [],
      verseNavLine: arm ? arm.line : null,
      handlerBodyHash: arm ? arm.bodyHash : null,
      destinationComponents: dest.components,
      destinationHttp: dest.http,
      // `null` means the panel still hands this row off to its intent. A kind
      // means the panel renders it in its own body from the declaration, and
      // the row no longer leaves the panel.
      panelControlSurface: declaredSurface ? declaredSurface.kind : null,
      panelControlSection: declaredSurface ? declaredSurface.section : null,
      // What the CALLER learns.
      //
      // Phase 0a froze this as the literal string "none" for all 197 rows —
      // correct at the time, but a CONSTANT, so the improvement Phase 0 exists
      // to make could not have shown up as a diff no matter what Phase 0 did.
      // It is now DERIVED from two facts: the panel's registry says the row is
      // executable, and the arm it reaches returns a typed result. A row can
      // only claim `typed-result` when both hold.
      observableResultToCaller: (panelExecutableIntents.has(entry.intent) && arm?.returnsTypedResult)
        ? "typed-result"
        : "none",
      // What a user can see once they are AT the destination — a different and
      // much better-served property, and the one that makes the first look OK.
      outcomeVisibleAtDestination: dest.outcome,
      confirmationToday: dest.confirmation,
      // Phase 0 — the confirmation AUTHORING PASS, frozen.
      //
      // Before this phase `danger` and `requiresConfirmation` were false on all
      // 197 rows: never read, and never set either. The policy is now authored
      // per intent in the panel's registry rather than per row in a provider,
      // so a manifest row cannot lower it and a new provider cannot forget it.
      // Frozen here so the pass is a reviewable list rather than a claim, and
      // so a row silently LOSING its confirmation fails this suite.
      panelDanger: !!handlerRegistry.PANEL_HANDLERS[entry.intent]?.danger,
      panelRequiresConfirmation: !!handlerRegistry.PANEL_HANDLERS[entry.intent]?.requiresConfirmation,
      panelConfirmAction: handlerRegistry.PANEL_HANDLERS[entry.intent]?.confirmAction || null,
      panelExecutable: panelExecutableIntents.has(entry.intent),
      terminalAuthority: ann ? ann.terminalAuthority : null,
      knownDefects: Array.from(new Set((COMMAND_DEFECTS[entry.id] || []).concat(ann?.defects || []))).sort(),
      annotated: !!ann,
    };
  });

  rows.sort((a, b) => (a.recipeKey + a.id).localeCompare(b.recipeKey + b.id));

  return {
    generatedBy: "backend-logic/tests/commandPanelFreeze/inventory.mjs",
    annotationProvenance: ANNOTATION_PROVENANCE,
    sections: SECTIONS,
    roleInputs: ROLE_INPUTS.map((r) => r.key),
    recipes: SWEEP.map((p) => ({ recipeKey: p.recipeKey, retired: !!p.retired })),
    globalExecutionDefects: GLOBAL_EXECUTION_DEFECTS,
    commands: rows,
    dynamicTemplates: Array.from(dynamicTemplates.values()),
  };
}

// A command reaches either an action sheet or, via OPEN_COMMAND_PANEL, one of
// the embedded sections. Resolve which, then report that destination's derived
// behaviour. `initialSection` is read off the frozen payload shape's own value
// because the embedded section is chosen by the payload, not by the intent.
const EMBEDDED_BY_SECTION = {
  overview: "overview",
  members: "members",
  resources: "resources",
  insights: "insights",
  recipe: "recipe",
  setup: "setup",
};

function resolveDestinationBehaviour(entry, arm, behaviour) {
  const components = [];
  const http = [];
  let confirmation = { mechanism: "none", prompts: [] };
  let outcome = { toastSuccess: false, toastError: false, inlineError: false, busyState: false };

  const merge = (analysis) => {
    if (!analysis?.found) return;
    components.push({ component: analysis.component, source: analysis.source });
    for (const call of analysis.http.direct) http.push(call);
    for (const helper of analysis.http.viaImportedHelper.filter((n) => /^(fetch|load|get|post|patch|create|update|delete)/i.test(n))) {
      http.push({ method: "VIA-HELPER", url: helper });
    }
    for (const call of analysis.http.viaClient) http.push({ method: "VIA-CLIENT", url: call });
    if (analysis.confirmation.mechanism !== "none") confirmation = analysis.confirmation;
    for (const key of Object.keys(outcome)) outcome[key] = outcome[key] || analysis.outcome[key];
  };

  for (const sheetKey of arm?.sheets || []) {
    if (sheetKey === "commandPanel") {
      const section = entry.embeddedSection || "overview";
      const embeddedKey = EMBEDDED_BY_SECTION[section];
      if (embeddedKey) merge(behaviour.embedded[embeddedKey]);
      else components.push({ component: "CommandPanelBlock", source: "blocks/features/commandPanelBlock.jsx" });
      continue;
    }
    merge(behaviour.sheets[sheetKey]);
  }

  return {
    components,
    http: http.sort((a, b) => (a.method + a.url).localeCompare(b.method + b.url)),
    confirmation,
    outcome,
  };
}

// Force one capability off and see whether the row disappears. `null` means the
// row survives its own group being disabled — which is itself worth freezing.
function probeCapabilityGate(entry) {
  const pair = SWEEP.find((p) => p.recipeKey === entry.recipeKey);
  if (!pair) return null;
  const role = ROLE_INPUTS.find((r) => r.key === "owner");
  const ctx = buildContext({
    recipeKey: entry.recipeKey, layoutId: pair.layoutId, role,
    lifecycle: "active", designAuthority: "sealed", panelEnabled: true,
  });
  ctx.manifest.runtime.commandPanel.capabilities = {
    ...ctx.manifest.runtime.commandPanel.capabilities,
    [entry.group]: false,
  };
  const rendered = registry.getVerseCommands(ctx);
  const stillThere = rendered.some((c) => (dynamicFamilyFor(c.id) ? dynamicFamilyFor(c.id).family : c.id) === entry.id);
  return stillThere ? null : entry.group;
}

// ── Intent ↔ command cross-reference ────────────────────────────────────────
export function buildCrossReference(inventory, surface) {
  const commandIntents = new Set(inventory.commands.map((c) => c.intent).filter(Boolean));
  const caseIntents = new Set(surface.arms.flatMap((a) => a.intents));

  return {
    intentsWithNoCommand: Array.from(caseIntents).filter((i) => !commandIntents.has(i)).sort(),
    commandIntentsWithNoCase: Array.from(commandIntents).filter((i) => !caseIntents.has(i)).sort(),
    commandsWhoseIntentHasNoCase: inventory.commands
      .filter((c) => c.intent && !caseIntents.has(c.intent))
      .map((c) => ({ recipeKey: c.recipeKey, id: c.id, intent: c.intent }))
      .sort((a, b) => (a.recipeKey + a.id).localeCompare(b.recipeKey + b.id)),
    unreachableSheets: surface.unreachableSheets,
  };
}
