// Command Panel V2 — Phase 0a. Intent-surface derivation.
// ---------------------------------------------------------------------------
// Derives the DESTINATION side of the panel from real source: every `case` in
// verseNav's `handleIntent` switch, what each case reaches, and the action-sheet
// registry. Nothing here is transcribed by hand — the case list, the sheet list
// and the destination classification are all read out of the files.
//
// This module is the register Phase 0 builds its handler allowlist from.
//
// Pure. No network, no DB, no React. Reads two source files as text.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { posixRelative } from "./paths.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(HERE, "../../..");

export const VERSE_NAV_PATH   = "rora-frontend/src/verseNav.jsx";
export const ACTION_SHEET_PATH = "rora-frontend/src/blocks/features/actionSheetBlock.jsx";

function readRepo(relPath) {
  return readFileSync(resolve(REPO_ROOT, relPath), "utf8");
}

// ── The switch body ─────────────────────────────────────────────────────────
// `handleIntent` is one 3,400-line switch. Rather than regexing the whole file
// (which would catch `case` arms in unrelated helpers), find the switch header
// and walk braces to its matching close, then parse only that span.
function extractSwitchBody(source) {
  const header = "switch (intent.type) {";
  const start = source.indexOf(header);
  if (start === -1) throw new Error(`intentSurface: could not find \`${header}\` in ${VERSE_NAV_PATH}`);
  const bodyStart = start + header.length;

  let depth = 1;
  let i = bodyStart;
  // Skip string/template/comment content so a brace inside them cannot end the
  // walk early. This is deliberately conservative: it tracks the three quote
  // kinds and both comment forms, which is all this file uses.
  let mode = "code";
  while (i < source.length && depth > 0) {
    const ch = source[i];
    const next = source[i + 1];
    if (mode === "code") {
      if (ch === "/" && next === "/") { mode = "line-comment"; i += 2; continue; }
      if (ch === "/" && next === "*") { mode = "block-comment"; i += 2; continue; }
      if (ch === '"' || ch === "'" || ch === "`") { mode = ch; i += 1; continue; }
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      i += 1;
      continue;
    }
    if (mode === "line-comment") {
      if (ch === "\n") mode = "code";
      i += 1;
      continue;
    }
    if (mode === "block-comment") {
      if (ch === "*" && next === "/") { mode = "code"; i += 2; continue; }
      i += 1;
      continue;
    }
    // inside a string/template
    if (ch === "\\") { i += 2; continue; }
    if (ch === mode) mode = "code";
    i += 1;
  }
  if (depth !== 0) throw new Error("intentSurface: unbalanced braces walking the handleIntent switch");
  return { body: source.slice(bodyStart, i - 1), offset: bodyStart };
}

function lineOf(source, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) if (source[i] === "\n") line += 1;
  return line;
}

// ── Case extraction ─────────────────────────────────────────────────────────
// Cases are `case "INTENT":`. Consecutive cases with no body between them are
// fall-through groups sharing one handler (e.g. OPEN_SERIES / OPEN_SERIES_FEED
// / OPEN_SERIES_CHAT). They are recorded as one arm with several intents so the
// freeze does not claim three independent handlers where there is one.
export function extractIntentCases() {
  const source = readRepo(VERSE_NAV_PATH);
  const { body, offset } = extractSwitchBody(source);

  const caseRe = /(^|\n)\s*case\s+"([A-Z0-9_]+)"\s*:/g;
  const hits = [];
  let m;
  while ((m = caseRe.exec(body)) !== null) {
    hits.push({
      intent: m[2],
      // `matchStart` is where the `case` keyword begins; `start` is just past
      // its colon. The distinction matters: a fall-through arm is detected by
      // slicing from one case's colon to the NEXT case's keyword, so the next
      // `case "X":` text must not land inside the slice.
      matchStart: m.index + m[0].indexOf("case"),
      start: m.index + m[0].length,
      line: lineOf(source, offset + m.index + m[0].indexOf("case")),
    });
  }
  const defaultIdx = body.search(/(^|\n)\s*default\s*:/);
  const endOfCases = defaultIdx === -1 ? body.length : defaultIdx;

  const arms = [];
  for (let i = 0; i < hits.length; i += 1) {
    const hit = hits[i];
    const nextStart = i + 1 < hits.length ? hits[i + 1].matchStart : endOfCases;
    const between = body.slice(hit.start, nextStart);
    // A fall-through arm has nothing but whitespace/comments before the next case.
    const meaningful = between
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/[^\n]*/g, "")
      .trim();
    const fallsThrough = meaningful.length === 0 && i + 1 < hits.length;
    if (fallsThrough) {
      arms.push({ intents: [hit.intent], line: hit.line, body: "", fallsThrough: true });
      continue;
    }
    // Absorb any immediately preceding fall-through arms into this one.
    const group = [hit.intent];
    let j = arms.length - 1;
    while (j >= 0 && arms[j].fallsThrough) {
      group.unshift(...arms[j].intents);
      arms.pop();
      j -= 1;
    }
    arms.push({ intents: group, line: arms.length && group.length > 1 ? undefined : hit.line, body: between, fallsThrough: false });
    arms[arms.length - 1].line = arms[arms.length - 1].line ?? hit.line;
  }

  const hasDefault = defaultIdx !== -1;
  const defaultBody = hasDefault ? body.slice(defaultIdx, Math.min(defaultIdx + 600, body.length)) : "";

  return {
    arms: arms.map((arm) => ({
      intents: arm.intents,
      line: arm.line,
      ...classifyArm(arm.body),
    })),
    intents: arms.flatMap((a) => a.intents),
    hasDefault,
    // Phase 0 — "an intent not in the registry fails visibly with a named
    // error". `warn-only` was the pre-Phase-0 state and had to stay
    // distinguishable from it, so a returned failure is checked FIRST: an arm
    // that both warns and returns a typed failure is `typed-failure`, because
    // what the user gets is the failure and the warning is only for the log.
    defaultHandling: hasDefault
      ? (/\breturn\s+failed\s*\(/.test(defaultBody)
        ? "typed-failure"
        : (/logVerseDebugWarn|console\.warn/.test(defaultBody) ? "warn-only" : "silent"))
      : "none",
  };
}

// ── Destination classification ──────────────────────────────────────────────
// The recon named four destination shapes. Derivation finds two more that the
// four-shape model does not cover (`navigate` and pure client state), so they
// are classified honestly rather than forced into the four. Reported as a
// deviation rather than silently reconciled.
export const DESTINATION_SHAPES = Object.freeze({
  SHEET: "sheet",                    // opens an action sheet (which may call an API)
  EMBEDDED: "embedded",              // reopens the panel on an embedded section
  FOCUS_INLINE: "focus-inline",      // queries the DOM and focuses/scrolls existing UI
  RUNTIME_DISPATCH: "runtime-dispatch", // window event or the reader runtime registry
  NAVIGATE: "navigate",              // route change
  DIRECT_API: "direct-api",          // the case itself calls axios
  CLIENT_STATE: "client-state",      // mutates routeState/overlay only
  HELPER_CALL: "helper-call",        // delegates to a bound helper in the shell
  BROWSER_API: "browser-api",        // window.open / clipboard / share
  UNCLASSIFIED: "unclassified",
});

// The shell helpers a case may delegate to instead of acting directly. Derived
// from the arm text; listed explicitly so a NEW helper shows up as
// `unclassified` rather than being silently absorbed into `helper-call`.
const SHELL_HELPERS = [
  "markChannelRead", "navTabletSection", "dispatchTabletUiClose", "refreshRecipeState",
  "refreshVerseRooms", "refreshVerseMembers", "refetchVerse", "applyVerseUpdate",
  "patchUserSubAccount", "fetchVerseSettings",
];

// Comment-stripped, whitespace-collapsed hash of the handler body. This is the
// freeze's real safety net: the destination classifier below is a heuristic and
// will have blind spots, but ANY edit to a handler changes this hash. A shape
// the classifier cannot name is still frozen by its content.
function fingerprint(body) {
  const stripped = body
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\n]*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    bodyHash: createHash("sha256").update(stripped).digest("hex").slice(0, 16),
    bodyChars: stripped.length,
  };
}

function classifyArm(body) {
  const sheets = Array.from(body.matchAll(/sheet:\s*"([A-Za-z0-9_]+)"/g)).map((m) => m[1]);
  const uniqueSheets = Array.from(new Set(sheets));
  const shapes = new Set();

  if (uniqueSheets.includes("commandPanel")) shapes.add(DESTINATION_SHAPES.EMBEDDED);
  if (uniqueSheets.some((s) => s !== "commandPanel")) shapes.add(DESTINATION_SHAPES.SHEET);
  if (/document\.(querySelector|getElementById)/.test(body) && /\.focus\(\)|scrollIntoView/.test(body)) {
    shapes.add(DESTINATION_SHAPES.FOCUS_INLINE);
  }
  // `dispatchRuntimeWindowAction` is Phase 0's acknowledged replacement for a
  // bare `window.dispatchEvent`. Recognised here so the three window-event
  // recipes keep their true shape instead of regressing to `unclassified` — the
  // classifier is a heuristic, and a heuristic that has not been told about a
  // new helper reports a WRONG shape, not a missing one.
  if (/window\.dispatchEvent|dispatchRuntimeWindowAction|dispatchReaderRuntimeAction|dispatchRecipeRuntimeAction/.test(body)) {
    shapes.add(DESTINATION_SHAPES.RUNTIME_DISPATCH);
  }
  if (/\baxios\s*\.\s*(get|post|patch|put|delete)/.test(body)) shapes.add(DESTINATION_SHAPES.DIRECT_API);
  if (/\bnavigate\(|\bnav\(/.test(body)) shapes.add(DESTINATION_SHAPES.NAVIGATE);
  if (shapes.size === 0 && /patchState\(|setRouteState\(/.test(body)) shapes.add(DESTINATION_SHAPES.CLIENT_STATE);
  if (shapes.size === 0 && /window\.(open|navigator)|navigator\.(share|clipboard)/.test(body)) {
    shapes.add(DESTINATION_SHAPES.BROWSER_API);
  }
  if (shapes.size === 0 && SHELL_HELPERS.some((h) => new RegExp(`\\b${h}\\(`).test(body))) {
    shapes.add(DESTINATION_SHAPES.HELPER_CALL);
  }
  if (shapes.size === 0) shapes.add(DESTINATION_SHAPES.UNCLASSIFIED);

  return {
    sheets: uniqueSheets,
    ...fingerprint(body),
    destinationShapes: Array.from(shapes).sort(),
    // Recorded because Phase 0's whole point is that before it, this was almost
    // always "nothing". Derived from whether the arm ITSELF surfaces an outcome
    // — a toast or an inline error written by the arm. Phase 0 deliberately
    // moved most reporting OUT of the arms and into one reporter, so several
    // arms go true → false here while the user is told MORE, not less. That is
    // why the next field exists and why this one was not redefined to hide it.
    surfacesOutcome: /toast\.(success|error)|setError|showError/.test(body),
    // Phase 0 — does this arm return a typed CommandResult? This is the property
    // the phase adds, so it is derived and frozen rather than asserted in prose.
    // An arm that returns one cannot close the panel reporting nothing.
    returnsTypedResult: /\breturn\s+(completed|accepted|failed|unavailable|cancelled|partiallyApplied)\s*\(/.test(body),
    hasOwnerGate: /currentUserRole\s*!==\s*"owner"/.test(body),
    callsAxios: /\baxios\s*\.\s*(get|post|patch|put|delete)/.test(body),
  };
}

// ── Action sheet registry ───────────────────────────────────────────────────
export function extractSheetRegistry() {
  const source = readRepo(ACTION_SHEET_PATH);
  const start = source.indexOf("const SHEET_REGISTRY = {");
  if (start === -1) throw new Error("intentSurface: SHEET_REGISTRY not found");
  const end = source.indexOf("\n};", start);
  const block = source.slice(start, end);
  const re = /^\s*([A-Za-z0-9_]+):\s*\{\s*title:\s*"([^"]*)",\s*Component:\s*([A-Za-z0-9_]+)/gm;
  const out = [];
  let m;
  while ((m = re.exec(block)) !== null) {
    out.push({ key: m[1], title: m[2], component: m[3] });
  }
  return out;
}

// ── Every intent EMITTED anywhere in the frontend ───────────────────────────
// The command cross-reference only sees intents commands emit. The dangerous
// set is wider: a sheet, a runtime block or another handler can emit an intent
// that has no case, and it fails exactly as silently. `REFRESH_VERSE_MEMBERS`
// is the known example — MemberModerationSheet emits it after a successful role
// change and verseNav has no arm for it, so the roster stays stale (H10).
// Scanning for emitted literals is how the rest of that set is found rather
// than assumed.
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n")
    .map((line) => {
      const i = line.indexOf("//");
      return i === -1 ? line : line.slice(0, i);
    })
    .join("\n");
}

export function extractEmittedIntents() {
  const srcRoot = resolve(REPO_ROOT, "rora-frontend/src");
  const files = [];
  (function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      // `__harness__` joins the skip list in Phase 0. FIXTURE_ONLY harness
      // pages are not `vite build` inputs and never ship, so an intent named
      // inside one is not part of the product's emitted surface — but the
      // scanner had no way to know that and would have frozen a fixture's
      // deliberately-forged intent as though a real component emitted it. The
      // Design Studio harness set the precedent for keeping fixtures out of
      // `dist`; this keeps them out of the baseline too.
      if (entry.name === "node_modules" || entry.name === "__tests__" || entry.name === "__harness__") continue;
      const full = resolve(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(jsx?|tsx?)$/.test(entry.name)) files.push(full);
    }
  })(srcRoot);

  const emitted = new Map();
  for (const file of files) {
    // Strip comments first. `manifestCommands.js` documents its contract with a
    // literal `intent: "OPEN_SOMETHING"` in a block comment, and counting that
    // as an emitted intent would report a handler gap that does not exist.
    const text = stripComments(readFileSync(file, "utf8"));
    // A "/"-path on every platform (CP03-FREEZE-WIN-01): `emittedFrom` is frozen.
    const rel = posixRelative(REPO_ROOT, file);
    for (const intent of emittedIntentsIn(text)) {
      if (!emitted.has(intent)) emitted.set(intent, new Set());
      emitted.get(intent).add(rel);
    }
  }
  return Array.from(emitted.entries())
    .map(([intent, files]) => ({ intent, emittedFrom: Array.from(files).sort() }))
    .sort((a, b) => a.intent.localeCompare(b.intent));
}

// `emitIntent({ type: "X"` and `intent: "X"` on a command row. CP03-FREEZE-04:
// also `emitIntent?.({ type: 'X'` — an optional call or single quotes is the same
// emission, and missing it reported REFRESH_VERSE_MEMBERS as no longer emitted.
export function emittedIntentsIn(text) {
  const out = [];
  for (const m of text.matchAll(/emitIntent\s*(?:\?\.)?\(\s*\{\s*type:\s*["']([A-Z0-9_]+)["']/g)) out.push(m[1]);
  for (const m of text.matchAll(/\bintent:\s*["']([A-Z0-9_]+)["']/g)) out.push(m[1]);
  return out;
}

// ── Composition ─────────────────────────────────────────────────────────────
export function buildIntentSurface() {
  const { arms, intents, hasDefault, defaultHandling } = extractIntentCases();
  const sheets = extractSheetRegistry();
  const openedSheets = new Set(arms.flatMap((a) => a.sheets));
  const caseSet = new Set(intents);
  const emitted = extractEmittedIntents();
  const emittedWithoutCase = emitted.filter((e) => !caseSet.has(e.intent));

  return {
    verseNavPath: VERSE_NAV_PATH,
    actionSheetPath: ACTION_SHEET_PATH,
    caseCount: intents.length,
    armCount: arms.length,
    hasDefault,
    defaultHandling,
    arms,
    sheets: sheets.map((s) => ({ ...s, openedByAnyIntent: openedSheets.has(s.key) })),
    unreachableSheets: sheets.filter((s) => !openedSheets.has(s.key)).map((s) => s.key),
    sheetKeysReferencedWithoutRegistration: Array.from(openedSheets)
      .filter((k) => !sheets.some((s) => s.key === k))
      .sort(),
    emittedIntentCount: emitted.length,
    // The silent-failure set: emitted somewhere, handled nowhere.
    emittedIntentsWithoutCase: emittedWithoutCase,
  };
}
