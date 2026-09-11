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

// axios.post(`/verses/${id}/rooms`, …) → { method: "post", url: "/verses/:x/rooms" }
function httpCalls(body) {
  const out = [];
  const re = /\b(?:axios|api|client|transport)\s*\.\s*(get|post|patch|put|delete)\s*\(\s*(`[^`]*`|"[^"]*"|'[^']*')/g;
  let m;
  while ((m = re.exec(body)) !== null) {
    const raw = m[2].slice(1, -1);
    out.push({ method: m[1].toUpperCase(), url: raw.replace(/\$\{[^}]*\}/g, ":x") });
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
    inlineError:  /setError\(|setFeedback\(|errorMessage|\berror\s*&&|Telemetry(?:Read|Availability)State/.test(body),
    busyState:    /setBusy\(|setModerating\(|setNoteSaving\(|\bstatus === "loading"|\bbusy\b|TelemetryReadState/.test(body),
  };
}

export function analyseComponent(sourceKey, componentName) {
  const src = read(DESTINATION_SOURCES[sourceKey]);
  const body = componentBody(src, componentName);
  if (!body) return { found: false, component: componentName, source: DESTINATION_SOURCES[sourceKey] };
  const imported = importedNames(src);
  const usedImports = Array.from(imported)
    .filter((name) => new RegExp(`\\b${name}\\s*\\(`).test(body))
    .sort();
  const http = httpCalls(body);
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
    confirmation: confirmationIn(body, src),
    outcome: outcomeIn(body),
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
  for (const [key, component] of Object.entries({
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
  })) {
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
