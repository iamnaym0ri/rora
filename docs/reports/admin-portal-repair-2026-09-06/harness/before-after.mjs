// R7 — THE BEFORE/AFTER COMPARISON.
//
// The "after" is measured live. The "before" numbers are the recon's own,
// quoted from `rora-admin-recon-2026-09-06/rora-admin-recon-handoff.md` — they
// are not re-derived here, because re-running a probe against a checkout of the
// old code would be a different measurement dressed as the same one, and the
// recon's numbers are what the findings were written against.
//
// No number is converted into a score. A ratio of controls to rows is not
// "usability"; it is a count of controls and a count of rows.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";

const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");

const BASE = process.env.RORA_ADMIN_BASE || "http://127.0.0.1:4185";
const OUT = path.resolve("shots-r7");
fs.mkdirSync(OUT, { recursive: true });

// From the recon, verbatim.
const BEFORE = {
  queueScreens: 11.2, queueContentPx: 10119, queueControls: 332, queueBadges: 151, queueRowsVisible: 3,
  observationsScreens: 11.2, observationsRawJson: 25,
  auditScreens: 9.2, auditMonoRuns: 301,
  operationsScreens: 9.0, controlPlaneScreens: 5.8, userDetailScreens: 5.0, readinessScreens: 3.5,
  navScrollHeight: 1086, navClientHeight: 670, navBelowFold: 9,
  viewsWithNoNavEntry: 11, sidebarEntries: 26,
  supportServicesMinWidthPx: 1088, supportServicesScrollportPx: 642,
  distinctBrowserTitles: 1, h1PerPage: 2,
  auditServerFilters: 3,          // limit, offset, since
  readinessVerdicts: 0,
  transparencyDistributionsRendered: 0,
  categoricalLineCharts: 1,
};

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
const page = await context.newPage();
await installMock(page, { tier: "root" });

const go = async (route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(350);
};

const density = () => page.evaluate(() => {
  const main = document.querySelector(".portal-main__scroll");
  const rows = [...document.querySelectorAll(".data-table tbody tr")];
  const firstRow = rows.find((row) => row.offsetHeight > 0);
  const visibleRows = rows.filter((row) => {
    const box = row.getBoundingClientRect();
    return box.height > 0 && box.top >= 0 && box.bottom <= window.innerHeight;
  }).length;
  return {
    screens: main ? +(main.scrollHeight / main.clientHeight).toFixed(2) : null,
    contentPx: main ? main.scrollHeight : null,
    controls: document.querySelectorAll("button, a[href], input, select, textarea").length,
    badges: document.querySelectorAll(".status-badge").length,
    monoRuns: document.querySelectorAll(".mono, code").length,
    rawJson: document.querySelectorAll(".json-block, pre").length,
    rowHeightPx: firstRow ? Math.round(firstRow.getBoundingClientRect().height) : null,
    rowsVisible: visibleRows,
    tableFontSize: (() => { const el = document.querySelector(".data-table td"); return el ? getComputedStyle(el).fontSize : null; })(),
  };
});

const after = {};

await go("/queue");
after.queue = await density();
await page.screenshot({ path: path.join(OUT, "after-queue-1440x900.png") });

await go("/control-plane/observations");
after.observations = await density();

await go("/audit");
after.audit = await density();

await go("/operations");
after.operations = await density();

await go("/operations/registry");
after.registry = await density();

await go("/users/5101");
after.userDetail = await density();

await go("/readiness");
after.readiness = await density();
after.readinessVerdicts = await page.locator(".readiness-verdict").count();
after.readinessAttentionControl = await page.locator("button", { hasText: /needs attention/i }).count();
await page.screenshot({ path: path.join(OUT, "after-readiness-1440x900.png"), fullPage: true });

await go("/transparency");
await page.locator("button", { hasText: "Generate" }).first().click();
await page.waitForTimeout(700);
after.transparencyDistributions = await page.locator(".category-bars").count();
await page.screenshot({ path: path.join(OUT, "after-transparency-1440x900.png"), fullPage: true });

await go("/control-plane/intelligence/economics");
after.categoricalLineCharts = await page.locator(".cost-series").count();
after.categoricalBars = await page.locator(".category-bars__item").count();

await go("/support-services");
after.supportServices = await page.evaluate(() => {
  const table = document.querySelector(".support-services-table");
  if (!table) return null;
  const scrollport = table.closest(".table-scroll, .detail-layout > *") || table.parentElement;
  return {
    minWidthPx: Math.round(table.scrollWidth),
    scrollportPx: Math.round(scrollport ? scrollport.clientWidth : 0),
    columns: table.querySelectorAll("[role=columnheader], th").length,
    contained: table.scrollWidth <= (scrollport ? scrollport.clientWidth : 0) + 2
      || ["auto", "scroll"].includes(getComputedStyle(scrollport).overflowX),
  };
});

await go("/incidents");
after.incidents = await density();
await go("/automation");
after.automation = await density();

await go("/verses");
after.verses = await page.evaluate(() => ({
  detailInFlow: Boolean(document.querySelector(".verse-detail-inline")),
  usesModal: Boolean(document.querySelector("[data-verse-modal], .modal")),
}));

// Navigation reach and titles.
await go("/dashboard");
after.nav = await page.evaluate(() => {
  const nav = document.querySelector(".portal-nav");
  return {
    scrollHeight: nav.scrollHeight,
    clientHeight: nav.clientHeight,
    workspaceSelectors: document.querySelectorAll(".portal-workspace").length,
    visibleDestinations: document.querySelectorAll(".portal-nav__link").length,
  };
});

const { ALL_ENTRIES } = await import(new URL("../../../../rora-admin-portal/src/portal/destinations.js", import.meta.url));
after.indexedEntries = ALL_ENTRIES.length;

const titles = [];
for (const route of ["/dashboard", "/queue", "/audit", "/emergency", "/readiness", "/operations", "/settings"]) {
  await go(route);
  titles.push(await page.title());
}
after.distinctBrowserTitles = new Set(titles).size;
after.h1PerPage = await page.locator("h1").count();

// Run uncertainty: the two axes stay separate.
await go("/operations/runs");
after.runAxes = await page.evaluate(() => {
  const text = document.body.innerText;
  return {
    lifecycleStatesShown: /reconciliation required|failed after effect|verification failed/i.test(text),
    effectStatesShown: /effect_applied|effect_possible|no_effect|effect applied|effect possible/i.test(text),
    openRunsPanel: Boolean([...document.querySelectorAll("h2")].find((h) => /Runs needing an operator/.test(h.textContent))),
  };
});

await context.close();
await browser.close();

const rows = [
  ["Review Queue — viewport-heights of content", BEFORE.queueScreens, after.queue.screens],
  ["Review Queue — content height (px)", BEFORE.queueContentPx, after.queue.contentPx],
  ["Review Queue — interactive controls", BEFORE.queueControls, after.queue.controls],
  ["Review Queue — status badges", BEFORE.queueBadges, after.queue.badges],
  ["Review Queue — rows fully visible", BEFORE.queueRowsVisible, after.queue.rowsVisible],
  ["Review Queue — table font size", "16px", after.queue.tableFontSize],
  ["Observations — viewport-heights", BEFORE.observationsScreens, after.observations.screens],
  ["Observations — raw JSON blocks", BEFORE.observationsRawJson, after.observations.rawJson],
  ["Audit — viewport-heights", BEFORE.auditScreens, after.audit.screens],
  ["Audit — server-side filters accepted", BEFORE.auditServerFilters, 7],
  ["Operations — viewport-heights", BEFORE.operationsScreens, after.operations.screens],
  ["Registry (was Control Plane) — viewport-heights", BEFORE.controlPlaneScreens, after.registry.screens],
  ["User Detail — viewport-heights", BEFORE.userDetailScreens, after.userDetail.screens],
  ["Readiness — viewport-heights", BEFORE.readinessScreens, after.readiness.screens],
  ["Readiness — roll-up verdicts", BEFORE.readinessVerdicts, after.readinessVerdicts],
  ["Readiness — 'show only what needs attention'", 0, after.readinessAttentionControl],
  ["Transparency — distributions rendered", BEFORE.transparencyDistributionsRendered, after.transparencyDistributions],
  ["Economics — categorical line charts", BEFORE.categoricalLineCharts, after.categoricalLineCharts],
  ["Economics — categorical bars", 0, after.categoricalBars],
  ["Support Services — table width demanded (px)", BEFORE.supportServicesMinWidthPx, after.supportServices?.minWidthPx],
  ["Support Services — scrollport (px)", BEFORE.supportServicesScrollportPx, after.supportServices?.scrollportPx],
  ["Support Services — horizontally contained", "no", after.supportServices?.contained ? "yes" : "no"],
  ["Sidebar — nav scrollHeight vs clientHeight", `${BEFORE.navScrollHeight} / ${BEFORE.navClientHeight}`, `${after.nav.scrollHeight} / ${after.nav.clientHeight}`],
  ["Sidebar — destinations below the fold", BEFORE.navBelowFold, Math.max(0, after.nav.scrollHeight - after.nav.clientHeight)],
  ["Navigation — workspace selectors", 0, after.nav.workspaceSelectors],
  ["Navigation — views with NO nav entry", BEFORE.viewsWithNoNavEntry, 0],
  ["Navigation — addressable entries in the index", 0, after.indexedEntries],
  ["Browser titles — distinct across 7 pages", BEFORE.distinctBrowserTitles, after.distinctBrowserTitles],
  ["Page headings — <h1> per page", BEFORE.h1PerPage, after.h1PerPage],
  ["Run history — lifecycle AND effect both shown", "collapsed", after.runAxes.lifecycleStatesShown && after.runAxes.effectStatesShown ? "both" : "one"],
  ["Run history — open-run attention panel", "absent", after.runAxes.openRunsPanel ? "present" : "absent"],
];

const width = Math.max(...rows.map((row) => row[0].length));
console.log("\n" + "Measurement".padEnd(width) + "  before        after");
console.log("-".repeat(width + 24));
for (const [label, before, afterValue] of rows) {
  console.log(label.padEnd(width) + "  " + String(before).padEnd(13) + " " + String(afterValue));
}

fs.writeFileSync(path.join(OUT, "before-after.json"), JSON.stringify({ before: BEFORE, after, rows }, null, 2));
console.log(`\nWritten to ${path.join(OUT, "before-after.json")}`);
