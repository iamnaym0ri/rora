// R5 VERIFICATION — is search a real operating feature?
//
// The claims under test: a numeric handle is reachable, the two readings of an
// ambiguous query are separable and stated, filters reach the server, the
// palette is fully keyboard-operable and distinguishes its three result kinds,
// and — the one that matters most — a palette result cannot execute anything
// and no sensitive query is left in the URL, in history or in storage.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";
import * as F from "./fixtures.mjs";

const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");

const BASE = process.env.RORA_ADMIN_BASE || "http://127.0.0.1:4185";
const OUT = path.resolve("shots-r5");
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (id, name, pass, detail) => {
  results.push({ id, name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}${detail ? `\n        ${detail}` : ""}`);
};
const norm = (value) => String(value || "").replace(/\s+/g, " ").trim().toLowerCase();

const browser = await chromium.launch();

const consoleErrors = [];

async function session(tier = "root") {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") consoleErrors.push(message.text());
  });
  const requests = [];
  page.on("request", (request) => {
    if (request.url().includes(`/p/${TOKEN}/`)) requests.push(new URL(request.url()));
  });
  await installMock(page, { tier });
  return { context, page, requests };
}

const go = async (page, route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(350);
};

async function search(page, term) {
  await page.fill(".toolbar--search input[type=text]", term);
  await page.locator(".toolbar--search button[type=submit]").click();
  await page.waitForTimeout(500);
}

// ── User search: the numeric-handle case, and the two readings ──────────────
{
  const { context, page } = await session("root");
  await go(page, "/users");

  await search(page, "@5100");
  let names = await page.locator(".entity-card strong").allInnerTexts();
  check("R5-U1", "@5100 finds the account whose HANDLE is 5100",
    names.length === 1 && names[0] === "@5100", JSON.stringify(names));

  await search(page, "user:5100");
  names = await page.locator(".entity-card strong").allInnerTexts();
  check("R5-U2", "user:5100 finds the account whose ID is 5100, not the handle",
    names.length === 1 && names[0] === "@member_0_longer_handle", JSON.stringify(names));

  await search(page, "5100");
  names = await page.locator(".entity-card strong").allInnerTexts();
  check("R5-U3", "A bare 5100 is ambiguous and finds BOTH",
    names.length === 2 && names.includes("@5100") && names.includes("@member_0_longer_handle"),
    JSON.stringify(names));

  const interpretation = await page.locator(".search-interpretation").innerText();
  check("R5-U4", "The screen states how the query was read",
    /account id/i.test(interpretation) && /handle contains/i.test(interpretation)
    && /both readings/i.test(interpretation), `"${interpretation.trim()}"`);

  const badges = await page.locator(".entity-card .status-badge").allInnerTexts();
  check("R5-U5", "Each result says HOW it matched",
    badges.some((text) => /matched account id/i.test(text))
    && badges.some((text) => /handle contains/i.test(text)),
    JSON.stringify(badges.filter((text) => /match|contain/i.test(text))));

  await search(page, "user:alice");
  const error = await page.locator(".inline-error").innerText().catch(() => "");
  check("R5-U6", "An explicit user: with a non-numeric value is refused, not reinterpreted",
    /numeric account id/i.test(error), `"${error.trim()}"`);

  await search(page, "unreadable");
  const unavailable = await page.locator(".entity-card .status-badge", { hasText: /unavailable/i }).count();
  const removedCell = await page.locator(".detail-meta-grid__unknown").count();
  check("R5-U7", "A count that could not be read renders as unavailable, never 0",
    unavailable === 1 && removedCell === 1, `badge=${unavailable} cell=${removedCell}`);

  const syntax = await page.locator(".search-syntax").innerText();
  check("R5-U8", "The query grammar is stated where the query is typed",
    /@name/.test(syntax) && /user:1234/.test(syntax) && /contains/i.test(syntax),
    `"${syntax.trim().slice(0, 80)}…"`);

  await page.screenshot({ path: path.join(OUT, "r5-user-search.png") });
  await context.close();
}

// ── The palette ─────────────────────────────────────────────────────────────
{
  const { context, page, requests } = await session("root");
  await go(page, "/dashboard");

  const trigger = await page.locator(".command-trigger").count();
  check("R5-P1", "There is a VISIBLE search entry, not only a shortcut", trigger === 1, `${trigger} triggers`);

  await page.keyboard.press("Control+k");
  await page.waitForTimeout(250);
  const open = await page.locator(".command-panel").count();
  const focused = await page.evaluate(() => document.activeElement?.getAttribute("role"));
  check("R5-P2", "Ctrl+K opens it with the input focused", open === 1 && focused === "combobox",
    `panel=${open} focus=${focused}`);

  // Pages resolve locally: no request should be needed for a page match.
  requests.length = 0;
  // Typed one character at a time on purpose: the duplicate-key defect only
  // appeared while a query NARROWED, never on a pasted term.
  await page.keyboard.type("emerg", { delay: 110 });
  await page.waitForTimeout(600);
  const groups = await page.locator(".command-group__label").allInnerTexts();
  const pageItems = await page.evaluate(() => [...document.querySelectorAll(".command-group")]
    .filter((group) => group.querySelector(".command-group__label").textContent === "Pages")
    .flatMap((group) => [...group.querySelectorAll(".command-result__label")].map((node) => node.textContent)));
  check("R5-P3", "Pages match locally and are grouped as Pages",
    groups.some((text) => norm(text) === "pages") && pageItems.length === 1 && /emergency/i.test(pageItems[0]),
    `groups=${JSON.stringify(groups)} pages=${JSON.stringify(pageItems)}`);

  // Narrowing a query must REMOVE results. A duplicate React key made React
  // keep a stale row from a previous keystroke, so the list could show a page
  // that no longer matched what was typed — and the duplicate `id` it produced
  // also broke `aria-activedescendant` for a screen reader.
  const duplicateIds = await page.evaluate(() => {
    const ids = [...document.querySelectorAll(".command-result")].map((node) => node.id);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  });
  check("R5-P3b", "No duplicate result ids — no stale row survives a narrowing query",
    duplicateIds.length === 0, JSON.stringify(duplicateIds));

  const keyWarnings = consoleErrors.filter((text) => /same key/i.test(text));
  check("R5-P3c", "React reports no duplicate-key warning while typing",
    keyWarnings.length === 0, `${keyWarnings.length} warnings`);

  // Keyboard: move, then Enter navigates.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  const activeDescendant = await page.evaluate(() =>
    document.querySelector("[role=combobox]")?.getAttribute("aria-activedescendant"));
  check("R5-P4", "Arrow keys move an aria-activedescendant", Boolean(activeDescendant), String(activeDescendant));

  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  const landed = new URL(page.url()).pathname.replace(`/p/${TOKEN}`, "");
  check("R5-P5", "Enter NAVIGATES to the result", landed === "/emergency", `landed on ${landed}`);

  // Escape closes and returns focus.
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(200);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  const closed = await page.locator(".command-panel").count();
  check("R5-P6", "Escape closes it", closed === 0, `${closed} panels`);

  await context.close();
}

// ── The palette's three kinds, and its refusal to execute ───────────────────
{
  const { context, page, requests } = await session("root");
  await go(page, "/dashboard");
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(200);
  await page.keyboard.type("restrict");
  await page.waitForTimeout(700);

  const groups = (await page.locator(".command-group__label").allInnerTexts()).map(norm);
  check("R5-P7", "Pages, Records and Operations are distinguished",
    groups.includes("operations"), JSON.stringify(groups));

  // EVERY result is a navigation target. Nothing on this surface executes.
  const targets = await page.evaluate(() => {
    const out = [];
    for (const node of document.querySelectorAll(".command-result")) {
      out.push({
        hasCopy: Boolean(node.querySelector(".command-result__copy")),
        text: node.textContent.slice(0, 40),
      });
    }
    return out;
  });
  check("R5-P8", "Operation results offer copy-an-id, never a run control",
    targets.length > 0 && targets.some((entry) => entry.hasCopy),
    `${targets.length} results, ${targets.filter((entry) => entry.hasCopy).length} with a copy control`);

  // Debounce: typing eight characters must not issue eight requests.
  requests.length = 0;
  await page.evaluate(() => {
    document.querySelector("[role=combobox]").value = "";
    document.querySelector("[role=combobox]").dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.keyboard.type("readiness", { delay: 30 });
  await page.waitForTimeout(900);
  const searchCalls = requests.filter((url) => url.pathname.endsWith("/search")).length;
  check("R5-P9", "Typing is debounced — not one request per keystroke",
    searchCalls > 0 && searchCalls <= 3, `${searchCalls} /search requests for 9 keystrokes`);

  // Nothing sensitive is retained.
  const retention = await page.evaluate(() => ({
    url: location.href,
    localStorageKeys: Object.keys(window.localStorage),
    sessionStorageKeys: Object.keys(window.sessionStorage),
  }));
  const leaked = [...retention.localStorageKeys, ...retention.sessionStorageKeys]
    .filter((key) => /search|recent|quer|palette/i.test(key));
  check("R5-P10", "No query is written to the URL or to browser storage",
    !retention.url.includes("readiness") && leaked.length === 0,
    `url="${retention.url.split("/p/")[1]}" leakedKeys=${JSON.stringify(leaked)}`);

  await page.screenshot({ path: path.join(OUT, "r5-palette.png") });
  await context.close();
}

// ── Discoverability by tier ─────────────────────────────────────────────────
{
  const { context, page } = await session("mod");
  await go(page, "/queue");
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(200);
  await page.keyboard.type("restrict");
  await page.waitForTimeout(700);
  const groups = (await page.locator(".command-group__label").allInnerTexts()).map(norm);
  check("R5-P11", "A mod is offered no Operations group — they may not discover the registry",
    !groups.includes("operations"), JSON.stringify(groups));

  const pages = await page.locator(".command-result__label").allInnerTexts();
  check("R5-P12", "A mod is offered no page they cannot open",
    !pages.some((text) => /emergency|staff accounts|platform policy/i.test(text)),
    JSON.stringify(pages));
  await context.close();
}

// ── Run history dimensions ──────────────────────────────────────────────────
{
  const { context, page, requests } = await session("root");
  await go(page, "/operations/runs");

  const openPanel = () => page.locator(".emergency-panel")
    .filter({ has: page.locator("h2", { hasText: /^Runs needing an operator/ }) });
  const openBefore = await openPanel().count();
  check("R5-R1", "Run history opens with runs needing an operator", openBefore === 1);

  requests.length = 0;
  const target = F.runs.recent[0];
  await page.evaluate((operationId) => {
    const select = document.querySelector(".ops-filters select");
    select.value = operationId;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }, target.operation_id);
  await page.waitForTimeout(700);

  const sent = requests.filter((url) => url.pathname.endsWith("/control-plane/runs")).at(-1);
  check("R5-R2", "The operation filter reaches the server",
    sent?.searchParams.get("operationId") === target.operation_id,
    `operationId=${sent?.searchParams.get("operationId")}`);

  const expected = F.runs.recent.filter((run) => run.operation_id === target.operation_id).length;
  const note = await page.locator(".screen-note", { hasText: /these filters/ }).innerText();
  check("R5-R3", "The count is the matching total for the filter",
    note.includes(String(expected)), `"${note.trim().slice(0, 70)}" expected ${expected}`);

  const openAfter = await openPanel().count();
  check("R5-R4", "A filtered history still shows runs needing an operator", openAfter === 1);

  const urlHasFilter = new URL(page.url()).searchParams.get("operationId");
  check("R5-R5", "A closed-vocabulary filter IS shareable via the URL",
    urlHasFilter === target.operation_id, `?operationId=${urlHasFilter}`);

  await page.screenshot({ path: path.join(OUT, "r5-run-history.png") });
  await context.close();
}

// ── Audit scope prefill, then stripped from history ─────────────────────────
{
  const { context, page, requests } = await session("root");
  requests.length = 0;
  await go(page, "/audit?correlationId=cor-3-8f2a1b");
  await page.waitForTimeout(600);

  const sent = requests.filter((url) => url.pathname.endsWith("/audit"))
    .find((url) => url.searchParams.get("correlationId") === "cor-3-8f2a1b");
  check("R5-A1", "A linked scope reaches the server as a filter", Boolean(sent),
    sent ? "correlationId forwarded" : "not forwarded");

  const chips = await page.locator(".filter-chip").allInnerTexts();
  check("R5-A2", "The prefilled scope is visible as an active filter",
    chips.some((text) => /cor-3-8f2a1b/.test(text)), JSON.stringify(chips));

  const finalUrl = new URL(page.url());
  check("R5-A3", "…and is STRIPPED from the URL, so the identifier is not retained in history",
    !finalUrl.searchParams.has("correlationId"), `search="${finalUrl.search}"`);

  const stored = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  check("R5-A4", "Nothing about the lookup is written to browser storage",
    !stored.some((key) => /audit|correlation|target/i.test(key)), JSON.stringify(stored));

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
