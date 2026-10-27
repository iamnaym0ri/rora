#!/usr/bin/env node
// VERSE-B6S2 turn 33, CP03-FREEZE-07 / CP06-SETUP-COUNT-01 (C6-S2-SETUP-SUMMARY).
//
// The freeze's generator context now carries the server's `setup_summary`
// (owner only) instead of an undone `setup_tasks` row the server never sends.
// The freeze proves the positive case (the owner sees "Continue setup (1
// remaining)" in every recipe). This contract proves the negatives the freeze
// can't express, against the CLIENT's own provider and Overview helper, fed by
// the SERVER's own serializer (`summarizeSetup`):
//
//   N1 the A16 defect: 4 of Reader's 6 real declared steps recorded → "2 remaining", not 4
//   N2 an old API (R) sends `setup_tasks` completions and no summary → no command, no number
//   N3 every reading unknown (`done: null`) → remaining 0, unknown 2 → no command
//   N4 a malformed summary (a string count, a negative count, no steps) → no command
//   N5 everything done → no command
//   N6 a non-owner as the server answers it (`setup_summary: null`) → no command
//   N7 a moderator handed an owner's summary anyway → no command (owner role only)
//   N8 Overview "Setup steps left": the canonical owner only, a true count, never for N2/N3
//
// Reads rora-frontend/src: run it on the combined tree, like the other source
// contracts (Execution, Phase 4/6/8, Interpretation).
//
// Run: node tests/commandPanelSetupSummary.contract.mjs

import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { summarizeSetup } from "../verseArch/recipes/setupSummary.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FRONTEND = (p) => resolve(HERE, "../../rora-frontend/src", p);
const importPath = (p) => import(pathToFileURL(p).href);
const runtime = await importPath(FRONTEND("commands/providers/runtimeCommands.js"));
const info = await importPath(FRONTEND("commands/commandInformation.js"));
const authority = await importPath(FRONTEND("commands/verseAuthority.js"));
const tc = createRequire(import.meta.url)("../verseArch/templateCompiler/index.cjs");

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });

const owner = authority.resolveVerseActor({ role: "owner", viewerUserId: 7, ownerUserId: 7, membership: { role: "owner", status: "active" } });
const mod = authority.resolveVerseActor({ role: "mod", viewerUserId: 8, ownerUserId: 7, membership: { role: "mod", status: "active" } });
const setupCommand = (actor, recipeState) => runtime.buildCommands({ actor, role: actor.role, recipeState, capabilities: {}, verseId: 90001 })
  .find((c) => c.id === "runtime:setup-progress") || null;
const sections = [{ key: "setup", label: "Setup", status: "available" }];
const setupAttention = (actor, recipeState) => info.attentionItems({ telemetry: { available: true, rows: [] }, actor, recipeState, sections })
  .find((i) => i.key === "setup") || null;

// Reader's REAL declared steps, from the compiler.
const r = tc.resolveRecipeSelection({ archetype: "editorial_journal", recipe: "reader" }).resolved;
const compiled = tc.compileVersePayload("aesthetic_club", { tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" },
  name: "V", slug: "v", archetype: r.archetype, recipe: r.recipe, variant: r.variant, mode: r.mode, recipeStarter: r.starter }, { verseId: 90001 }).payload;
const declared = compiled.manifest.recipe.firstRunTasks;
const recorded = declared.slice(0, 4).map((t) => ({ task_key: t.key, completed_at: "2026-10-26T00:00:00.000Z" }));

// N1
const real = summarizeSetup({ declared, progress: [], recorded });
const n1 = setupCommand(owner, { setup_tasks: recorded, setup_summary: real });
check("N1 4 of Reader's 6 declared steps recorded: the owner sees \"Continue setup (2 remaining)\", badge 2, opening Setup",
  declared.length === 6 && real.remaining === 2 && n1?.label === "Continue setup (2 remaining)" && n1?.badge === 2
    && n1?.intent === "OPEN_COMMAND_PANEL" && n1?.payload?.initialSection === "setup",
  JSON.stringify({ declared: declared.length, summary: { total: real.total, done: real.done, remaining: real.remaining }, label: n1?.label }));

// N2
check("N2 an old API (setup_tasks completions only, no setup_summary): no command and no invented number",
  setupCommand(owner, { setup_tasks: recorded }) === null && setupAttention(owner, { setup_tasks: recorded }) === null);

// N3
const unknown = summarizeSetup({ declared: declared.slice(0, 2), progress: declared.slice(0, 2).map((t) => ({ key: t.key, done: null })), recorded: [] });
check("N3 every reading unknown (remaining 0, unknown 2): no command, no Overview item",
  unknown.remaining === 0 && unknown.unknown === 2 && setupCommand(owner, { setup_summary: unknown }) === null
    && setupAttention(owner, { setup_summary: unknown }) === null, JSON.stringify(unknown && { remaining: unknown.remaining, unknown: unknown.unknown }));

// N4
const malformed = [
  { ...real, remaining: "2" },
  { ...real, remaining: -1 },
  { total: 2, done: 0, remaining: 2, unknown: 0 },
];
check("N4 a malformed summary (string count, negative count, no steps): no command",
  malformed.every((summary) => setupCommand(owner, { setup_summary: summary }) === null));

// N5
const allDone = summarizeSetup({ declared, progress: [], recorded: declared.map((t) => ({ task_key: t.key, completed_at: "2026-10-26T00:00:00.000Z" })) });
check("N5 every step done (remaining 0): no command", allDone.remaining === 0 && setupCommand(owner, { setup_summary: allDone }) === null);

// N6, N7
check("N6 a non-owner as the server answers it (setup_summary: null): no command", setupCommand(mod, { setup_tasks: recorded, setup_summary: null }) === null);
check("N7 a moderator handed an owner's summary anyway: no command (owner only)", setupCommand(mod, { setup_summary: real }) === null);

// N8
const attention = setupAttention(owner, { setup_summary: real });
const roleOnlyOwner = authority.resolveVerseActor({ role: "owner" });
check("N8 Overview \"Setup steps left\": the canonical owner sees 2; a role-only owner (ownership unknown) and a moderator see none",
  attention?.count === 2 && attention?.payload?.initialSection === "setup"
    && setupAttention(roleOnlyOwner, { setup_summary: real }) === null && setupAttention(mod, { setup_summary: real }) === null,
  JSON.stringify({ count: attention?.count, roleOnlyOwnerCanonical: roleOnlyOwner.isCanonicalOwner }));

for (const x of results) console.log(`${x.ok ? "PASS" : "FAIL"}  ${x.label}${x.detail ? `  [${x.detail}]` : ""}`);
const failed = results.filter((x) => !x.ok).length;
console.log(`\nSetup summary contract (client provider × server serializer): ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
