// VERSE-B6S2 CP-04 (S2-17; android CP04-DECL-01, owner O1/O3/O9) — the CP-04
// declarations, compiled by the real compiler, and how they reach existing Verses.
//
// The applied change is recorded as a patch
// (docs/reports/verse-batch6/stage2/server/decl-deltas/cp04-declarations.applied.patch).
// This test reverse-applies it to a scratch copy of verseArch/, so "before" is the
// exact catalog of server 55927c6a, then compiles Reader, Showcase and Channel Hub
// Verses from both copies:
//   D1  every payload is valid
//   D2  Reader declares the shared invite mint and ledger in Members
//       (comms:invite, access:invite-links; POST/GET/DELETE /verses/:id/invites),
//       with its option source and no setup step; communication, rooms and chat stay off
//   D3  Showcase: moderation on (owner O1), the same invite group, and the member
//       report entry showcase:report-wall on the shared report intake
//   D4  Channel Hub is byte-identical before and after
//   D5  the stored recipe hash is unchanged (no drift is recorded for any Verse)
//   P1  NEW Verses carry the declarations at creation (the compile above)
//   P2  EXISTING Verses: the whole before/after difference lies in
//       manifest.runtime.commandPanel, the one path the existing release step
//       (scripts/refreshActiveCommandPanelManifests.mjs) may write; its patch
//       (the stored payload with the fresh commandPanel and firstRunTasks) is
//       valid and equals the fresh compile
//   F1  the fixture cp04.manifest-capabilities.json (existing vs new) matches the
//       real compiler (UPDATE_CONTRACT_FIXTURES=1 refreshes it)
// Run: node tests/verseB6S2Cp04Declarations.contract.mjs
process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "cp04-decl-not-a-real-key";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..");
const patchFile = path.join(repo, "docs/reports/verse-batch6/stage2/server/decl-deltas/cp04-declarations.applied.patch");
const fixtureFile = path.join(repo, "shared/contracts/verseCommandPanel/v1/fixtures/cp04.manifest-capabilities.json");
// Turn 29: the CP-07 declarations (C6-S2-DECL) were applied after CP-04, so
// this contract stays scoped to its own delta: `after04` is the source with the
// CP-07 patch reversed (newest first), and `scratch` (before) reverses CP-04 too.
const cp07PatchFile = path.join(repo, "docs/reports/verse-batch6/stage2/server/decl-deltas/cp07-declarations.patch");
const copyTree = (prefix) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  fs.cpSync(path.join(repo, "backend-logic/verseArch"), path.join(dir, "backend-logic/verseArch"), { recursive: true });
  fs.symlinkSync(path.join(repo, "backend-logic/node_modules"), path.join(dir, "backend-logic/node_modules"));
  fs.cpSync(path.join(repo, "backend-logic/package.json"), path.join(dir, "backend-logic/package.json"));
  return dir;
};
const after04 = copyTree("cp04-after-");
execFileSync("patch", ["-R", "-p1", "-s", "-i", cp07PatchFile], { cwd: after04 });
const scratch = copyTree("cp04-decl-");
execFileSync("patch", ["-R", "-p1", "-s", "-i", cp07PatchFile], { cwd: scratch });
execFileSync("patch", ["-R", "-p1", "-s", "-i", patchFile], { cwd: scratch });

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const { computeCompiledRecipeHash } = await import(path.join(repo, "backend-logic/verseArch/services/recipeInstanceService.js"));
const { semanticDiffPaths } = await import(path.join(repo, "backend-logic/verseArch/configCore/shadowParity.js"));
const RECIPES = [["editorial_journal", "reader"], ["gallery_showcase", "showcase_wall"], ["chat_community", "channel_hub"]];
function compileWith(root) {
  const req = createRequire(path.join(root, "backend-logic/verseArch/templateCompiler/index.cjs"));
  const tc = req(path.join(root, "backend-logic/verseArch/templateCompiler/index.cjs"));
  const out = {};
  for (const [archetype, recipe] of RECIPES) {
    const r = tc.resolveRecipeSelection({ archetype, recipe }).resolved;
    const cfg = { tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" }, name: "P", slug: "p",
      archetype: r.archetype, recipe: r.recipe, variant: r.variant, mode: r.mode, recipeStarter: r.starter };
    const c = tc.compileVersePayload("aesthetic_club", cfg, { verseId: 9 });
    const v = c.valid ? tc.validateCompiledPayload("aesthetic_club", c.payload) : { valid: false };
    out[recipe] = { valid: Boolean(c.valid && v.valid), payload: v.payload || c.payload, validate: tc.validateCompiledPayload };
  }
  return out;
}
const before = compileWith(scratch);
const after = compileWith(after04);
const caps = (p) => p?.manifest?.runtime?.commandPanel?.capabilities || {};
const control = (p, key) => (caps(p).operationalControls || []).find((c) => c.key === key) || null;
const section = (p, key) => (caps(p).sections || []).find((s) => s.key === key) || null;
const surface = (c, id) => (c?.surfaces || []).find((s) => s.commandId === id) || null;

for (const [, recipe] of RECIPES) check(`D1 ${recipe}: valid before and after`, before[recipe].valid && after[recipe].valid);

const invitesOk = (p) => {
  const c = control(p, "access");
  const mint = surface(c, "comms:invite");
  const ledger = surface(c, "access:invite-links");
  return c?.section === "members" && JSON.stringify(c.commandIds) === JSON.stringify(["comms:invite", "access:invite-links"])
    && mint?.submit?.method === "POST" && mint.submit.endpoint === "/verses/{verseId}/invites" && !mint.onSuccess?.completeSetupTask
    && ledger?.rows?.source === "invite-links" && ledger.rowActions?.[0]?.submit?.endpoint === "/verses/{verseId}/invites/id/{rowId}"
    && (caps(p).optionSources || []).some((s) => s.key === "invite-links" && s.endpoint === "/verses/{verseId}/invites")
    && section(p, "members")?.status === "available";
};
const noChat = (p) => ["communication", "rooms", "channels", "chat"].every((k) => caps(p)[k] === false);
const r = after.reader.payload, s = after.showcase_wall.payload;
check("D2 Reader: the invite mint and ledger in Members (existing endpoints, its own option source, no setup step)", invitesOk(r) && !control(before.reader.payload, "access"),
  JSON.stringify(control(r, "access")?.commandIds));
check("D2 Reader: communication, rooms, channels and chat stay off; its report control is unchanged", noChat(r)
  && JSON.stringify(control(r, "reporting")) === JSON.stringify(control(before.reader.payload, "reporting")));
check("D3 Showcase: moderation false -> true; the moderation section becomes available", caps(before.showcase_wall.payload).moderation === false
  && caps(s).moderation === true && section(s, "moderation")?.status === "available", JSON.stringify(section(s, "moderation")));
check("D3 Showcase: the same invite group in Members", invitesOk(s));
const wall = surface(control(s, "reporting"), "showcase:report-wall");
check("D3 Showcase: the member report entry showcase:report-wall on the shared intake (POST /verses/:id/moderation/reports, target_type from the command payload)",
  control(s, "reporting")?.section === "moderation" && JSON.stringify(control(s, "reporting").commandIds) === JSON.stringify(["showcase:report-wall"])
  && wall?.submit?.method === "POST" && wall.submit.endpoint === "/verses/{verseId}/moderation/reports"
  && wall.submit.body?.target_type?.seedFrom === "command.payload.target_type", JSON.stringify(wall?.submit));
check("D3 Showcase: communication, rooms, channels and chat stay off", noChat(s));
check("D4 Channel Hub is byte-identical before and after", JSON.stringify(before.channel_hub.payload) === JSON.stringify(after.channel_hub.payload));
for (const [, recipe] of RECIPES) {
  check(`D5 ${recipe}: the stored recipe hash is unchanged (no drift)`, computeCompiledRecipeHash(before[recipe].payload) === computeCompiledRecipeHash(after[recipe].payload));
}
check("P1 new Verses carry the declarations at creation (the compile above)", invitesOk(r) && invitesOk(s) && caps(s).moderation === true);

// P2: the existing release step may write only these paths (refreshActiveCommandPanelManifests.mjs).
const script = fs.readFileSync(path.join(repo, "backend-logic/scripts/refreshActiveCommandPanelManifests.mjs"), "utf8");
const allowed = JSON.parse(script.match(/const ALLOWED_PATHS = Object\.freeze\((\[[\s\S]*?\])\)/)[1].replace(/,\s*\]/, "]"));
for (const recipe of ["reader", "showcase_wall"]) {
  const stored = before[recipe].payload;
  const fresh = after[recipe].payload;
  const diff = semanticDiffPaths(stored, fresh);
  const outside = diff.filter((p) => !allowed.some((a) => p.startsWith(a)));
  // The script's own patch: the stored payload with the fresh commandPanel (and firstRunTasks).
  const patched = structuredClone(stored);
  patched.manifest.runtime.commandPanel = structuredClone(fresh.manifest.runtime.commandPanel);
  if (Array.isArray(fresh.manifest?.recipe?.firstRunTasks)) patched.manifest.recipe.firstRunTasks = structuredClone(fresh.manifest.recipe.firstRunTasks);
  const validated = after[recipe].validate("aesthetic_club", patched);
  check(`P2 ${recipe}: an existing Verse's difference lies only in ${allowed.join(" / ")} (${diff.length} paths); the refresh patch is valid and equals the fresh compile`,
    diff.length > 0 && outside.length === 0 && validated.valid && semanticDiffPaths(validated.payload, fresh).length === 0,
    JSON.stringify({ outside: outside.slice(0, 3), allowed }));
}

// F1: the realistic existing-vs-new fixture (capabilities subset, real compiler).
const subset = (p) => ({
  moderation: caps(p).moderation, communication: caps(p).communication,
  sections: (caps(p).sections || []).map((x) => ({ key: x.key, status: x.status, supply: x.supply })),
  operationalControls: (caps(p).operationalControls || []).map((c) => ({ key: c.key, section: c.section || null, commandIds: c.commandIds })),
  optionSources: (caps(p).optionSources || []).map((x) => x.key),
});
const fixture = {
  contract: "C6-S2-CP04-DECL",
  case: "Command Panel capabilities of a Reader and a Showcase Verse: `existing` = stored before the CP-04 declarations (compiled by server 55927c6a); `new` = compiled now (new Verses, and existing ones after their next compile or the owner's refresh). Real compiler; subset of manifest.runtime.commandPanel.capabilities.",
  recipes: Object.fromEntries(["reader", "showcase_wall"].map((recipe) => [recipe, { existing: subset(before[recipe].payload), new: subset(after[recipe].payload) }])),
};
const text = `${JSON.stringify(fixture, null, 2)}\n`;
if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(fixtureFile, text);
check("F1 the fixture cp04.manifest-capabilities.json matches the real compiler", fs.existsSync(fixtureFile) && fs.readFileSync(fixtureFile, "utf8") === text);

fs.rmSync(scratch, { recursive: true, force: true });
fs.rmSync(after04, { recursive: true, force: true });
for (const x of results) process.stdout.write(`${x.ok ? "PASS" : "FAIL"} ${x.label}${x.detail && !x.ok ? `\n     ${x.detail}` : ""}\n`);
const failed = results.filter((x) => !x.ok).length;
process.stdout.write(`CP-04 declarations contract: ${results.length - failed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
