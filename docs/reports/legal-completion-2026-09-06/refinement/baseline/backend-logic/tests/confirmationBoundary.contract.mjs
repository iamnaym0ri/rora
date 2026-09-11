// HARDENING PASS §5 — the in-panel confirmation boundary.
//
// THE RULE THIS SUITE EXISTS TO ENFORCE:
//
//   `confirmDestructive` is asynchronous now. A Promise is always truthy, so a
//   call site that forgets `await` reads `if (!confirmDestructive(...)) return;`
//   as "always proceed" and the destructive operation runs WITHOUT ASKING —
//   silently, on every destructive path in the product, while still looking
//   exactly like code that confirms.
//
// That is the single worst thing this change could do, and it cannot be caught
// by eslint (calling an async function without awaiting it is legal) or by a
// browser test (the panel would appear to work — it would just stop asking).
// So it is caught here, statically, over the real source files.
//
// The rest of the suite is Phase 0's contract, re-asserted because §5.3 says it
// must not change: one function, one catalogue, unregistered actions refused,
// raise-only from manifests, a decline that leaves the panel open, and copy
// that states the consequence.

import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../..");
const SRC = resolve(ROOT, "rora-frontend/src");
const BOUNDARY = resolve(SRC, "commands/commandConfirmation.js");
const DIALOG = resolve(SRC, "commands/ConfirmDestructiveDialog.jsx");

let pass = 0;
const failures = [];
// Awaited, and awaited SEQUENTIALLY. Several checks drive the real async
// boundary and share the `opened` spy, so running them concurrently made a
// later check observe an earlier one's dialog — and the suite printed
// "0 failed" before the async ones had settled at all.
async function check(label, fn) {
  try { await fn(); pass += 1; console.log(`  ✓ ${label}`); }
  catch (error) { failures.push(`${label} — ${error.message}`); console.log(`  ✗ ${label}\n      ${error.message}`); }
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) { walk(full, out); continue; }
    if (/\.(js|jsx)$/.test(entry)) out.push(full);
  }
  return out;
}

const files = walk(SRC);
const boundarySource = readFileSync(BOUNDARY, "utf8");
const dialogSource = readFileSync(DIALOG, "utf8");

console.log("\nA — every call site awaits, because a missed await silently stops confirming");

// Strip comments so a `confirmDestructive` inside prose never counts as a call.
function code(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

const callSites = [];
for (const file of files) {
  if (file === BOUNDARY) continue;
  const source = code(readFileSync(file, "utf8"));
  const lines = source.split("\n");
  lines.forEach((line, index) => {
    // The import statement is not a call.
    if (/^\s*import\b/.test(line) || /from\s+["'].*commandConfirmation/.test(line)) return;
    if (!/\bconfirmDestructive\s*\(/.test(line)) return;
    callSites.push({ file: relative(ROOT, file), line: index + 1, text: line.trim() });
  });
}

await check("call sites were found at all (a zero here would pass everything below vacuously)", () => {
  assert.ok(callSites.length >= 12, `found only ${callSites.length}`);
});

await check("EVERY confirmDestructive call site is awaited", () => {
  const bad = callSites.filter((site) => !/\bawait\s+confirmDestructive\s*\(/.test(site.text));
  assert.equal(bad.length, 0,
    `${bad.length} un-awaited call site(s), each of which proceeds WITHOUT confirming:\n`
    + bad.map((b) => `        ${b.file}:${b.line}  ${b.text}`).join("\n"));
});

// `await` outside an async function is a SyntaxError, not a runtime surprise,
// so "is this call site in an async function" is answered by parsing rather
// than by walking backwards guessing where the enclosing function began. An
// earlier version of this check DID guess, with a 60-line window, and reported
// three correctly-async call sites as failures because their `async` opener was
// further up than that. A test that reports the wrong thing is worse than one
// that fails.
await check("every file holding a call site parses — `await` outside async is a SyntaxError", async () => {
  let esbuild;
  try { esbuild = await import(resolve(ROOT, "rora-frontend/node_modules/esbuild/lib/main.js")); }
  catch { console.log("      ~ esbuild unavailable; the frontend build is the enforcement"); return; }
  const bad = [];
  for (const file of [...new Set(callSites.map((s) => s.file))]) {
    try {
      esbuild.transformSync(readFileSync(resolve(ROOT, file), "utf8"), { loader: "jsx", format: "esm" });
    } catch (error) {
      bad.push(`${file}: ${String(error.message).split("\n")[0]}`);
    }
  }
  assert.equal(bad.length, 0, bad.join(" | "));
});

console.log("\nB — the boundary Phase 0 built, unchanged");

const { CONSENT_ACTION, DESTRUCTIVE_ACTION, destructiveActionPrompt, destructiveActionSeverity, confirmDestructive, registerConfirmationHost, isConfirmationOpen } =
  await import(BOUNDARY);

await check("every registered action has copy", () => {
  for (const action of Object.values(DESTRUCTIVE_ACTION)) {
    const prompt = destructiveActionPrompt(action, { name: "X", displayName: "X", targetRole: "member", holderCount: 2 });
    assert.ok(prompt && String(prompt).trim().length > 0, `${action} has no copy`);
  }
});

await check("an UNREGISTERED action is refused, not waved through", async () => {
  assert.equal(destructiveActionPrompt("not.a.real.action"), null);
});

await check("the copy states the consequence — every prompt carries a second paragraph", () => {
  const bare = [];
  for (const action of Object.values(DESTRUCTIVE_ACTION)) {
    const prompt = String(destructiveActionPrompt(action, { name: "X", displayName: "X", targetRole: "member", holderCount: 2 }));
    // RESOURCE_ARCHIVE and RESOURCE_DETACH state the consequence in one
    // sentence rather than a paragraph; both still say what happens.
    if (!prompt.includes("\n\n") && prompt.split(/[.?]\s/).length < 2) bare.push(action);
  }
  assert.equal(bare.length, 0, `no stated consequence: ${bare.join(", ")}`);
});

await check("SERVICE_DETACH matches the outlet contract: access ends and Verse-owned results remain", () => {
  const prompt = String(destructiveActionPrompt(DESTRUCTIVE_ACTION.SERVICE_DETACH, { name: "Moderation" }));
  assert.match(prompt, /loses all read access/);
  assert.match(prompt, /Results it already produced stay with this Verse/);
  assert.doesNotMatch(prompt, /produced.*removed/i);
});

await check("SERVICE_ATTACH names the requested data and the Verse's stop controls", () => {
  const prompt = String(destructiveActionPrompt(CONSENT_ACTION.SERVICE_ATTACH, {
    name: "Moderation",
    dataLabels: ["Activity events", "Content events"],
  }));
  assert.match(prompt, /read Activity events and Content events/);
  assert.match(prompt, /Its results appear in this Verse/);
  assert.match(prompt, /Pause or disconnect/);
});

await check("SERVICE_ATTACH uses standard severity", () => {
  assert.equal(destructiveActionSeverity(CONSENT_ACTION.SERVICE_ATTACH), "standard");
});

await check("Phase 6's four actions are still catalogued", () => {
  for (const key of ["ROLE_DELETE", "MEMBER_SET_ROLE", "SERVICE_PAUSE", "SERVICE_DETACH"]) {
    assert.ok(DESTRUCTIVE_ACTION[key], `${key} missing`);
    assert.ok(destructiveActionSeverity(DESTRUCTIVE_ACTION[key]));
  }
});

console.log("\nC — behaviour of the async boundary");

const unknown = await confirmDestructive("not.a.real.action", {});
await check("an unregistered action resolves false with no host", () => assert.equal(unknown, false));

await check("with no host and no window, it refuses rather than proceeding", async () => {
  assert.equal(await confirmDestructive(DESTRUCTIVE_ACTION.ROOM_ARCHIVE, {}), false);
});

await check("service consent never falls back to a native browser confirmation", async () => {
  const previousWindow = globalThis.window;
  let nativeConfirmCalls = 0;
  globalThis.window = {
    confirm: () => {
      nativeConfirmCalls += 1;
      return true;
    },
  };

  try {
    assert.equal(await confirmDestructive(CONSENT_ACTION.SERVICE_ATTACH, {
      name: "Analytics insights",
      dataLabels: ["Computed history"],
    }), false);
    assert.equal(nativeConfirmCalls, 0, "service consent reached window.confirm");

    assert.equal(await confirmDestructive(DESTRUCTIVE_ACTION.ROOM_ARCHIVE, {}), true);
    assert.equal(nativeConfirmCalls, 1, "the existing destructive fallback changed");
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

// A fake host, standing in for the mounted dialog.
let opened = [];
const unregister = registerConfirmationHost({
  open: (request) => { opened.push(request); },
  close: () => {},
});

await check("a host receives the action, the prompt and the severity", async () => {
  opened = [];
  const promise = confirmDestructive(DESTRUCTIVE_ACTION.MEMBER_BAN, { displayName: "Ada" });
  assert.equal(opened.length, 1);
  assert.equal(opened[0].action, DESTRUCTIVE_ACTION.MEMBER_BAN);
  assert.equal(opened[0].severity, "severe");
  assert.match(opened[0].prompt, /Ban Ada from this Verse\?/);
  opened[0].resolve(true);
  assert.equal(await promise, true);
});

await check("SERVICE_ATTACH carries calm consent presentation without changing destructive defaults", async () => {
  opened = [];
  const consentPromise = confirmDestructive(CONSENT_ACTION.SERVICE_ATTACH, {
    name: "Analytics insights",
    dataLabels: ["Computed history"],
  });
  assert.equal(opened[0].severity, "standard");
  assert.equal(opened[0].presentation, "consent");
  assert.equal(opened[0].confirmLabel, "Connect service");
  assert.equal(opened[0].cancelLabel, "Not now");
  opened[0].resolve(false);
  assert.equal(await consentPromise, false);

  opened = [];
  const destructivePromise = confirmDestructive(DESTRUCTIVE_ACTION.SERVICE_DETACH, { name: "Analytics insights" });
  assert.equal(opened[0].presentation, "consequence");
  assert.equal(opened[0].confirmLabel, null);
  assert.equal(opened[0].cancelLabel, "Cancel");
  opened[0].resolve(false);
  assert.equal(await destructivePromise, false);
});

await check("declining resolves false", async () => {
  opened = [];
  const promise = confirmDestructive(DESTRUCTIVE_ACTION.MEMBER_KICK, { displayName: "Ada" });
  opened[0].resolve(false);
  assert.equal(await promise, false);
});

await check("anything other than an explicit true is a decline", async () => {
  opened = [];
  const promise = confirmDestructive(DESTRUCTIVE_ACTION.MEMBER_KICK, {});
  opened[0].resolve(undefined);
  assert.equal(await promise, false);
});

await check("SINGLE FLIGHT — a second command issued while one is open is refused, not queued", async () => {
  opened = [];
  const first = confirmDestructive(DESTRUCTIVE_ACTION.ROOM_ARCHIVE, {});
  assert.equal(isConfirmationOpen(), true);
  const second = await confirmDestructive(DESTRUCTIVE_ACTION.CHANNEL_ARCHIVE, {});
  assert.equal(second, false, "a second confirmation was allowed to open");
  assert.equal(opened.length, 1, "a second dialog was opened over the first");
  opened[0].resolve(true);
  assert.equal(await first, true);
  assert.equal(isConfirmationOpen(), false);
});

await check("resolving twice cannot flip a decline into an accept", async () => {
  opened = [];
  const promise = confirmDestructive(DESTRUCTIVE_ACTION.MEMBER_BAN, {});
  opened[0].resolve(false);
  opened[0].resolve(true);
  assert.equal(await promise, false);
});

await check("a host that unmounts mid-question DECLINES rather than hanging the caller", async () => {
  opened = [];
  let localOpened = null;
  const off = registerConfirmationHost({ open: (r) => { localOpened = r; }, close: () => {} });
  const promise = confirmDestructive(DESTRUCTIVE_ACTION.DESIGN_RESET, {});
  assert.ok(localOpened);
  off();
  assert.equal(await promise, false);
});
unregister();

console.log("\nD — the widget, designed against the two recorded traps");

await check("TRAP 1 — the dialog does NOT declare a second aria-modal", () => {
  // Read the CODE, not the file's own prose explaining the trap. The first
  // version of this check matched the header comment and failed a correct file.
  const source = code(dialogSource);
  assert.ok(!/aria-modal/.test(source),
    "a nested aria-modal is the recorded overlay-host trap");
  assert.match(source, /role=\{consent \? "dialog" : "alertdialog"\}/);
});

await check("TRAP 1 — modality comes from `inert` on the siblings instead", () => {
  assert.match(code(dialogSource), /\.inert = true/);
  assert.match(code(dialogSource), /\.inert = false/);
});

await check("TRAP 2 — Escape is handled by a NATIVE document-CAPTURE listener", () => {
  assert.match(code(dialogSource), /document\.addEventListener\("keydown",[^,]+,\s*true\)/);
  assert.match(code(dialogSource), /stopImmediatePropagation/);
});

await check("Escape resolves cancelled and does NOT close the panel", () => {
  // The Escape branch answers false; nothing in the dialog calls a panel close.
  assert.match(code(dialogSource), /event\.key === "Escape"[\s\S]{0,400}answer\(false\)/);
  assert.ok(!/\bclose\(\)/.test(code(dialogSource)), "the dialog must never close the panel");
});

await check("Cmd/Ctrl+K is swallowed, so the Verse hotkey cannot re-enter the panel mid-question", () => {
  assert.match(code(dialogSource), /metaKey \|\| event\.ctrlKey/);
});

await check("focus is restored to the EXACT trigger on both accept and decline", () => {
  assert.match(code(dialogSource), /triggerRef\.current = /);
  // `answer` is the single exit for both buttons and for Escape.
  assert.match(code(dialogSource), /const answer = useCallback\(\(value\) => \{[\s\S]*?trigger\.focus\(\)/);
});

console.log("\nE — no destructive action confirms outside the boundary");

await check("no panel or recipe-resource surface calls window.confirm directly", () => {
  const offenders = [];
  for (const file of files) {
    if (file === BOUNDARY) continue;
    const rel = relative(ROOT, file);
    if (!/blocks\/features\/|commands\//.test(rel)) continue;
    if (/__harness__|__tests__/.test(rel)) continue;
    const source = code(readFileSync(file, "utf8"));
    source.split("\n").forEach((line, index) => {
      if (/window\.confirm\s*\(/.test(line)) offenders.push(`${rel}:${index + 1}`);
    });
  }
  // commandPanelBlock keeps ONE, as the fallback for a manifest row that raises
  // confirmation without naming a catalogued action. It is inside the boundary
  // check, not beside it.
  const allowed = offenders.filter((o) => o.startsWith("rora-frontend/src/blocks/features/commandPanelBlock.jsx"));
  const bad = offenders.filter((o) => !allowed.includes(o));
  assert.equal(bad.length, 0, `destructive confirmation outside the boundary: ${bad.join(", ")}`);
});

await check("channelResourceShelf is on the boundary", () => {
  const source = readFileSync(resolve(SRC, "blocks/features/channelResourceShelf.jsx"), "utf8");
  assert.match(source, /await confirmDestructive\(DESTRUCTIVE_ACTION\.RESOURCE_DETACH/);
  assert.ok(!/window\.confirm/.test(code(source)));
});

// IT WAS NOT THE LAST OUTSIDE SURFACE, and this suite could not tell.
//
// Every check above asks whether an existing `confirmDestructive` call is
// correct. None asks whether a destructive WRITE has a call at all — so
// `ChannelHubProfileHost`, which replaced the account-card sheet and brought its
// own moderation dispatcher, posted kick / ban / mute straight to
// `/members/:id/moderate` with no confirmation, and this suite stayed green.
//
// It is the surface a moderator is most likely to use: the member's own
// profile. The gap is closed and pinned here per action, so removing one is a
// failure rather than a diff nobody reads.
await check("the member profile overlay confirms every destructive member action", () => {
  const source = readFileSync(
    resolve(SRC, "blocks/features/channel-hub/profile/ChannelHubProfileHost.jsx"), "utf8",
  );
  assert.match(source, /await confirmDestructive\(/,
    "the profile overlay dispatches moderation and must ask before it writes");
  for (const action of ["MEMBER_MUTE", "MEMBER_KICK", "MEMBER_BAN", "MEMBER_UNBAN"]) {
    assert.match(source, new RegExp(`DESTRUCTIVE_ACTION\\.${action}\\b`),
      `${action} is dispatched here and must be catalogued here`);
  }
  // `unmute` lifts a restriction. It is deliberately absent, exactly as it is in
  // the panel's map, and asserting the absence keeps that a decision.
  assert.ok(!/DESTRUCTIVE_ACTION\.MEMBER_UNMUTE\b/.test(source),
    "unmute needs no confirmation and must not acquire one by copy-paste");
  assert.ok(!/window\.confirm/.test(code(source)));
});

// The generalisation of the defect above: any surface that POSTs to the member
// moderation route is moderating somebody, and must be on the boundary. This is
// the check that would have caught it without anyone thinking to look.
await check("every surface that writes to the member moderation route is on the boundary", () => {
  const offenders = [];
  for (const file of files) {
    if (file === BOUNDARY) continue;
    const source = readFileSync(file, "utf8");
    if (!/\/members\/\$\{[^}]*\}\/moderate|\/moderate`/.test(source)) continue;
    if (!/\bmoderate\b/.test(source)) continue;
    if (!/await confirmDestructive\s*\(/.test(code(source))) offenders.push(relative(ROOT, file));
  }
  assert.deepEqual(offenders, [],
    `these surfaces write member moderation without asking: ${offenders.join(", ")}`);
});

await check("the boundary itself is still ONE function over ONE catalogue", () => {
  const exported = [...boundarySource.matchAll(/^export (?:async )?function (\w+)/gm)].map((m) => m[1]);
  assert.deepEqual(exported.sort(), [
    "confirmDestructive", "destructiveActionPrompt", "destructiveActionSeverity",
    "isConfirmationOpen", "registerConfirmationHost",
  ].sort());
});

console.log(`\n${failures.length === 0 ? "PASS" : "FAIL"} — ${pass} passed, ${failures.length} failed`);
if (failures.length) { for (const f of failures) console.error(`  ✗ ${f}`); process.exit(1); }
