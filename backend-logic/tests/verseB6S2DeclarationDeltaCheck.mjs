// VERSE-B6S2 (CP-07, C6-S2-DECL) — the declaration delta, APPLIED to the
// source in revision 2 turn 29 (increment 4 preparation; it was prepared and
// checked unapplied since S2-12). The patch
// (docs/reports/verse-batch6/stage2/server/decl-deltas/cp07-declarations.patch)
// is REVERSE-applied to a scratch copy of verseArch/ to rebuild the "before",
// then the real compiler compiles a Showcase, a Channel Hub and a Reader Verse
// from both copies:
//   - every payload stays valid;
//   - Showcase gains the O13 controls (wall identity; works, series and
//     featured; materials). Its `moderation: true` is no longer in the patch:
//     it was applied to the source with CP-04 (S2-17, android CP04-DECL-01);
//   - Channel Hub's two name fields lose `autoFocus` (LG-C-recipe-05);
//   - Reader is unchanged;
//   - the stored recipe hash (computeCompiledRecipeHash) is unchanged, so
//     applying it records no drift.
// Run: node tests/verseB6S2DeclarationDeltaCheck.mjs
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "decl-check-not-a-real-key";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..");
const patchFile = path.join(repo, "docs/reports/verse-batch6/stage2/server/decl-deltas/cp07-declarations.patch");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "decl-delta-"));
fs.cpSync(path.join(repo, "backend-logic/verseArch"), path.join(scratch, "backend-logic/verseArch"), { recursive: true });
fs.symlinkSync(path.join(repo, "backend-logic/node_modules"), path.join(scratch, "backend-logic/node_modules"));
fs.cpSync(path.join(repo, "backend-logic/package.json"), path.join(scratch, "backend-logic/package.json"));
execFileSync("patch", ["-p1", "-R", "-s", "-i", patchFile], { cwd: scratch });

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const { computeCompiledRecipeHash } = await import(path.join(repo, "backend-logic/verseArch/services/recipeInstanceService.js"));
function compileWith(root) {
  const req = createRequire(path.join(root, "backend-logic/verseArch/templateCompiler/index.cjs"));
  const tc = req(path.join(root, "backend-logic/verseArch/templateCompiler/index.cjs"));
  const out = {};
  for (const [archetype, recipe] of [["gallery_showcase", "showcase_wall"], ["chat_community", "channel_hub"], ["editorial_journal", "reader"]]) {
    const r = tc.resolveRecipeSelection({ archetype, recipe }).resolved;
    const cfg = { tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" }, name: "P", slug: "p",
      archetype: r.archetype, recipe: r.recipe, variant: r.variant, mode: r.mode, recipeStarter: r.starter };
    const c = tc.compileVersePayload("aesthetic_club", cfg, { verseId: 9 });
    const v = c.valid ? tc.validateCompiledPayload("aesthetic_club", c.payload) : { valid: false };
    out[recipe] = { valid: c.valid && v.valid, payload: v.payload || c.payload };
  }
  return out;
}
const before = compileWith(scratch);
const after = compileWith(repo);
const caps = (p) => p?.manifest?.runtime?.commandPanel?.capabilities || {};
const autoFocusCount = (p) => (JSON.stringify(p).match(/"autoFocus":true/g) || []).length;
for (const recipe of Object.keys(after)) check(`${recipe}: the patched payload is valid`, after[recipe].valid && before[recipe].valid);
check("Showcase gains the O13 controls (wall identity; works, series and featured; materials), before the CP-04 access and report groups",
  JSON.stringify(caps(after.showcase_wall.payload).operationalControls?.map((c) => c.key)) === JSON.stringify(["publishing", "wall-identity", "works", "materials", "access", "reporting"]),
  JSON.stringify(caps(after.showcase_wall.payload).operationalControls?.map((c) => [c.key, c.commandIds])));
check("Showcase moderation is already true in the source (applied with CP-04, S2-17); the patch leaves it", caps(before.showcase_wall.payload).moderation === true && caps(after.showcase_wall.payload).moderation === true);
check("Channel Hub: autoFocus declarations removed (LG-C-recipe-05)", autoFocusCount(before.channel_hub.payload) > 0 && autoFocusCount(after.channel_hub.payload) === 0,
  `${autoFocusCount(before.channel_hub.payload)} -> ${autoFocusCount(after.channel_hub.payload)}`);
check("Reader is unchanged", JSON.stringify(before.reader.payload) === JSON.stringify(after.reader.payload));
for (const recipe of Object.keys(after)) {
  check(`${recipe}: the stored recipe hash is unchanged (no drift)`, computeCompiledRecipeHash(before[recipe].payload) === computeCompiledRecipeHash(after[recipe].payload));
}
const catalogSource = fs.readFileSync(path.join(repo, "backend-logic/verseArch/templateCompiler/diversityCatalog.cjs"), "utf8");
check("the delta is applied to the source (the patch reverse-applies cleanly; no autoFocus left in the catalog's Hub forms)",
  catalogSource.includes("key: 'wall-identity'") && !/autoFocus: true/.test(catalogSource));
// Item 14 (owner release decision 3): existing Verses get these declarations
// from refreshActiveCommandPanelManifests.mjs after the deploy. That script
// may write only its ALLOWED_PATHS; prove the CP-07 difference lies there and
// that its patch (the fresh commandPanel and firstRunTasks) equals a fresh compile.
const { semanticDiffPaths } = await import(path.join(repo, "backend-logic/verseArch/configCore/shadowParity.js"));
const refreshScript = fs.readFileSync(path.join(repo, "backend-logic/scripts/refreshActiveCommandPanelManifests.mjs"), "utf8");
const allowed = JSON.parse(refreshScript.match(/const ALLOWED_PATHS = Object\.freeze\((\[[\s\S]*?\])\)/)[1].replace(/,\s*\]/, "]"));
const { createRequire: requireFrom } = await import("node:module");
const tcNow = requireFrom(path.join(repo, "backend-logic/verseArch/templateCompiler/index.cjs"))(path.join(repo, "backend-logic/verseArch/templateCompiler/index.cjs"));
for (const recipe of ["showcase_wall", "channel_hub"]) {
  const stored = before[recipe].payload;
  const fresh = after[recipe].payload;
  const diff = semanticDiffPaths(stored, fresh);
  const outside = diff.filter((p) => !allowed.some((a) => p.startsWith(a)));
  const patched = structuredClone(stored);
  patched.manifest.runtime.commandPanel = structuredClone(fresh.manifest.runtime.commandPanel);
  if (Array.isArray(fresh.manifest?.recipe?.firstRunTasks)) patched.manifest.recipe.firstRunTasks = structuredClone(fresh.manifest.recipe.firstRunTasks);
  const validated = tcNow.validateCompiledPayload("aesthetic_club", patched);
  check(`P2 ${recipe}: an existing Verse's difference lies only in ${allowed.join(" / ")} (${diff.length} paths); the item-14 refresh patch is valid and equals the fresh compile`,
    diff.length > 0 && outside.length === 0 && validated.valid && semanticDiffPaths(validated.payload, fresh).length === 0,
    JSON.stringify({ outside: outside.slice(0, 3), allowed }));
}
// F1: the realistic existing-vs-new fixture (real compiler), for android's increment 4.
const fieldsOf = (p) => {
  const out = [];
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node.fields) && node.submitLabel) out.push({ submitLabel: node.submitLabel, fields: node.fields.map((f) => ({ key: f.key, autoFocus: f.autoFocus === true })) });
    Object.values(node).forEach(walk);
  };
  walk(caps(p));
  return out.filter((f) => /Create (room|channel)/.test(f.submitLabel));
};
const fixtureFile = path.join(repo, "shared/contracts/verseCommandPanel/v1/fixtures/cp07.manifest-capabilities.json");
const fixture = {
  contract: "C6-S2-DECL",
  case: "Command Panel declarations applied for CP-07 (turn 29): `existing` = stored before (the source with the CP-07 patch reversed); `new` = compiled now (new Verses, and existing ones after item 14's refresh). Real compiler; Showcase operationalControls (owner O13) and the Channel Hub create forms' autoFocus (LG-C-recipe-05).",
  showcase_wall: { existing: caps(before.showcase_wall.payload).operationalControls.map((c) => ({ key: c.key, label: c.label, commandIds: c.commandIds })),
    new: caps(after.showcase_wall.payload).operationalControls.map((c) => ({ key: c.key, label: c.label, commandIds: c.commandIds })) },
  channel_hub: { existing: fieldsOf(before.channel_hub.payload), new: fieldsOf(after.channel_hub.payload) },
};
const fixtureText = `${JSON.stringify(fixture, null, 2)}\n`;
if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(fixtureFile, fixtureText);
check("F1 the fixture cp07.manifest-capabilities.json matches the real compiler", fs.existsSync(fixtureFile) && fs.readFileSync(fixtureFile, "utf8") === fixtureText);
fs.rmSync(scratch, { recursive: true, force: true });
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.label}${r.detail ? `  [${r.detail}]` : ""}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`Declaration delta check: ${results.length - failed}/${results.length}`);
process.exit(failed ? 1 : 0);
