// Command Panel V2 — Phase 0a. Destination-behaviour derivation.
// ---------------------------------------------------------------------------
// The command inventory stops at the intent. This module walks one hop further
// into the real destination component and derives, from source:
//
//   • the HTTP calls it makes (method + URL template)
//   • whether it confirms anything, and by what mechanism
//   • whether it surfaces an outcome to the user
//
// Deriving these matters more than it might look. "Confirmation today" and
// "observable result today" are the two properties Phase 0 exists to change, so
// a hand-written note would be exactly the thing that rots. What still cannot be
// derived here is the BACKEND service and the authority it enforces — that hop
// leaves the file — and those stay in annotations.mjs, marked as such.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const FRONTEND = (p) => resolve(REPO_ROOT, "rora-frontend/src", p);

export const DESTINATION_SOURCES = Object.freeze({
  actionSheet: "blocks/features/actionSheetBlock.jsx",
  members:     "blocks/features/commandPanelMembersSection.jsx",
  resources:   "blocks/features/commandPanelResourcesSection.jsx",
  insights:    "blocks/features/commandPanelInsightsSection.jsx",
  operations:  "blocks/features/commandPanelOperationalSections.jsx",
  panel:       "blocks/features/commandPanelBlock.jsx",
  // SHEET ELIMINATION. Two sections that were sheets and one renderer that did
  // not exist. Registering the FILES is what lets the classifier see them at
  // all — L19 recorded the freeze being structurally blind to a whole render
  // tree, and an unregistered source is exactly how that happens again.
  telemetry:   "blocks/features/commandPanelTelemetrySections.jsx",
  controls:    "blocks/features/commandPanelControlSurface.jsx",
  services:    "blocks/features/commandPanelServices.jsx",
});

function read(rel) { return readFileSync(FRONTEND(rel), "utf8"); }

// Names the module imports. A destination that loads through an imported helper
// (`fetchRecipeLiveContext(...)`) rather than a bare `axios.` call would
// otherwise freeze as "makes no requests", which is the most dangerous kind of
// wrong: a silent false negative on the exact property Phase 0 cares about.
function importedNames(source) {
  const names = new Set();
  for (const m of source.matchAll(/^import\s+([^;]+?)\s+from\s+["'][^"']+["'];/gm)) {
    const clause = m[1];
    for (const brace of clause.matchAll(/\{([^}]*)\}/g)) {
      for (const part of brace[1].split(",")) {
        const name = part.split(/\s+as\s+/).pop().trim();
        if (/^[A-Za-z_$][\w$]*$/.test(name)) names.add(name);
      }
    }
    const bare = clause.replace(/\{[^}]*\}/g, "").replace(/\*\s+as\s+/, "").split(",")[0].trim();
    if (/^[A-Za-z_$][\w$]*$/.test(bare)) names.add(bare);
  }
  return names;
}

// Name → module path for relative imports (`./x`, `../x`). CP03-FREEZE-04: a
// destination split into page components and helper modules must still be read
// through, or the freeze records "no requests, no confirmation" for code that
// merely moved — a false absence (the members split did exactly that).
function importPaths(source) {
  const out = new Map();
  for (const m of source.matchAll(/^import\s+([^;]+?)\s+from\s+["'](\.[^"']+)["'];/gm)) {
    const clause = m[1];
    const from = m[2];
    for (const brace of clause.matchAll(/\{([^}]*)\}/g)) {
      for (const part of brace[1].split(",")) {
        const name = part.split(/\s+as\s+/).pop().trim();
        if (/^[A-Za-z_$][\w$]*$/.test(name)) out.set(name, { from, kind: "named", original: part.split(/\s+as\s+/)[0].trim() });
      }
    }
    const bare = clause.replace(/\{[^}]*\}/g, "").replace(/\*\s+as\s+/, "").split(",")[0].trim();
    if (/^[A-Za-z_$][\w$]*$/.test(bare)) out.set(bare, { from, kind: "default" });
  }
  return out;
}

// A relative import resolved against the importing file, inside rora-frontend/src.
function resolveModule(fromFile, spec) {
  const base = resolve(dirname(FRONTEND(fromFile)), spec);
  for (const candidate of [base, `${base}.js`, `${base}.jsx`, `${base}.mjs`]) {
    try { readFileSync(candidate, "utf8"); return candidate.slice(FRONTEND("").length).replace(/^\//, ""); } catch { /* next */ }
  }
  return null;
}

// Extract one component's body by brace-walking from its declaration. Regexing
// between two component names would silently include a neighbour when a file is
// reordered; brace-walking cannot.
function componentBody(source, name) {
  const patterns = [
    `function ${name}(`,
    `const ${name} = (`,
    `const ${name} = function`,
    `const ${name} = memo(`,
  ];
  let start = -1;
  for (const p of patterns) {
    const i = source.indexOf(p);
    if (i !== -1 && (start === -1 || i < start)) start = i;
  }
  if (start === -1) return null;

  // Walk the PARAMETER list to its closing paren first. A destructured props
  // signature — `function EditChatroomSheet({ payload, onDone })` — opens a
  // brace before the body does, and taking that one as the body start yields an
  // empty component and a silently wrong "no HTTP, no confirmation" reading.
  const paren = source.indexOf("(", start);
  if (paren === -1) return null;
  let pdepth = 0;
  let i = paren;
  for (; i < source.length; i += 1) {
    if (source[i] === "(") pdepth += 1;
    else if (source[i] === ")") {
      pdepth -= 1;
      if (pdepth === 0) break;
    }
  }
  const open = source.indexOf("{", i);
  if (open === -1) return null;

  let depth = 0;
  for (let j = open; j < source.length; j += 1) {
    if (source[j] === "{") depth += 1;
    else if (source[j] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, j + 1);
    }
  }
  return null;
}

// Local template constants (`const base = `/verses/${id}``), so a call written
// as axios.get(`${base}/members`) or axios.put(base, …) freezes as the real route
// rather than ":x/members" (CP03-FREEZE-04).
function templateConstants(body) {
  const out = new Map();
  for (const m of body.matchAll(/\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*`([^`]*)`/g)) out.set(m[1], m[2]);
  for (const m of body.matchAll(/\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*("[^"]*"|'[^']*')\s*;/g)) out.set(m[1], m[2].slice(1, -1));
  return out;
}

// `${cond ? 'notes' : 'moderate'}` names two routes, not one ":x".
function expandTemplate(raw, constants) {
  let text = raw;
  for (let pass = 0; pass < 3; pass += 1) {
    text = text.replace(/\$\{\s*([A-Za-z_$][\w$]*)\s*\}/g, (all, name) => (constants.has(name) ? constants.get(name) : all));
  }
  const choice = /\$\{[^}?]*\?\s*(["'])([^"']*)\1\s*:\s*(["'])([^"']*)\3\s*\}/.exec(text);
  if (choice) {
    return [
      ...expandTemplate(text.slice(0, choice.index) + choice[2] + text.slice(choice.index + choice[0].length), constants),
      ...expandTemplate(text.slice(0, choice.index) + choice[4] + text.slice(choice.index + choice[0].length), constants),
    ];
  }
  return [text.replace(/\$\{[^}]*\}/g, ":x")];
}

// axios.post(`/verses/${id}/rooms`, …) → { method: "post", url: "/verses/:x/rooms" }
function httpCalls(body, constants = templateConstants(body)) {
  const out = [];
  const re = /\b(?:axios|api|client|transport)\s*\.\s*(get|post|patch|put|delete)\s*\(\s*(`[^`]*`|"[^"]*"|'[^']*'|[A-Za-z_$][\w$]*\s*[,)])/g;
  let m;
  while ((m = re.exec(body)) !== null) {
    let raw = m[2];
    if (/^[A-Za-z_$]/.test(raw)) {
      const name = raw.replace(/\s*[,)]$/, "");
      if (!constants.has(name)) continue;
      raw = constants.get(name);
    } else {
      raw = raw.slice(1, -1);
    }
    for (const url of expandTemplate(raw, constants)) out.push({ method: m[1].toUpperCase(), url });
  }
  // Client-module calls (`verseResourcesClient.attachChannelResource(...)`) are
  // an indirection the freeze should still see, even without the URL.
  const clientRe = /\b([a-zA-Z]+Client)\s*\.\s*([a-zA-Z0-9_]+)\s*\(/g;
  const viaClient = new Set();
  while ((m = clientRe.exec(body)) !== null) viaClient.add(`${m[1]}.${m[2]}`);
  return { direct: dedupe(out), viaClient: Array.from(viaClient).sort() };
}

function dedupe(calls) {
  const seen = new Set();
  return calls.filter((c) => {
    const k = `${c.method} ${c.url}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).sort((a, b) => (a.method + a.url).localeCompare(b.method + b.url));
}

function confirmationIn(body, source = body) {
  // Phase 0 — destructive confirmation moved onto ONE boundary
  // (`commands/commandConfirmation.js`). This scanner previously looked only for
  // a literal `window.confirm`, so after the move it would have frozen
  // `mechanism: "none"` for components whose confirmation had just become
  // BROADER — a scanner reporting a regression where a repair happened.
  //
  // The action keys are recorded instead of the prompt strings: the copy lives
  // in one catalogue now and is free to be reworded, while a destructive
  // control losing its confirmation is a change in this list.
  const boundaryActions = Array.from(
    body.matchAll(/confirmDestructive\(\s*DESTRUCTIVE_ACTION\.([A-Z_]+)/g),
  ).map((m) => m[1]).sort();
  // Follow a confirmation catalogue only when this component indexes that
  // catalogue. This measures member moderation's raise-only boundary without
  // attributing every action-sheet constant to every neighbouring component.
  for (const match of body.matchAll(/\b([A-Z][A-Z0-9_]+)\s*\[[^\]]+\]/g)) {
    const mapName = match[1];
    const declaration = new RegExp(`const\\s+${mapName}\\s*=\\s*Object\\.freeze\\(\\{([\\s\\S]*?)\\}\\);`).exec(source);
    if (!declaration) continue;
    for (const action of declaration[1].matchAll(/DESTRUCTIVE_ACTION\.([A-Z_]+)/g)) {
      boundaryActions.push(action[1]);
    }
  }
  boundaryActions.sort();
  const legacyPrompts = Array.from(body.matchAll(/window\.confirm\(\s*("[^"]*"|'[^']*'|`[^`]*`)/g))
    .map((m) => m[1].slice(1, -1));

  // An in-page review step: a control opens a confirm state (`setConfirm(true)`,
  // `setRemoving(true)`) whose own button then submits (CP03-FREEZE-04, the
  // members split: "Review change → Confirm change", "Remove role → Remove role /
  // Keep role"). Recorded by the state that gates the submit, not by its copy.
  const reviewSteps = Array.from(new Set(Array.from(
    body.matchAll(/\bset(Confirm(?:ing)?|Removing|Review(?:ing)?)\s*\(\s*true\s*\)/g),
  ).map((m) => `set${m[1]}`))).sort();
  if (reviewSteps.length && !boundaryActions.length && !legacyPrompts.length) {
    return { mechanism: "reviewStep", actions: reviewSteps, prompts: [] };
  }
  if (boundaryActions.length && legacyPrompts.length) {
    return { mechanism: "mixed", actions: Array.from(new Set(boundaryActions)), prompts: legacyPrompts };
  }
  if (boundaryActions.length) {
    return { mechanism: "confirmDestructive", actions: Array.from(new Set(boundaryActions)), prompts: [] };
  }
  if (legacyPrompts.length) return { mechanism: "window.confirm", actions: [], prompts: legacyPrompts };
  if (/requiresConfirmation/.test(body)) return { mechanism: "reads-requiresConfirmation", actions: [], prompts: [] };
  return { mechanism: "none", actions: [], prompts: [] };
}

function outcomeIn(body) {
  return {
    toastSuccess: /toast\.success\(/.test(body),
    toastError:   /toast\.error\(/.test(body),
    // CP03-FREEZE-04: a catch block that writes a visible notice, and the shared
    // in-place task state (`<CommandTaskState state=…>`), are inline errors too.
    inlineError:  /setError\(|setFeedback\(|errorMessage|\berror\s*&&|Telemetry(?:Read|Availability)State/.test(body)
      || /\bcatch\s*(?:\([^)]*\))?\s*\{[^}]{0,600}?\bset(?:Notice|Message)\(/.test(body)
      || /<CommandTaskState\b/.test(body),
    busyState:    /setBusy\(|setModerating\(|setNoteSaving\(|\bstatus === "loading"|\bbusy\b|TelemetryReadState/.test(body),
  };
}

// Components that are destinations in their own right (registered sheets and the
// embedded sections below). A destination never absorbs another destination's
// behaviour: the Command Panel sheet renders every section, and each section is
// frozen on its own line.
const EMBEDDED_COMPONENTS = Object.freeze({
  overview:  "CommandPanelOverviewSection",
  members:   "CommandPanelMembersSection",
  resources: "CommandPanelResourcesSection",
  insights:  "CommandPanelInsightsSection",
  logs:      "CommandPanelVerseLogsSection",
  recipe:    "CommandPanelRecipeControlsSection",
  setup:     "CommandPanelSetupSection",
  // SHEET ELIMINATION — the two section flips and the declarative renderer.
  analytics:      "CommandPanelAnalyticsSection",
  diagnostics:    "CommandPanelDiagnosticsSection",
  controlSurface: "CommandPanelControlSurface",
  serviceLifecycle: "CommandPanelServicesForSection",
});
let destinationComponentNames = null;
function isDestinationComponent(name) {
  destinationComponentNames ||= new Set([...Object.values(EMBEDDED_COMPONENTS), ...Object.values(sheetComponents())]);
  return destinationComponentNames.has(name);
}

// The component's own body plus what it renders: child components defined in
// the same file (`<MemberHistory …>`) or imported from a relative module
// (`<CommandRolesPage …>`), unless the child is itself a destination; and the
// imported helper functions it calls (`readMemberHistoryPage`), read for their
// requests only. Depth-bounded, each body read once (CP03-FREEZE-04).
function reachableBodies(file, src, body, seen = new Set(), depth = 0, kind = "component") {
  const out = [{ file, body, kind }];
  if (depth >= 3) return out;
  const imports = importPaths(src);
  const names = new Set([
    ...Array.from(body.matchAll(/<([A-Z][A-Za-z0-9_]*)\b/g)).map((m) => m[1]),
    ...Array.from(imports.keys()).filter((name) => /^[a-z]/.test(name) && new RegExp(`\\b${name}\\s*\\(`).test(body)),
  ]);
  for (const name of names) {
    if (isDestinationComponent(name)) continue;
    let childFile = file;
    let childSrc = src;
    let childName = name;
    const imp = imports.get(name);
    if (imp) {
      const resolved = resolveModule(file, imp.from);
      if (!resolved) continue;
      childFile = resolved;
      childSrc = read(resolved);
      childName = imp.kind === "named" ? imp.original : name;
    }
    const key = `${childFile}#${childName}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let childBody = componentBody(childSrc, childName);
    if (!childBody && imp?.kind === "default") {
      const m = /export\s+default\s+function\s+([A-Za-z_$][\w$]*)\s*\(/.exec(childSrc);
      if (m) childBody = componentBody(childSrc, m[1]);
    }
    if (!childBody) continue;
    if (Object.values(DESTINATION_SOURCES).includes(childFile) && childFile !== file) continue;
    out.push(...reachableBodies(childFile, childSrc, childBody, seen, depth + 1, /^[A-Z]/.test(name) ? "component" : "helper"));
  }
  return out;
}

export function analyseComponent(sourceKey, componentName) {
  const src = read(DESTINATION_SOURCES[sourceKey]);
  const body = componentBody(src, componentName);
  if (!body) return { found: false, component: componentName, source: DESTINATION_SOURCES[sourceKey] };
  const imported = importedNames(src);
  const usedImports = Array.from(imported)
    .filter((name) => new RegExp(`\\b${name}\\s*\\(`).test(body))
    .sort();
  const reachable = reachableBodies(DESTINATION_SOURCES[sourceKey], src, body, new Set([`${DESTINATION_SOURCES[sourceKey]}#${componentName}`]));
  const http = httpCalls(body);
  for (const extra of reachable.slice(1)) http.direct = dedupe([...http.direct, ...httpCalls(extra.body).direct]);
  // Confirmation and visible outcome come from rendered components; helpers count for requests only.
  const treeBody = reachable.filter((part) => part.kind === "component").map((part) => part.body).join("\n");
  // Phase 4 deliberately funnels every telemetry read through this hook. Walk
  // that one known shared boundary so the freeze records the real route rather
  // than a false "makes no requests" result.
  if (usedImports.includes("useOperationalTelemetry")) {
    const sharedSource = read("commands/operationalTelemetry.js");
    const shared = httpCalls(componentBody(sharedSource, "readOperationalTelemetry") || "");
    http.direct = dedupe([...http.direct, ...shared.direct]);
  }
  // Phase 5d funnels the attached-services read through one hook in the same
  // way. Without this branch the Insights section would freeze as reading only
  // telemetry while actually reading a second route — a silent false negative
  // on the exact property this module measures.
  if (usedImports.includes("useVerseServices")) {
    const sharedSource = read("commands/serviceBindings.js");
    const shared = httpCalls(componentBody(sharedSource, "readVerseServices") || "");
    http.direct = dedupe([...http.direct, ...shared.direct]);
  }
  return {
    found: true,
    component: componentName,
    source: DESTINATION_SOURCES[sourceKey],
    http: { ...http, viaImportedHelper: usedImports },
    confirmation: confirmationIn(treeBody, src),
    outcome: outcomeIn(treeBody),
    bodyChars: body.replace(/\s+/g, " ").length,
  };
}

// Sheet key → component, read from the registry rather than restated.
export function sheetComponents() {
  const src = read(DESTINATION_SOURCES.actionSheet);
  const start = src.indexOf("const SHEET_REGISTRY = {");
  const block = src.slice(start, src.indexOf("\n};", start));
  const out = {};
  for (const m of block.matchAll(/^\s*([A-Za-z0-9_]+):\s*\{\s*title:\s*"([^"]*)",\s*Component:\s*([A-Za-z0-9_]+)/gm)) {
    out[m[1]] = m[3];
  }
  return out;
}

export function buildDestinationBehaviour() {
  const sheets = sheetComponents();
  const out = { sheets: {}, embedded: {} };
  for (const [key, component] of Object.entries(sheets)) {
    // CommandPanelBlock lives in its own file, not the sheet file.
    const sourceKey = component === "CommandPanelBlock" ? "panel" : "actionSheet";
    out.sheets[key] = analyseComponent(sourceKey, component);
  }
  for (const [key, component] of Object.entries(EMBEDDED_COMPONENTS)) {
    const sourceKey = key === "overview"
      ? "insights"
      : (key === "logs"
        ? "insights"
        : (["recipe", "setup"].includes(key) ? "operations"
          : (["analytics", "diagnostics"].includes(key) ? "telemetry"
            : (key === "controlSurface" ? "controls"
              : (key === "serviceLifecycle" ? "services" : key)))));
    out.embedded[key] = analyseComponent(sourceKey, component);
  }
  return out;
}

// Pure scanner helpers, exported for tests/commandPanelFreezeScanner.contract.mjs.
export const __scanner = Object.freeze({ httpCalls, templateConstants, expandTemplate, confirmationIn, outcomeIn });
