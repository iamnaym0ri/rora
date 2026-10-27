// VERSE-B6S2 CP03-FREEZE-04 — the command freeze's scanner reads the members
// split truthfully and still reports a true absence.
//
// The freeze (tests/commandPanelFreeze/) derives each destination's requests,
// confirmation and visible outcome from source. After android split the
// members section into task pages, the old scanner reported false absences: no
// confirmation, no inline error, ":x/members" routes, and an intent "no longer
// emitted". The fix reads the real patterns; these checks pin both directions on
// source shaped like the real code (the full tree is checked by the freeze run
// itself on the combined client tree).
//
// CP03-FREEZE-WIN-01 (android #892): the freeze also runs in android's gated
// Windows build. W1-W6 drive the same path helpers with the win32 and posix
// path implementations, so the Windows shape is checked on any machine.
//
// Run: node tests/commandPanelFreezeScanner.contract.mjs
import fs from "node:fs";
import nodePath from "node:path";
import { __scanner } from "./commandPanelFreeze/destinations.mjs";
import { emittedIntentsIn } from "./commandPanelFreeze/intentSurface.mjs";
import { moduleDir, posixRelative, resolveModuleIn } from "./commandPanelFreeze/paths.mjs";

const { httpCalls, confirmationIn, outcomeIn } = __scanner;
const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });

// The members task page as written at android aa9a7b8a (trimmed).
const MEMBERS = `
function Section() {
  const base = \`/verses/\${encodeURIComponent(String(verseId))}\`;
  const roster = useCommandRead(key, async ({ signal }) => (await axios.get(\`\${base}/members\`, { signal })).data);
  const submit = async () => {
    try {
      const response = await axios.post(\`\${base}/members/\${encodeURIComponent(String(selected.subaccount_id))}/\${note ? 'notes' : 'moderate'}\`, body);
      setNotice(message);
    } catch (error) {
      const outcome = commandOutcome({ error });
      setNotice(outcome.outcomeState === 'uncertain' ? 'Unconfirmed.' : memberRefusal(error.response?.data?.reason));
    }
  };
  return <>
    <button onClick={() => page === 'note' ? submit() : setConfirm(true)}>Review change</button>
    {confirm && <button onClick={submit}>Confirm change</button>}
    {roster.state !== 'ready' && <CommandTaskState state={roster.state} title="Members couldn't be refreshed." />}
  </>;
}`;
const ROLES = `
function CommandRolesPage({ verseId }) {
  const base = \`/verses/\${encodeURIComponent(String(verseId))}/roles\`;
  const read = useCommandRead(key, async ({ signal }) => (await axios.get(base, { signal })).data);
  const save = async (remove) => { const response = await axios.put(base, body); };
  return <button onClick={() => setRemoving(true)}>Remove role</button>;
}`;

// P1-P4: the real patterns are seen.
const http = httpCalls(MEMBERS).direct.map((c) => `${c.method} ${c.url}`);
check("P1 a base constant and a conditional segment resolve to the real routes (GET members; POST …/moderate and …/notes)",
  JSON.stringify(http) === JSON.stringify(["GET /verses/:x/members", "POST /verses/:x/members/:x/moderate", "POST /verses/:x/members/:x/notes"]), JSON.stringify(http));
const roles = httpCalls(ROLES).direct.map((c) => `${c.method} ${c.url}`);
check("P2 a URL passed as an identifier resolves through its constant (GET/PUT /verses/:x/roles)",
  JSON.stringify(roles) === JSON.stringify(["GET /verses/:x/roles", "PUT /verses/:x/roles"]), JSON.stringify(roles));
const confirmation = confirmationIn(`${MEMBERS}\n${ROLES}`);
check("P3 the in-page review steps are a confirmation (reviewStep: setConfirm, setRemoving)",
  confirmation.mechanism === "reviewStep" && JSON.stringify(confirmation.actions) === JSON.stringify(["setConfirm", "setRemoving"]), JSON.stringify(confirmation));
const outcome = outcomeIn(MEMBERS);
check("P4 a catch block that sets a visible notice, and an in-place task state, are inline errors", outcome.inlineError === true, JSON.stringify(outcome));
check("P4 the in-place task state alone counts", outcomeIn("function A(){ return <CommandTaskState state=\"error\" title=\"Couldn't load\" /> }").inlineError === true);
check("P5 an optional emitIntent call with single quotes is an emission",
  JSON.stringify(emittedIntentsIn("void emitIntent?.({ type: 'REFRESH_VERSE_MEMBERS', from: 'X' });")) === JSON.stringify(["REFRESH_VERSE_MEMBERS"]));
check("P5 the original double-quoted form still counts",
  JSON.stringify(emittedIntentsIn('await emitIntent({ type: "OPEN_REPORT_TARGET_SHEET", payload });')) === JSON.stringify(["OPEN_REPORT_TARGET_SHEET"]));

// N1-N5: a true absence is still reported.
const destructiveNoStep = `
function Danger() {
  const remove = async () => { await axios.delete(\`/verses/\${id}/thing\`); };
  return <><button onClick={remove}>Delete</button><button onClick={() => setConfirm(false)}>Cancel</button></>;
}`;
check("N1 a destructive submit with no review step (only setConfirm(false)) is still mechanism none",
  confirmationIn(destructiveNoStep).mechanism === "none", JSON.stringify(confirmationIn(destructiveNoStep)));
const swallowed = `
function Quiet() {
  const save = async () => {
    try { await axios.post(\`/verses/\${id}/x\`, body); setNotice('Saved.'); }
    catch (error) { logger.warn({ error }, 'failed'); }
  };
  return <button onClick={save}>Save</button>;
}`;
check("N2 a catch that only logs (a success notice elsewhere) is still inlineError false", outcomeIn(swallowed).inlineError === false, JSON.stringify(outcomeIn(swallowed)));
check("N3 a URL identifier with no constant is not invented", httpCalls("const go = () => axios.get(url, {});").direct.length === 0);
check("N4 an unrelated call with a type field is not an intent emission",
  emittedIntentsIn("track({ type: 'PANEL_OPENED' }); dispatch({ type: \"SET_X\" });").length === 0);
check("N5 a lowercase type value is not an intent", emittedIntentsIn("emitIntent?.({ type: 'refresh' });").length === 0);

// W1-W6: portable source paths (CP03-FREEZE-WIN-01).
const SHAPES = {
  win32: { impl: nodePath.win32, repo: "C:\\rw\\main-b4", src: "C:\\rw\\main-b4\\rora-frontend\\src" },
  posix: { impl: nodePath.posix, repo: "/repo", src: "/repo/rora-frontend/src" },
};
const FROM = "blocks/features/commandPanelMembersSection.jsx";
for (const [name, { impl, src }] of Object.entries(SHAPES)) {
  const files = new Set([
    impl.join(src, "commands", "commandConfirmation.js"),
    impl.join(src, "commands", "pages", "CommandRolesPage.jsx"),
    impl.join(src, "blocks", "features", "commandPanelMembersSection.jsx"),
  ]);
  const exists = (candidate) => files.has(candidate);
  const ctx = { srcRoot: src, impl, exists };
  check(`W1 ${name}: an import with its extension resolves to the "/"-path inside src`,
    resolveModuleIn(ctx, FROM, "../../commands/commandConfirmation.js") === "commands/commandConfirmation.js",
    String(resolveModuleIn(ctx, FROM, "../../commands/commandConfirmation.js")));
  check(`W2 ${name}: an import without its extension finds .jsx; a sibling import resolves`,
    resolveModuleIn(ctx, FROM, "../../commands/pages/CommandRolesPage") === "commands/pages/CommandRolesPage.jsx"
      && resolveModuleIn(ctx, "commands/pages/CommandRolesPage.jsx", "../commandConfirmation") === "commands/commandConfirmation.js");
  check(`W3 ${name}: an import that leaves src, or names nothing, is null (never a drive-rooted or invented path)`,
    resolveModuleIn({ ...ctx, exists: () => true }, FROM, "../../../../outside/secret.js") === null
      && resolveModuleIn(ctx, FROM, "../../commands/missing") === null);
}
check("W4 the frozen emittedFrom shape: a file under the repo is the same \"/\"-path on win32 and posix; outside is null",
  posixRelative(SHAPES.win32.repo, "C:\\rw\\main-b4\\rora-frontend\\src\\a\\b.jsx", nodePath.win32) === "rora-frontend/src/a/b.jsx"
    && posixRelative(SHAPES.posix.repo, "/repo/rora-frontend/src/a/b.jsx", nodePath.posix) === "rora-frontend/src/a/b.jsx"
    && posixRelative(SHAPES.win32.repo, "D:\\other\\b.jsx", nodePath.win32) === null
    && posixRelative(SHAPES.posix.repo, "/repo", nodePath.posix) === null);
// W5: the defect, reproduced with the code it replaces (negative control).
const oldSlice = (root, candidate) => candidate.slice(root.length).replace(/^\//, "");
const winSliced = oldSlice(SHAPES.win32.src, "C:\\rw\\main-b4\\rora-frontend\\src\\commands\\commandConfirmation.js");
check("W5 negative control: the replaced slice leaves \\commands\\… on win32, which resolves to C:\\commands\\… (android's ENOENT)",
  winSliced === "\\commands\\commandConfirmation.js"
    && nodePath.win32.resolve(SHAPES.win32.src, winSliced) === "C:\\commands\\commandConfirmation.js"
    && oldSlice(SHAPES.posix.src, "/repo/rora-frontend/src/commands/commandConfirmation.js") === "commands/commandConfirmation.js",
  `${winSliced} -> ${nodePath.win32.resolve(SHAPES.win32.src, winSliced)}`);
// W7 (CP03-FREEZE-WIN-02, iMac #897): a module's directory comes from fileURLToPath,
// never from a URL's pathname (percent-encoded; "/C:/…" on Windows).
const W7 = [
  ["win32 drive", "file:///C:/rw/main-b4/backend-logic/tests/x.mjs", nodePath.win32, "C:\\rw\\main-b4\\backend-logic\\tests"],
  ["win32 drive + space", "file:///C:/rw/space%20checkout/backend-logic/tests/x.mjs", nodePath.win32, "C:\\rw\\space checkout\\backend-logic\\tests"],
  ["posix + space", "file:///repo/space%20checkout/backend-logic/tests/x.mjs", nodePath.posix, "/repo/space checkout/backend-logic/tests"],
];
for (const [label, url, impl, expected] of W7) {
  const old = impl.dirname(new URL(url).pathname);
  check(`W7 ${label}: moduleDir is the real directory; the old pathname form is not (negative control)`,
    moduleDir(url, impl) === expected && old !== expected, `${moduleDir(url, impl)} | old ${old}`);
}

// W6: no freeze module or command-panel contract slices a root path, imports a
// raw path, or takes a directory from a URL's pathname.
const here = moduleDir(import.meta.url);
const guarded = ["commandPanelFreeze/destinations.mjs", "commandPanelFreeze/intentSurface.mjs", "commandPanelFreeze/inventory.mjs",
  "commandPanelFreeze/contexts.mjs", "commandPanelFreeze.contract.mjs", "commandPanelOperationsContract.mjs", "commandPanelOperationsIsolation.mjs",
  "commandPanelPhase4.contract.mjs", "commandPanelPhase6.contract.mjs", "commandPanelExecution.contract.mjs",
  "commandPanelFreezeScanner.contract.mjs", "verseB6S2Cp04Declarations.contract.mjs", "verseB6S2DeclarationDeltaCheck.mjs"];
const offenders = guarded.filter((rel) => {
  const text = fs.readFileSync(nodePath.join(here, rel), "utf8");
  return /\.slice\((?:FRONTEND|resolve\(REPO_ROOT|REPO_ROOT|ROOT)[^)]*\)?\.length/.test(text)
    || /\bimport\(\s*(?:resolve|FRONTEND|BACKEND)\(/.test(text)
    || /new URL\(import\.meta\.url\)\.pathname/.test(text);
});
check("W6 no freeze module or command-panel contract slices a root path, imports a raw filesystem path, or reads a directory from a URL pathname",
  offenders.length === 0, offenders.join(", "));

for (const r of results) process.stdout.write(`${r.ok ? "PASS" : "FAIL"} ${r.label}${r.ok || !r.detail ? "" : `\n     ${r.detail}`}\n`);
const failed = results.filter((r) => !r.ok).length;
process.stdout.write(`Command freeze scanner contract: ${results.length - failed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
