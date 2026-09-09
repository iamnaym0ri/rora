import fs from "node:fs";
import path from "node:path";

const ROOT = "/home/iamnaym0ri/projects/rora";
const PORTAL = path.join(ROOT, "rora-admin-portal/src");
const R = path.join(ROOT, "docs/reports/admin-portal-recon-2026-09-06");
const app = fs.readFileSync(path.join(PORTAL, "App.jsx"), "utf8");
const shell = fs.readFileSync(path.join(PORTAL, "components/PortalShell.jsx"), "utf8");
const gate = fs.readFileSync(path.join(ROOT, "backend-logic/moderationArch/privilege/privilegePolicyGate.js"), "utf8");

const tierBlock = gate.slice(gate.indexOf("const ACTION_TIERS"), gate.indexOf("// ─── Actions requiring step-up"));
const ACTION_TIER = {};
for (const m of tierBlock.matchAll(/^\s{2}([a-z_0-9]+):\s*"(mod|admin|root)"/gm)) ACTION_TIER[m[1]] = m[2];
const stepBlock = gate.slice(gate.indexOf("const STEP_UP_REQUIRED"), gate.indexOf("* Assert that the actor"));
const STEP_UP = new Set([...stepBlock.matchAll(/"([a-z_0-9]+)"/g)].map((m) => m[1]));

const rank = { mod: 1, admin: 2, root: 3 };
const routes = [];
for (const m of app.matchAll(/<Route\s+path="([^"]+)"\s+element=\{(?:<AccessGate anyOf=\{\[([^\]]*)\]\}>)?<(\w+)(?: view="(\w+)")?/g)) {
  const [, routePath, actionsRaw, component, view] = m;
  const actions = (actionsRaw || "").split(",").map((s) => s.trim().replace(/^"|"$/g, "")).filter(Boolean);
  const tiers = actions.map((a) => ACTION_TIER[a]).filter(Boolean).sort((a, b) => rank[a] - rank[b]);
  routes.push({ route: routePath, component, view: view || null, gateActions: actions, minimumTier: tiers[0] || "any authenticated operator" });
}

const nav = [];
for (const m of shell.matchAll(/\{ label: "([^"]+)", to: "([^"]+)"/g)) nav.push({ label: m[1], to: m[2] });
const navByTo = Object.fromEntries(nav.map((n) => [n.to, n.label]));

function endpointsFor(component) {
  const f = ["screens", "components"].map((d) => path.join(PORTAL, d, component + ".jsx")).find((p) => fs.existsSync(p));
  if (!f) return [];
  const s = fs.readFileSync(f, "utf8");
  const eps = new Set();
  for (const m of s.matchAll(/api\.(get|post|patch|delete)\(\s*(`[^`]*`|"[^"]*")/g)) {
    eps.add(`${m[1].toUpperCase()} ${m[2].replace(/[`"]/g, "").replace(/\$\{[^}]*\}/g, ":param").split("?")[0]}`);
  }
  return [...eps].sort();
}

const meas = JSON.parse(fs.readFileSync(path.join(R, "evidence/measurements-root-1440x900.json"), "utf8")).results;
const SHOT = {
  "/dashboard": "dashboard", "/queue": "queue-pending", "/queue/item/:subjectType/:subjectId": "content-detail",
  "/reports": "reports", "/appeals": "appeals", "/appeals/:appealId": "appeal-detail", "/users": "users",
  "/users/:userId": "user-detail", "/bug-reports": "bug-reports", "/bug-reports/:reportId": "bug-report-detail",
  "/feedback": "feedback", "/feedback/:feedbackId": "feedback-detail", "/performance": "performance",
  "/transparency": "transparency", "/audit": "audit", "/accounts": "accounts", "/policy": "policy",
  "/emergency": "emergency", "/system": "system", "/reservations": "reservations", "/backer-codes": "backer-codes",
  "/readiness": "readiness", "/support-services": "support-services", "/control-plane": "control-plane",
  "/operations": "operations", "/verses": "verses", "/incidents": "incidents", "/automation": "automation",
  "/control-plane/health": "obs-health", "/control-plane/systems": "obs-systems",
  "/control-plane/systems/:systemId": "obs-system-detail", "/control-plane/observer": "obs-observer",
  "/control-plane/observations": "obs-observations", "/control-plane/anomalies": "obs-anomalies",
  "/control-plane/anomalies/:anomalyId": "obs-anomaly-detail", "/control-plane/analyses": "obs-analyses",
  "/control-plane/reports": "obs-reports", "/control-plane/recommendations": "obs-recommendations",
  "/control-plane/intelligence/economics": "intel-economics", "/control-plane/intelligence/reliability": "intel-reliability",
  "/control-plane/intelligence/routing": "intel-routing", "/control-plane/intelligence/health": "intel-health",
  "/control-plane/intelligence/accounting": "intel-accounting", "/settings": "settings",
};

const surfaces = routes.map((r, i) => {
  const key = SHOT[r.route];
  const m = key ? meas[key] : null;
  return {
    id: "S-" + String(i + 1).padStart(2, "0"),
    route: r.route,
    navLabel: navByTo[r.route] || (r.route.includes(":") ? "(detail — reached from a list)" : "(no sidebar entry)"),
    inNavigation: !!navByTo[r.route],
    component: r.component + ".jsx",
    viewProp: r.view,
    gateActions: r.gateActions,
    minimumTier: r.minimumTier,
    endpoints: endpointsFor(r.component),
    evidence: key ? "browser (fixture)" : "source only",
    screenshot: key ? `screenshots/root-1440x900--${key}.png` : null,
    measured: m && m.mainScroller
      ? {
        contentHeightPx: m.mainScroller.scrollHeight,
        viewportScreens: m.mainScroller.screens,
        interactiveControls: m.counts.interactive,
        statusBadges: m.counts.badges,
        monospaceRuns: m.counts.monoRuns,
        rawJsonBlocks: m.counts.jsonBlocks,
      }
      : (m ? { renderFailed: m.error || (m.consoleErrors || [])[0] || "unknown" } : null),
  };
});

const out = {
  generatedAt: new Date().toISOString(),
  sourceRevision: "4fc7df4341654c78a2b336ce7a2770b28d92acd3",
  environment: "vite dev server on 127.0.0.1:4185, Chromium 1440x900, recon fixture mock. No production data.",
  fieldDefinitions: {
    id: "Stable surface id. Findings in rora-admin-recon-handoff.md reference these.",
    route: "React Router path declared in rora-admin-portal/src/App.jsx.",
    navLabel: "Sidebar label from PortalShell NAV_GROUPS, or how the surface is actually reached.",
    inNavigation: "Whether a sidebar link points at this exact route.",
    gateActions: "The anyOf action list on the route's AccessGate. Empty means no client-side gate.",
    minimumTier: "Lowest tier satisfying any gate action, per ACTION_TIERS in privilegePolicyGate.js. Presentation is not authorization; the server re-checks every call.",
    endpoints: "Portal-relative API calls the screen component makes; path params normalised to :param.",
    evidence: "browser (fixture) = rendered in Chromium against the recon mock. source only = read but not rendered.",
    measured: "Recorded at 1440x900 as root. viewportScreens = content height / viewport height.",
  },
  counts: {
    routes: routes.length,
    sidebarEntries: nav.length,
    routesWithNoSidebarEntry: routes.filter((r) => !navByTo[r.route]).length,
    distinctScreenComponents: new Set(routes.map((r) => r.component)).size,
    renderedInBrowser: surfaces.filter((s) => s.evidence === "browser (fixture)").length,
  },
  capabilityMatrix: {
    note: "Every action key in ACTION_TIERS with its minimum tier and whether a fresh step-up is required. getAvailableActions(tier) is a pure function of tier, so the portal's availableActions list carries no per-object scope — the UI can say what an operator may do in general, never what they may do to a specific object.",
    actions: Object.entries(ACTION_TIER).sort().map(([action, tier]) => ({ action, minimumTier: tier, requiresStepUp: STEP_UP.has(action) })),
  },
  surfaces,
};
fs.writeFileSync(path.join(R, "admin-inventory.json"), JSON.stringify(out, null, 2));
console.log("routes:", routes.length, "| sidebar:", nav.length, "| no-nav:", out.counts.routesWithNoSidebarEntry, "| components:", out.counts.distinctScreenComponents, "| rendered:", out.counts.renderedInBrowser);
console.log("actions:", out.capabilityMatrix.actions.length, "| step-up:", out.capabilityMatrix.actions.filter((a) => a.requiresStepUp).length);
console.log("by tier:", JSON.stringify(out.capabilityMatrix.actions.reduce((a, x) => { a[x.minimumTier] = (a[x.minimumTier] || 0) + 1; return a; }, {})));
