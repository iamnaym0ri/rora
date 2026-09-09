// AUDIENCE — verification.
//
// The risk in a growth chart is not that it breaks. It is that it renders a
// confident number nobody measured, and an operator makes a decision on it.
// Most of what follows checks that a gap stays a gap.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";
import * as F from "./fixtures.mjs";

const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");

const BASE = process.env.RORA_ADMIN_BASE || "http://127.0.0.1:4185";
const OUT = path.resolve("shots-audience");
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (id, name, pass, detail) => {
  results.push({ id, name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}${detail ? `\n        ${detail}` : ""}`);
};
const norm = (value) => String(value || "").replace(/\s+/g, " ").trim();

const browser = await chromium.launch();

async function session(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error).slice(0, 140)));
  await installMock(page, { tier: "root", ...options });
  return { context, page, errors };
}

const go = async (page, route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(450);
};

// ── Authority ───────────────────────────────────────────────────────────────
{
  for (const [tier, shouldSee] of [["mod", false], ["admin", true], ["root", true]]) {
    const { context, page } = await session({ tier });
    await go(page, "/audience");
    const denied = await page.evaluate(() => /not authorized/i.test(document.body.innerText));
    const heading = await page.locator("h1").first().innerText();
    check(`AUD-A:${tier}`, `A ${tier} ${shouldSee ? "may" : "may NOT"} open Audience`,
      shouldSee ? !denied && /audience/i.test(heading) : denied,
      `denied=${denied} heading="${heading}"`);

    // …and the destination is not even advertised to a tier that cannot open it.
    //
    // The click and the read are SEPARATE awaits: doing both inside one
    // `evaluate` reads the DOM before React has re-rendered the workspace, and
    // the first version of this check reported a missing link that was there.
    await go(page, "/dashboard");
    const platformTab = page.locator(".portal-workspace", { hasText: "Platform" });
    let offered = false;
    if (await platformTab.count()) {
      await platformTab.click();
      await page.waitForTimeout(300);
      offered = (await page.locator(".portal-nav__link").allInnerTexts())
        .some((text) => /audience/i.test(text));
    }
    check(`AUD-N:${tier}`, `Audience is ${shouldSee ? "" : "not "}in a ${tier}'s navigation`,
      offered === shouldSee, `offered=${offered}`);
    await context.close();
  }
}

// ── The figures ─────────────────────────────────────────────────────────────
{
  const { context, page, errors } = await session();
  await go(page, "/audience");

  const figures = await page.evaluate(() => [...document.querySelectorAll(".audience-figure")].map((node) => ({
    label: node.querySelector(".audience-figure__label")?.textContent || "",
    value: node.querySelector(".audience-figure__value")?.textContent || "",
    unknown: node.classList.contains("audience-figure--unknown"),
  })));
  check("AUD-F1", "All five headline figures are present",
    figures.length === 5, figures.map((f) => f.label).join(" | "));

  const total = figures.find((f) => /total accounts/i.test(f.label));
  const returning = figures.find((f) => /returning/i.test(f.label));
  const inactive = figures.find((f) => /inactive/i.test(f.label));
  const age = figures.find((f) => /average age/i.test(f.label));

  check("AUD-F2", "Total, returning and inactive all carry real numbers",
    /[\d,]+/.test(total.value) && /[\d,]+/.test(returning.value) && /[\d,]+/.test(inactive.value),
    `total="${total.value}" returning="${returning.value}" inactive="${inactive.value}"`);

  check("AUD-F3", "The average age carries its coverage, not a bare number",
    /yrs/.test(age.value) && /%/.test(norm(await page.locator(".audience-figure", { hasText: /Average age/ }).first().innerText())),
    `"${norm(await page.locator(".audience-figure", { hasText: /Average age/ }).first().innerText()).slice(0, 90)}"`);

  const partialCoverage = await page.locator(".audience-figure .status-badge", { hasText: /partial coverage/i }).count();
  check("AUD-F4", "38% coverage is flagged as partial rather than presented as the whole base",
    partialCoverage === 1, `${partialCoverage} badges`);

  check("AUD-E1", "No page error", errors.length === 0, errors.join(" | ") || "clean");
  await page.screenshot({ path: path.join(OUT, "audience-1440x900.png"), fullPage: true });
  await context.close();
}

// ── Gaps are gaps, not zeros ────────────────────────────────────────────────
{
  const { context, page } = await session();
  await go(page, "/audience");

  // The fixture omits three days entirely. The chart must break the line and
  // say how many days it is missing — not draw a trough at zero.
  const legendGap = await page.locator(".timeseries__key--gap").first().innerText().catch(() => "");
  check("AUD-G1", "The signup chart states how many days were not recorded",
    /3 days not recorded/i.test(norm(legendGap)), `"${norm(legendGap)}"`);

  // The activity charts shade far more days than the signup chart, because
  // most of them WERE recorded and simply had no measurable activity. The
  // legend must count what is actually shaded — it said "3 days not recorded"
  // beside seventeen shaded ones.
  const activityLegend = norm(await page.locator(".audience-chart")
    .filter({ hasText: "Active and returning" }).first()
    .locator(".timeseries__key--gap").innerText().catch(() => ""));
  const shadedOnActivity = await page.locator(".audience-chart")
    .filter({ hasText: "Active and returning" }).first()
    .locator(".timeseries__gap").count();
  const claimed = Number((activityLegend.match(/(\d+) day/) || [])[1]);
  // 13 = 3 days with no row at all + 10 days that were recorded but whose
  // activity was never measurable. Because both kinds are present, the honest
  // phrase is "without a value" rather than either specific reason.
  check("AUD-G1b", "…and each chart's legend counts the days IT is missing, not the days with no row",
    claimed === 13 && /without a value/i.test(activityLegend),
    `"${activityLegend}" across ${shadedOnActivity} shaded region(s)`);

  const gapRects = await page.locator(".timeseries__gap").count();
  check("AUD-G2", "Unrecorded stretches are shaded on the plot", gapRects > 0, `${gapRects} shaded regions`);

  // Ten of the days have no measured activity. Those must break the RETURNING
  // line while leaving the signup line intact.
  const segments = await page.evaluate(() => {
    const count = (selector) => {
      const path = document.querySelector(selector);
      return path ? (path.getAttribute("d").match(/M/g) || []).length : 0;
    };
    return { newUsers: count(".timeseries__line--accent"), returning: count(".timeseries__line--success") };
  });
  check("AUD-G3", "A gap BREAKS the line rather than being drawn through",
    segments.newUsers >= 2, `${segments.newUsers} signup segments (a continuous line would be 1)`);

  // A REAL hover. React delegates `mouseenter` through `mouseover`, so a
  // synthetic `mouseenter` dispatched from `evaluate` never reaches the
  // handler — the first version of this check dispatched one and concluded the
  // readout was broken when it was the event that was.
  // The ACTIVITY chart, not the signup one: signups were recorded for every
  // day, and the state under test is a day whose signups are known and whose
  // activity was never measured.
  const activityChart = page.locator(".audience-chart").filter({ hasText: "Active and returning" }).first();
  await activityChart.locator(".timeseries__svg rect[fill=transparent]").first().hover({ force: true });
  await page.waitForTimeout(200);
  const readout = await activityChart.locator(".timeseries__readout").textContent();
  check("AUD-G4", "A day with signups but no measured activity says 'not measured', not 0",
    /not measured/i.test(readout), `"${norm(readout).slice(0, 110)}"`);

  // Signups and activity must not share a y-axis: at ~100/day against
  // ~7,000/day the signup line was flat against the bottom of the plot and
  // unreadable — the number an operator most wants was the one they could not
  // see.
  const signupChart = page.locator(".audience-chart").filter({ hasText: "New signups" }).first();
  const axisMax = await signupChart.locator(".timeseries__axis").first().textContent();
  check("AUD-G4b", "Signups have their own axis, scaled to signups",
    Number(String(axisMax).replace(/,/g, "")) <= 1000,
    `signup chart tops out at ${axisMax} (a shared axis reached 10,000)`);

  const scopeNote = await page.locator(".inline-hint--scope").count();
  check("AUD-G5", "Days with activity exist, so no blanket 'no activity' warning is shown",
    scopeNote === 0, `${scopeNote} notices`);

  await context.close();
}

// ── Today is kept apart from the record ─────────────────────────────────────
{
  const { context, page } = await session();
  await go(page, "/audience");
  const live = norm(await page.locator(".audience-live").innerText());
  check("AUD-L1", "Today's partial figures are shown and labelled as partial",
    /today so far/i.test(live) && /partial day/i.test(live), `"${live.slice(0, 120)}"`);
  check("AUD-L2", "…and are stated as excluded from the charts",
    /not included in the charts/i.test(live), `"${live.slice(-60)}"`);
  await context.close();
}

// ── Before the migration is applied ─────────────────────────────────────────
{
  const { context, page } = await session({ audienceTableMissing: true });
  await go(page, "/audience");
  const warning = norm(await page.locator(".inline-hint--warning").first().innerText().catch(() => ""));
  check("AUD-M1", "With no record table, the panel SAYS SO instead of drawing an empty platform",
    /has not been created yet/i.test(warning), `"${warning.slice(0, 120)}"`);
  check("AUD-M2", "…and names the migration and the job to run",
    /PREPARED_2026-09-07_platform_audience_daily\.sql/.test(warning) && /computeAudienceDaily/.test(warning),
    "both named");
  const charts = await page.locator(".timeseries").count();
  check("AUD-M3", "No chart is drawn from nothing", charts === 0, `${charts} charts`);
  await page.screenshot({ path: path.join(OUT, "audience-no-record.png") });
  await context.close();
}

// ── The period control ──────────────────────────────────────────────────────
{
  const { context, page, requests } = await (async () => {
    const base = await session();
    const requests = [];
    base.page.on("request", (request) => {
      if (request.url().includes(`/p/${TOKEN}/`)) requests.push(new URL(request.url()));
    });
    return { ...base, requests };
  })();

  await go(page, "/audience");
  requests.length = 0;
  await page.locator(".segmented__option", { hasText: "90 days" }).click();
  await page.waitForTimeout(600);

  const call = requests.filter((url) => url.pathname.endsWith("/platform/audience")).at(-1);
  const from = call?.searchParams.get("from");
  const to = call?.searchParams.get("to");
  const spanDays = from && to
    ? Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1
    : null;
  check("AUD-P1", "The period reaches the server as a real day range",
    spanDays === 90, `from=${from} to=${to} span=${spanDays}`);
  check("AUD-P2", "…and is shareable via the URL",
    new URL(page.url()).searchParams.get("range") === "90", `?range=${new URL(page.url()).searchParams.get("range")}`);
  await context.close();
}

// ── Layout, at the viewports the pass tests ─────────────────────────────────
{
  for (const viewport of [
    { label: "1440x900", width: 1440, height: 900 },
    { label: "1280x800", width: 1280, height: 800 },
    { label: "1024x768", width: 1024, height: 768, hasTouch: true },
    { label: "zoom150", width: 960, height: 600, deviceScaleFactor: 1.5 },
  ]) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: viewport.deviceScaleFactor || 1,
      hasTouch: Boolean(viewport.hasTouch),
    });
    const page = await context.newPage();
    await installMock(page, { tier: "root" });
    await go(page, "/audience");

    const probe = await page.evaluate(() => {
      const overflow = [];
      for (const el of document.querySelectorAll("*")) {
        const cs = getComputedStyle(el);
        if (el.scrollWidth - el.clientWidth > 8) {
          const scrollable = cs.overflowX === "auto" || cs.overflowX === "scroll";
          const ellipsis = cs.textOverflow === "ellipsis" && cs.overflowX === "hidden";
          let inScrollable = false;
          for (let n = el.parentElement; n; n = n.parentElement) {
            const acs = getComputedStyle(n);
            if (acs.overflowX === "auto" || acs.overflowX === "scroll") { inScrollable = true; break; }
          }
          if (!scrollable && !ellipsis && !inScrollable && !el.classList.contains("sr-only")) {
            overflow.push(`${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/)[0]}`);
          }
        }
      }
      const main = document.querySelector(".portal-main__scroll");
      return { overflow, screens: main ? +(main.scrollHeight / main.clientHeight).toFixed(2) : null };
    });
    check(`AUD-V:${viewport.label}`, `Audience is clean at ${viewport.label}`,
      probe.overflow.length === 0, probe.overflow.slice(0, 3).join(", ") || `${probe.screens} viewport-heights`);
    await page.screenshot({ path: path.join(OUT, `audience-${viewport.label}.png`) });
    await context.close();
  }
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
