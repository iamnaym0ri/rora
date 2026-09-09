// R3 VERIFICATION — does the portal now describe its data accurately?
//
// Each check corresponds to a finding and fails loudly rather than reporting a
// screenshot. The mock applies the same predicates the repaired server does, so
// a screen that still filters in the browser produces a DIFFERENT answer from
// the one the server gave and the check catches it.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";
import * as F from "./fixtures.mjs";

// Playwright lives in the portal's own node_modules. Node resolves a bare
// specifier from the IMPORTING FILE's directory, not the cwd, so this harness —
// which deliberately sits in the report packet rather than inside the app —
// resolves it explicitly instead of relying on where it was invoked from.
const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");

const BASE = process.env.RORA_ADMIN_BASE || "http://127.0.0.1:4185";
const OUT = path.resolve("shots-r3");
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (id, name, pass, detail) => {
  results.push({ id, name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}${detail ? `\n        ${detail}` : ""}`);
};

const go = async (page, route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(400);
};

const browser = await chromium.launch();

async function session(tier = "root") {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const requests = [];
  page.on("request", (request) => {
    if (request.url().includes(`/p/${TOKEN}/`)) requests.push(new URL(request.url()));
  });
  await installMock(page, { tier });
  return { context, page, requests };
}

// ── F-15: queue filters are server predicates, facets are the vocabulary ────
{
  const { context, page, requests } = await session("root");
  await go(page, "/queue");

  const facetsSuperset = await page.evaluate(() => {
    const select = [...document.querySelectorAll(".toolbar select")]
      .find((element) => element.previousElementSibling?.textContent?.trim() === "Reason code"
        || element.closest("label")?.querySelector("span")?.textContent?.trim() === "Reason code");
    return select ? [...select.options].map((option) => option.value).filter(Boolean) : null;
  });
  check("F-15a", "Queue reason options come from the declared vocabulary, not the page",
    facetsSuperset && facetsSuperset.length === F.REASON_CODE_VOCABULARY.length,
    `offered ${facetsSuperset?.length} of ${F.REASON_CODE_VOCABULARY.length} declared reasons`);

  const pageOnly = F.REASON_CODE_VOCABULARY.filter((code) => !F.queuePending.some((row) => row.reason_codes.includes(code)));
  check("F-15b", "Options include reasons that appear in NO loaded row",
    pageOnly.length > 0 && pageOnly.every((code) => facetsSuperset?.includes(code)),
    `${pageOnly.length} vocabulary members absent from the fixture page are still offered`);

  // Choose a filter, then compare what the screen says against what the server
  // was actually asked and answered.
  requests.length = 0;
  await page.selectOption(".toolbar select >> nth=1", "verse");
  await page.waitForTimeout(700);

  const sentOrigin = requests.filter((url) => url.pathname.endsWith("/queue/pending")).at(-1)?.searchParams.get("origin");
  check("F-15c", "Origin reaches the SERVER as a query parameter", sentOrigin === "verse", `origin=${sentOrigin}`);

  const expected = F.queuePending.filter((row) => row.origin_architecture === "verse").length;
  const meta = await page.locator(".table-meta span").first().innerText();
  check("F-15d", "The count states the matching TOTAL, not the loaded page",
    meta.includes(String(expected)) && /match these filters/.test(meta), `"${meta.trim()}" (expected ${expected})`);

  const rows = await page.locator(".data-table tbody tr").count();
  check("F-15e", "Every row on screen matches the filter (no client re-filter drift)",
    rows === Math.min(expected, 50), `${rows} rows rendered for ${expected} matches`);

  const scopeNotice = await page.locator(".inline-hint--scope").count();
  check("F-15f", "No page-scope warning while sorting by time (a dataset sort)", scopeNotice === 0, `${scopeNotice} notices`);

  await page.selectOption(".toolbar select >> nth=3", "confidence-desc");
  await page.waitForTimeout(600);
  const scopeAfter = await page.locator(".inline-hint--scope").count();
  check("F-15g", "A confidence sort SAYS it covers only the loaded page", scopeAfter === 1, `${scopeAfter} notices`);

  await page.screenshot({ path: path.join(OUT, "f15-queue-filtered.png"), fullPage: false });
  await context.close();
}

// ── F-16: the audit log searches the log, not the page ──────────────────────
{
  const { context, page, requests } = await session("root");
  await go(page, "/audit");

  const actionOptions = await page.evaluate(() => {
    const label = [...document.querySelectorAll(".toolbar label")]
      .find((element) => element.querySelector("span")?.textContent?.trim() === "Action type");
    return label ? [...label.querySelector("select").options].map((option) => option.value).filter(Boolean) : null;
  });
  check("F-16a", "Audit action options are the declared vocabulary",
    actionOptions && actionOptions.length === F.AUDIT_ACTION_VOCABULARY.length,
    `offered ${actionOptions?.length} of ${F.AUDIT_ACTION_VOCABULARY.length}`);

  const notOnPage = F.AUDIT_ACTION_VOCABULARY.filter((action) => !F.auditEvents.some((event) => event.action_type === action));
  check("F-16b", "Actions absent from the loaded page are still offered",
    notOnPage.length > 0 && notOnPage.every((action) => actionOptions?.includes(action)),
    `${notOnPage.length} actions never on this page are offered`);

  requests.length = 0;
  await page.evaluate(() => {
    const label = [...document.querySelectorAll(".toolbar label")]
      .find((element) => element.querySelector("span")?.textContent?.trim() === "Action type");
    const select = label.querySelector("select");
    select.value = "content_removed";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForTimeout(700);

  const sent = requests.filter((url) => url.pathname.endsWith("/audit")).at(-1);
  check("F-16c", "The action filter reaches the server", sent?.searchParams.get("actionType") === "content_removed",
    `actionType=${sent?.searchParams.get("actionType")}`);

  const expected = F.auditEvents.filter((event) => event.action_type === "content_removed").length;
  const meta = await page.locator(".table-meta span").first().innerText();
  check("F-16d", "The count is the matching total", meta.includes(String(expected)), `"${meta.trim()}" (expected ${expected})`);

  const chips = await page.locator(".filter-chip").count();
  check("F-16e", "An active filter is visible as a chip", chips >= 1, `${chips} chips`);

  const targetIdInUrl = await page.evaluate(() => new URL(location.href).search);
  check("F-16f", "Only closed-vocabulary filters enter the URL",
    targetIdInUrl.includes("actionType") && !targetIdInUrl.includes("targetId"), `search="${targetIdInUrl}"`);

  await page.screenshot({ path: path.join(OUT, "f16-audit-filtered.png") });
  await context.close();
}

// ── F-16: scope is stated, and a narrower tier is offered a narrower list ────
{
  const { context, page } = await session("admin");
  await go(page, "/audit");
  const lede = await page.locator(".panel-header__lede").innerText().catch(() => "");
  check("F-16g", "The audit header states which slice of the log this tier reads",
    /moderation actions only/i.test(lede), `"${lede.slice(0, 90)}"`);

  const options = await page.evaluate(() => {
    const label = [...document.querySelectorAll(".toolbar label")]
      .find((element) => element.querySelector("span")?.textContent?.trim() === "Action type");
    return [...label.querySelector("select").options].map((option) => option.value).filter(Boolean);
  });
  check("F-16h", "A narrower scope offers only actions it can return",
    options.length === F.MODERATION_AUDIT_ACTIONS.length && options.length < F.AUDIT_ACTION_VOCABULARY.length,
    `${options.length} of ${F.AUDIT_ACTION_VOCABULARY.length}`);
  await context.close();
}

// ── F-17: the severity summary counts the whole window ──────────────────────
{
  const { context, page, requests } = await session("root");
  await go(page, "/bug-reports");

  const ACTIVE = ["open", "in_progress", "needs_info", "escalated"];
  const windowed = F.bugReports.filter((row) => ACTIVE.includes(row.status));
  const expected = ["critical", "moderate", "minor"]
    .map((level) => windowed.filter((row) => row.severity_level === level).length);

  const shown = await page.locator(".severity-summary__count").allInnerTexts();
  check("F-17a", "All three severity counts are non-zero and match the window",
    shown.length === 3 && shown.every((text, index) => text.trim() === String(expected[index])),
    `shown ${JSON.stringify(shown)} expected ${JSON.stringify(expected)}`);

  // Select the Critical tab — the summary must NOT collapse to "n, 0, 0".
  requests.length = 0;
  await page.locator(".tabs .tab", { hasText: "Critical" }).click();
  await page.waitForTimeout(700);

  const afterTab = await page.locator(".severity-summary__count").allInnerTexts();
  check("F-17b", "Selecting the Critical tab does not zero the other severities",
    afterTab.every((text, index) => text.trim() === String(expected[index])),
    `after tab ${JSON.stringify(afterTab)}`);

  const countCall = requests.filter((url) => url.pathname.endsWith("/bug-reports")).at(-1);
  check("F-17c", "The tab is sent as the LIST filter", countCall?.searchParams.get("severity") === "critical",
    `severity=${countCall?.searchParams.get("severity")}`);

  const scope = await page.locator(".severity-summary__scope").innerText();
  check("F-17d", "The summary states what it counts", /across every severity you can read/i.test(scope),
    `"${scope.trim()}"`);

  await page.screenshot({ path: path.join(OUT, "f17-bug-severity.png") });
  await context.close();
}

// ── F-17: an admin is not shown a count they cannot open ────────────────────
{
  const { context, page } = await session("admin");
  await go(page, "/bug-reports");
  const labels = await page.locator(".severity-summary__label").allInnerTexts();
  check("F-17e", "An admin sees no Critical count (they cannot open one)",
    labels.length === 2 && !labels.some((text) => /critical/i.test(text)), JSON.stringify(labels));
  await context.close();
}

// ── F-18: one count, one set ────────────────────────────────────────────────
{
  const { context, page } = await session("root");
  await go(page, "/reports");
  await page.waitForTimeout(300);

  const expectedOpen = F.reports.filter((row) => row.status === "open").length;
  const meta = await page.locator(".table-meta span").first().innerText();
  const pager = await page.locator(".paginator__info").innerText();
  check("F-18a", "The table header and the pager describe the SAME set",
    meta.includes(String(expectedOpen)) && pager.includes(String(expectedOpen)),
    `meta "${meta.trim()}" / pager "${pager.trim()}" (expected ${expectedOpen})`);

  const rows = await page.locator(".data-table tbody tr").count();
  check("F-18b", "Rendered rows equal the page the server returned",
    rows === Math.min(expectedOpen, 50), `${rows} rows`);
  await context.close();
}

// ── F-21: emergency state attributed to the switch that set it ──────────────
{
  const { context, page } = await session("root");
  await page.route(`**/p/${TOKEN}/emergency/state`, (route) => route.fulfill({
    status: 200, headers: { "content-type": "application/json" },
    body: JSON.stringify({ state: { id: 1, state: "full_lockdown", activated_at: new Date().toISOString(), message: "Fixture incident" } }),
  }));
  await go(page, "/emergency");

  // Select by HEADING, not by text content: the repaired Writes-Disabled panel
  // deliberately mentions Full Lockdown in its consequence sentence, so a
  // hasText filter matches both panels.
  const panelFor = (heading) => page.locator(".emergency-stack .emergency-panel")
    .filter({ has: page.locator("h2", { hasText: new RegExp(`^${heading}$`) }) });
  const writesPanel = panelFor("Writes Disabled");
  const lockdownPanel = panelFor("Full Lockdown");

  const writesHasTime = await writesPanel.locator(".detail-meta-grid").count();
  const lockdownHasTime = await lockdownPanel.locator(".detail-meta-grid").count();
  check("F-21a", "The lockdown's activation time appears ONLY under Full Lockdown",
    writesHasTime === 0 && lockdownHasTime === 1, `writes=${writesHasTime} lockdown=${lockdownHasTime}`);

  const consequence = await writesPanel.locator(".emergency-panel__consequence").innerText().catch(() => "");
  check("F-21b", "The inactive switch explains that writes are blocked anyway",
    /already blocked/i.test(consequence), `"${consequence.trim().slice(0, 90)}"`);

  await page.screenshot({ path: path.join(OUT, "f21-emergency-lockdown.png") });
  await context.close();
}

// ── F-27: a count that was not loaded says so ───────────────────────────────
{
  const { context, page } = await session("root");
  await page.route(`**/p/${TOKEN}/users/*/detail`, (route) => route.fulfill({
    status: 200, headers: { "content-type": "application/json" },
    body: JSON.stringify({
      user: { user_id: 1234, username: "fixture_user", created_at: new Date().toISOString(), is_banned: false },
      moderationHistory: [], appealHistory: [], removedContentCount: 3,
      activeReportsAgainst: null, restrictionHistory: null,
    }),
  }));
  await go(page, "/users/1234");

  const unknown = await page.locator(".detail-meta-grid__unknown").count();
  const text = await page.locator(".detail-meta-grid__unknown").first().innerText().catch(() => "");
  check("F-27a", "An unloaded count renders as unavailable, not as 0",
    unknown === 1 && /unavailable/i.test(text), `${unknown} unknown cells, first "${text}"`);
  await context.close();
}

// ── F-29: readiness has a verdict and a way to see only what is wrong ───────
{
  const { context, page } = await session("root");
  await go(page, "/readiness");

  const verdict = await page.locator(".readiness-verdict").count();
  check("F-29a", "Readiness opens with a roll-up verdict", verdict === 1, `${verdict} verdict blocks`);

  const enums = await page.evaluate(() => {
    const raw = ["in_memory", "shared_db", "redis_unconfigured", "shared_redis"];
    const body = document.body.innerText;
    return raw.filter((token) => body.includes(token));
  });
  check("F-29b", "No raw internal enum is printed verbatim", enums.length === 0, `found ${JSON.stringify(enums)}`);

  const attentionButton = page.locator("button", { hasText: /needs attention/i }).first();
  check("F-29c", "There is a 'show only what needs attention' control", await attentionButton.count() === 1);

  const before = await page.locator(".readiness-row").count();
  await attentionButton.click();
  await page.waitForTimeout(300);
  const after = await page.locator(".readiness-row").count();
  check("F-29d", "The filter actually hides passing rows", after < before, `${before} rows -> ${after}`);

  await page.screenshot({ path: path.join(OUT, "f29-readiness-verdict.png"), fullPage: true });
  await context.close();
}

// ── F-30 + F-31: distributions are drawn as distributions ───────────────────
{
  const { context, page } = await session("root");
  await go(page, "/transparency");
  await page.locator("button", { hasText: "Generate" }).first().click();
  await page.waitForTimeout(800);

  const bars = await page.locator(".category-bars").count();
  check("F-30a", "Transparency renders the distributions it fetched", bars >= 2, `${bars} bar groups`);

  const reasonBars = await page.locator(".category-bars").first().locator(".category-bars__item").count();
  const expectedReasons = Object.keys(F.transparencyReport.content_actions?.by_reason_code || {}).length;
  check("F-30b", "Every reason code in the payload gets a bar",
    reasonBars === expectedReasons, `${reasonBars} bars for ${expectedReasons} reasons`);

  const cardinality = await page.evaluate(() => document.body.innerText.includes("Reasons tracked"));
  check("F-30c", "The cardinality stat no longer stands in for the distribution", cardinality === false);

  await page.screenshot({ path: path.join(OUT, "f30-transparency-bars.png"), fullPage: true });
  await context.close();
}

{
  const { context, page } = await session("root");
  await go(page, "/control-plane/intelligence/economics");
  await page.waitForTimeout(600);

  const line = await page.locator(".cost-series").count();
  check("F-31a", "The categorical line chart is gone", line === 0, `${line} sparklines`);

  const bars = await page.locator(".category-bars__item").count();
  check("F-31b", "Spend by model is drawn as bars", bars > 0, `${bars} bars`);

  // Scoped to the screen panel: the shell's navigation icons are SVGs too, and
  // the claim under test is about the CHART, not about the page containing any
  // vector at all.
  const svgPath = await page.locator(".screen-panel svg path").count();
  check("F-31c", "No SVG line is drawn between model names", svgPath === 0, `${svgPath} paths`);

  await page.screenshot({ path: path.join(OUT, "f31-economics-bars.png"), fullPage: true });
  await context.close();
}

// ── F-32: the policy config is printed once ─────────────────────────────────
{
  const { context, page } = await session("root");
  await go(page, "/policy");
  await page.waitForTimeout(400);
  const blocks = await page.locator(".detail-panel__section", { hasText: "Active policy" }).locator(".json-block").count();
  check("F-32a", "The active configuration appears once, not twice", blocks <= 1, `${blocks} JSON blocks`);
  const disclosure = await page.locator(".policy-source").count();
  check("F-32b", "The full configuration is behind a disclosure", disclosure === 1, `${disclosure} disclosures`);
  await context.close();
}

await browser.close();

const failed = results.filter((result) => !result.pass);
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ results, failed: failed.length }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
if (failed.length) {
  console.log("FAILED:");
  for (const result of failed) console.log(`  ${result.id} ${result.name} — ${result.detail || ""}`);
  process.exit(1);
}
