// SUPPORT INTAKE READ STATE — does a submission actually READ as new until it
// is opened, and does the portal stop claiming it is new afterwards?
//
// The count and the row marker come from two different places (a server-side
// count over the whole inbox, and a per-row timestamp on the page), so they can
// disagree. These checks compare them against each other and against the
// fixture, rather than trusting either one alone.
import { createRequire } from "node:module";
import { installMock, TOKEN } from "./mock.mjs";
import * as F from "./fixtures.mjs";

const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");

const BASE = process.env.RORA_ADMIN_BASE || "http://127.0.0.1:4185";
const results = [];
const check = (id, name, pass, detail) => {
  results.push({ id, pass: Boolean(pass) });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}${detail ? `\n        ${detail}` : ""}`);
};

const go = async (page, route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(500);
};

const browser = await chromium.launch();

for (const [tier, route, key, fixtures] of [
  ["root", "/bug-reports", "bug reports", F.bugReports],
  ["admin", "/bug-reports", "bug reports", F.bugReports],
  ["root", "/feedback", "feedback", F.feedbackItems],
]) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await installMock(page, { tier });
  await go(page, route);

  const seen = await page.evaluate(() => ({
    badges: document.querySelectorAll(".intake-new").length,
    unreadRows: document.querySelectorAll(".data-table__interactive-row.is-unread").length,
    rows: document.querySelectorAll(".data-table__interactive-row").length,
    toggle: document.querySelector(".intake-unread-toggle")?.textContent?.trim() || "",
    toggleDisabled: document.querySelector(".intake-unread-toggle")?.disabled ?? null,
  }));

  // 1. A NEW badge appears on exactly the rows with no first_viewed_at.
  check(`RS-${tier}-${key}-1`, `Every unopened ${key} row on the page is marked new, and no opened one is`,
    seen.badges === seen.unreadRows && seen.badges > 0 && seen.badges < seen.rows,
    `${seen.badges} badges / ${seen.unreadRows} unread rows / ${seen.rows} rows`);

  // 2. The headline count is the whole inbox, not the page — it must be at
  //    least the page's badge count, and must not be silently zero.
  const declared = Number((seen.toggle.match(/(\d+) new/) || [])[1] ?? NaN);
  check(`RS-${tier}-${key}-2`, `The "N new" count is stated and covers more than the visible page`,
    Number.isFinite(declared) && declared >= seen.badges,
    `toggle says "${seen.toggle}", page shows ${seen.badges}`);

  // 3. The count is scoped to what this tier may open. An admin cannot open a
  //    critical report, so counting one would strand the badge forever.
  const readable = tier === "root" ? fixtures : fixtures.filter((r) => r.severity_level !== "critical");
  const expected = readable.filter((r) => !r.first_viewed_at).length;
  check(`RS-${tier}-${key}-3`, `The count matches what this tier may actually open`,
    declared === expected, `declared ${declared}, tier-readable unopened ${expected}`);

  // 4. Filtering to unopened shows only unopened rows.
  const toggle = page.locator(".intake-unread-toggle");
  if (!seen.toggleDisabled) {
    await toggle.click();
    await page.waitForTimeout(300);
    const filtered = await page.evaluate(() => ({
      rows: document.querySelectorAll(".data-table__interactive-row").length,
      unread: document.querySelectorAll(".data-table__interactive-row.is-unread").length,
    }));
    check(`RS-${tier}-${key}-4`, `Filtering to unopened leaves only unopened rows`,
      filtered.rows > 0 && filtered.rows === filtered.unread,
      `${filtered.unread} unread of ${filtered.rows} shown`);
  }

  await context.close();
}

await browser.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
if (failed.length) process.exit(1);
