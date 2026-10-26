// VERSE-B6S2 (CP-07, C6-S2-DECL) — the PREPARED declaration delta, checked
// without applying it to the source. The patch
// (docs/reports/verse-batch6/stage2/server/decl-deltas/cp07-declarations.patch)
// is applied to a scratch copy of templateCompiler/, then the real compiler
// compiles a Showcase, a Channel Hub and a Reader Verse from both copies:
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
execFileSync("patch", ["-p1", "-s", "-i", patchFile], { cwd: scratch });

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
const before = compileWith(repo);
const after = compileWith(scratch);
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
check("the delta is not applied to the source (prepared only)", !fs.readFileSync(path.join(repo, "backend-logic/verseArch/templateCompiler/diversityCatalog.cjs"), "utf8").includes("key: 'wall-identity'"));
fs.rmSync(scratch, { recursive: true, force: true });
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.label}${r.detail ? `  [${r.detail}]` : ""}`);
const failed = results.filter((r) => !r.ok).length;
console.log(`Declaration delta check: ${results.length - failed}/${results.length}`);
process.exit(failed ? 1 : 0);
