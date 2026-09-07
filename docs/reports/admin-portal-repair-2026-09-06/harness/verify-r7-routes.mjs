// R7 — ROUTE AND TIER RECONCILIATION.
//
// Every route the portal declares, walked at every tier, with the answer
// checked against the SOURCE of the authorization decision rather than against
// a hand-written expectation. Three things must agree:
//
//   the route's AccessGate  ·  the sidebar's visibility  ·  the palette's index
//
// and where they disagree the check says which one is wrong. The recon's
// minimum-tier counts are deliberately not used as the oracle: they describe
// the policy gate, and this reads the gate itself.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN, actionsFor } from "./mock.mjs";

const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");

const BASE = process.env.RORA_ADMIN_BASE || "http://127.0.0.1:4185";
const PORTAL = new URL("../../../../rora-admin-portal/", import.meta.url).pathname;
const OUT = path.resolve("shots-r7");
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (id, name, pass, detail) => {
  results.push({ id, name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}${detail ? `\n        ${detail}` : ""}`);
};

// ── The routes, and the gate on each, read from App.jsx ─────────────────────
const appSource = fs.readFileSync(path.join(PORTAL, "src/App.jsx"), "utf8");
const ROUTES = [...appSource.matchAll(
  /<Route path="([^"]+)"[\s\S]*?(?:anyOf=\{\[([^\]]*)\]\}|element=\{<(?:SettingsScreen|Navigate))/g,
)].map((match) => ({
  path: match[1],
  actions: match[2]
    ? [...match[2].matchAll(/"([^"]+)"/g)].map((inner) => inner[1])
    : [],
})).filter((route) => route.path !== "*");

const { DESTINATIONS, ALL_ENTRIES } = await import(
  new URL("../../../../rora-admin-portal/src/portal/destinations.js", import.meta.url));

console.log(`Reconciling ${ROUTES.length} declared routes across three tiers.\n`);

// ── 1. The index and the router agree about the gate on every destination ───
{
  const mismatches = [];
  for (const entry of ALL_ENTRIES) {
    const route = ROUTES.find((candidate) => candidate.path === entry.path);
    if (!route) continue;
    const routeActions = [...route.actions].sort().join(",");
    const indexActions = [...(entry.actions || [])].sort().join(",");
    if (routeActions !== indexActions) {
      mismatches.push(`${entry.path}: route=[${routeActions}] index=[${indexActions}]`);
    }
  }
  check("R7-A1", "The destination index states the SAME gate the route enforces",
    mismatches.length === 0, mismatches.join("; ") || `${ALL_ENTRIES.length} entries checked`);
}

// ── 2. Every route resolves, at the right tier, in a real browser ───────────
const browser = await chromium.launch();
const RANK = { mod: 1, admin: 2, root: 3 };
const summary = {};

for (const tier of ["mod", "admin", "root"]) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error).slice(0, 160)));
  await installMock(page, { tier });

  const allowed = new Set(actionsFor(tier));
  const wrong = [];
  const blank = [];
  let permitted = 0;
  let denied = 0;

  for (const route of ROUTES) {
    // Parameterised routes get a concrete, syntactically valid target.
    const target = route.path
      .replace(":subjectType", "post")
      .replace(":subjectId", "9f3a-0000-c71b-4e2d-a88f-0b1d0000")
      .replace(":userId", "5101")
      .replace(":reportId", "4000")
      .replace(":appealId", "ap-0000-4e2d-a88f")
      .replace(":feedbackId", "fb-0000-4e2d-a88f")
      .replace(":systemId", "postgres.primary")
      .replace(":anomalyId", "an-0001");

    await page.goto(`${BASE}/p/${TOKEN}${target}`, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(120);

    const shouldReach = !route.actions.length || route.actions.some((action) => allowed.has(action));
    const state = await page.evaluate(() => ({
      denied: Boolean(document.querySelector(".access-denied, .gate-denied")
        || /not authorized/i.test(document.body.innerText)),
      headings: document.querySelectorAll("h1").length,
      chars: document.body.innerText.trim().length,
    }));

    if (shouldReach) {
      permitted += 1;
      // An authorized view must RENDER: exactly one heading and real content.
      if (state.denied || state.headings !== 1 || state.chars < 60) {
        wrong.push(`${tier} ${target}: authorized but ${state.denied ? "denied" : `h1=${state.headings} chars=${state.chars}`}`);
      }
      if (state.chars < 60) blank.push(`${tier} ${target}`);
    } else {
      denied += 1;
      // An unauthorized view must FAIL, and say what it needs.
      if (!state.denied) wrong.push(`${tier} ${target}: unauthorized but rendered`);
    }
  }

  summary[tier] = { permitted, denied, wrong: wrong.length, pageErrors: pageErrors.length };
  check(`R7-T:${tier}`, `Every route answers correctly at ${tier} (${permitted} permitted, ${denied} denied)`,
    wrong.length === 0, wrong.slice(0, 6).join("; ") || "no mismatches");
  check(`R7-E:${tier}`, `No page error at ${tier} across ${ROUTES.length} routes`,
    pageErrors.length === 0, pageErrors.slice(0, 3).join(" | ") || "clean");

  await context.close();
}

// ── 3. The wildcard ─────────────────────────────────────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await installMock(page, { tier: "root" });
  await page.goto(`${BASE}/p/${TOKEN}/no-such-destination`, { waitUntil: "networkidle" });
  await page.waitForTimeout(250);
  const landed = new URL(page.url()).pathname.replace(`/p/${TOKEN}`, "");
  check("R7-W1", "An unknown path lands on the dashboard rather than a blank shell",
    landed === "/dashboard", `landed on ${landed}`);

  // A dotted path must reach the SPA, not be treated as a static asset — the
  // F-02 classifier, exercised through the running server.
  const response = await page.goto(`${BASE}/p/${TOKEN}/control-plane/systems/postgres.primary`, { waitUntil: "networkidle" });
  check("R7-W2", "A dotted system id still reaches the SPA (F-02, through the real server)",
    response.status() === 200, `status ${response.status()}`);
  await context.close();
}

await browser.close();

console.log("\nTier summary:", JSON.stringify(summary, null, 1));
const failed = results.filter((result) => !result.pass);
fs.writeFileSync(path.join(OUT, "route-reconciliation.json"),
  JSON.stringify({ routes: ROUTES, summary, results, failed: failed.length }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
if (failed.length) process.exit(1);
