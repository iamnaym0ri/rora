#!/usr/bin/env node
// Command Panel V2 — Phase 0a. Freeze regeneration.
// ---------------------------------------------------------------------------
//   node tests/commandPanelFreeze/regenerate.mjs          # rewrite the frozen files
//   node tests/commandPanelFreeze/regenerate.mjs --check  # print without writing
//
// Run this ONLY when a change to the panel is intended. The freeze suite exists
// to make an unintended change loud; regenerating to silence a failure defeats
// it. The diff on these files is the evidence Phase 0 reports.

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { buildInventory, buildCrossReference } from "./inventory.mjs";
import { buildIntentSurface } from "./intentSurface.mjs";
import { buildDestinationBehaviour } from "./destinations.mjs";
import { generateMatrix, boundaryLaneFixtures, RECIPE_LAYOUT_PAIRS, ROLE_INPUTS, LIFECYCLE_STATES, DESIGN_AUTHORITY_STATES } from "./contexts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FROZEN = resolve(HERE, "frozen");

export function buildAll() {
  const inventory = buildInventory();
  const surface   = buildIntentSurface();
  const destinations = buildDestinationBehaviour();
  const crossRef  = buildCrossReference(inventory, surface);
  const full      = generateMatrix({ full: true });
  const fast      = generateMatrix({});

  return {
    "command-inventory.json": {
      note: "Derived by executing the real providers through getVerseCommands against generated contexts. Records what IS, defects included.",
      sections: inventory.sections,
      roleInputs: inventory.roleInputs,
      recipes: inventory.recipes,
      globalExecutionDefects: inventory.globalExecutionDefects,
      annotationProvenance: inventory.annotationProvenance,
      commandCount: inventory.commands.length,
      commands: inventory.commands,
    },
    "dynamic-templates.json": {
      note: "Row families whose ids are built from live data. The template is frozen; the instances are not.",
      templates: inventory.dynamicTemplates,
    },
    "intent-surface.json": {
      note: "Every case in verseNav's handleIntent switch, the action-sheet registry, and the cross-reference between them. This is the handler allowlist Phase 0 is built against.",
      verseNavPath: surface.verseNavPath,
      actionSheetPath: surface.actionSheetPath,
      caseCount: surface.caseCount,
      armCount: surface.armCount,
      defaultHandling: surface.defaultHandling,
      arms: surface.arms,
      sheets: surface.sheets,
      emittedIntentCount: surface.emittedIntentCount,
      emittedIntentsWithoutCase: surface.emittedIntentsWithoutCase,
      crossReference: crossRef,
    },
    "matrix-summary.json": {
      note: "Axis definitions and case counts. Contexts themselves are generated on demand, never stored — storing 3,024 contexts would freeze fixture data instead of the axes that produce it.",
      axes: {
        recipeLayoutPairs: RECIPE_LAYOUT_PAIRS,
        roleInputs: ROLE_INPUTS,
        lifecycle: LIFECYCLE_STATES,
        designAuthority: DESIGN_AUTHORITY_STATES,
        panelEnabled: [true, false],
      },
      full: { declaredProduct: full.declaredProduct, generated: full.generated, mountable: full.mountable, excluded: full.excluded },
      fast: { declaredProduct: fast.declaredProduct, generated: fast.generated, mountable: fast.mountable, excluded: fast.excluded },
      exclusionReasons: Array.from(new Set(full.exclusions.map((e) => e.detail))),
      boundaryLanes: boundaryLaneFixtures().map(({ id, lane, note }) => ({ id, lane, note })),
    },
    "destination-behaviour.json": {
      note: "Every registered sheet and embedded destination is compared directly, including destinations no frozen command row currently opens.",
      sheets: freezeDestinations(destinations.sheets),
      embedded: freezeDestinations(destinations.embedded),
    },
  };
}

function freezeDestinations(entries) {
  return Object.fromEntries(Object.entries(entries).map(([key, value]) => [key, {
    found: value.found,
    component: value.component,
    source: value.source,
    http: value.http,
    confirmation: value.confirmation,
    outcome: value.outcome,
  }]));
}

function main() {
  const check = process.argv.includes("--check");
  const all = buildAll();
  mkdirSync(FROZEN, { recursive: true });
  for (const [name, payload] of Object.entries(all)) {
    const json = `${JSON.stringify(payload, null, 2)}\n`;
    if (check) {
      console.log(`${name}: ${json.length} bytes`);
      continue;
    }
    writeFileSync(resolve(FROZEN, name), json, "utf8");
    console.log(`wrote frozen/${name} (${json.length} bytes)`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
