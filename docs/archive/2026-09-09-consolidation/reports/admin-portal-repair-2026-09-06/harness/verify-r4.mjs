// R4 VERIFICATION — is the portal findable and clearly labelled?
//
// The claims under test are the ones the recon measured: nine destinations
// below the fold at 900px, eleven views with no navigation entry at all, two
// entries onto one catalog, and every browser tab reading "Privileged Access".
//
// Route/navigation parity is checked as SETS, not by forcing the old link
// counts onto the new layout: every route in App.jsx must be reachable from the
// index, and every index entry must resolve to a route.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN, actionsFor } from "./mock.mjs";

const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");

const BASE = process.env.RORA_ADMIN_BASE || "http://127.0.0.1:4185";
const PORTAL = path.resolve(new URL("../../../../rora-admin-portal", import.meta.url).pathname);
const OUT = path.resolve("shots-r4");
fs.mkdirSync(OUT, { recursive: true });

// Labels are rendered with `text-transform: uppercase`, which `innerText`
// reflects. The claims here are about WHICH labels are shown, not their
// casing, so every comparison normalises.
const norm = (value) => String(value || "").replace(/\s+/g, " ").trim().toLowerCase();

const results = [];
const check = (id, name, pass, detail) => {
  results.push({ id, name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}${detail ? `\n        ${detail}` : ""}`);
};

// ── Static parity: the router and the index describe the same portal ────────
const appSource = fs.readFileSync(path.join(PORTAL, "src/App.jsx"), "utf8");
const routePaths = [...appSource.matchAll(/<Route path="([^"]+)"/g)].map((match) => match[1])
  .filter((route) => route !== "*" && route !== "/");
const { DESTINATIONS, ALL_ENTRIES, LEGACY_REDIRECTS, WORKSPACES, findEntry } =
  await import(new URL("../../../../rora-admin-portal/src/portal/destinations.js", import.meta.url));

{
  // Every navigable route (one without a :param) must be in the index.
  const navigable = routePaths.filter((route) => !route.includes(":"));
  const indexed = new Set(ALL_ENTRIES.map((entry) => entry.path));
  const legacy = new Set(LEGACY_REDIRECTS.map((redirect) => redirect.from));
  const missing = navigable.filter((route) => !indexed.has(route) && !legacy.has(route));
  check("F-38a", "Every navigable route appears in the destination index",
    missing.length === 0, missing.length ? `unindexed: ${missing.join(", ")}` : `${navigable.length} routes`);

  // …and every index entry must resolve to a declared route.
  const routeSet = new Set(routePaths);
  const dangling = ALL_ENTRIES.filter((entry) => !routeSet.has(entry.path));
  check("F-38b", "Every index entry resolves to a declared route",
    dangling.length === 0, dangling.length ? `dangling: ${dangling.map((e) => e.path).join(", ")}` : `${ALL_ENTRIES.length} entries`);

  // A parent's actions must not be narrower than its children's, or a child
  // would be advertised to someone who cannot open it.
  const leaks = [];
  for (const destination of DESTINATIONS) {
    for (const child of destination.children || []) {
      if (child.actions && child.actions.join() !== destination.actions.join()) {
        leaks.push(`${destination.id}/${child.id}`);
      }
    }
  }
  check("F-38c", "No child advertises a capability its parent does not gate on",
    leaks.length === 0, leaks.join(", ") || "children inherit their destination's actions");
}

const browser = await chromium.launch();

async function session(tier = "root", viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  await installMock(page, { tier });
  return { context, page };
}

const go = async (page, route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(350);
};

// ── F-37: every workspace selector is findable at laptop height ─────────────
{
  const { context, page } = await session("root", { width: 1440, height: 900 });
  await go(page, "/dashboard");

  const reachable = await page.evaluate(() => {
    const out = [];
    for (const button of document.querySelectorAll(".portal-workspace")) {
      const box = button.getBoundingClientRect();
      out.push({
        label: button.textContent.trim(),
        inViewport: box.top >= 0 && box.bottom <= window.innerHeight && box.width > 0,
      });
    }
    return out;
  });
  check("F-37a", "All five workspace selectors are inside the viewport at 1440x900",
    reachable.length === 5 && reachable.every((entry) => entry.inViewport),
    reachable.map((entry) => `${entry.label}:${entry.inViewport ? "in" : "OUT"}`).join(" "));

  const navMetrics = await page.evaluate(() => {
    const nav = document.querySelector(".portal-nav");
    return { scrollHeight: nav.scrollHeight, clientHeight: nav.clientHeight };
  });
  check("F-37b", "The destination list for a workspace fits without scrolling",
    navMetrics.scrollHeight <= navMetrics.clientHeight + 2,
    `scrollHeight ${navMetrics.scrollHeight} vs clientHeight ${navMetrics.clientHeight} (was 1086 vs 670)`);

  // Emergency is the destination the recon found hidden below the fold.
  const emergencyReachable = await page.evaluate(() => {
    const tab = [...document.querySelectorAll(".portal-workspace")]
      .find((button) => button.textContent.trim() === "Administration");
    if (!tab) return { found: false };
    tab.click();
    return { found: true };
  });
  await page.waitForTimeout(200);
  const emergency = await page.evaluate(() => {
    const link = [...document.querySelectorAll(".portal-nav__link")]
      .find((anchor) => anchor.textContent.includes("Emergency"));
    if (!link) return null;
    const box = link.getBoundingClientRect();
    return { top: Math.round(box.top), bottom: Math.round(box.bottom), inViewport: box.top >= 0 && box.bottom <= window.innerHeight };
  });
  check("F-37c", "Emergency Controls is reachable in two clicks and on screen",
    emergencyReachable.found && emergency?.inViewport,
    emergency ? `y ${emergency.top}–${emergency.bottom} of ${900}` : "not found");

  await page.screenshot({ path: path.join(OUT, "f37-workspaces.png") });
  await context.close();
}

// ── F-37 at a short laptop: 1280x720 ────────────────────────────────────────
{
  const { context, page } = await session("root", { width: 1280, height: 720 });
  await go(page, "/dashboard");
  const metrics = await page.evaluate(() => {
    const tabs = [...document.querySelectorAll(".portal-workspace")];
    const nav = document.querySelector(".portal-nav");
    return {
      tabsInView: tabs.every((tab) => tab.getBoundingClientRect().bottom <= window.innerHeight),
      tabCount: tabs.length,
      navOverflow: nav.scrollHeight - nav.clientHeight,
      footerVisible: document.querySelector(".portal-logout").getBoundingClientRect().bottom <= window.innerHeight,
    };
  });
  check("F-37d", "At 1280x720 the selectors and the footer are still on screen",
    metrics.tabsInView && metrics.footerVisible && metrics.tabCount === 5,
    `tabs ${metrics.tabCount} inView=${metrics.tabsInView} footer=${metrics.footerVisible} navOverflow=${metrics.navOverflow}px`);
  await context.close();
}

// ── F-38: children are exposed through the hierarchy ────────────────────────
{
  const { context, page } = await session("root");
  await go(page, "/control-plane/systems");
  const children = await page.locator(".portal-nav__child").allInnerTexts();
  check("F-38d", "Observability's sub-views appear in the sidebar when you are inside it",
    children.length === 7, `${children.length} child links: ${children.join(", ")}`);

  await go(page, "/control-plane/intelligence/economics");
  const intelChildren = await page.locator(".portal-nav__child").allInnerTexts();
  check("F-38e", "Intelligence's sub-views appear in the sidebar when you are inside it",
    intelChildren.length === 5, `${intelChildren.length}: ${intelChildren.join(", ")}`);

  // …and NOT everywhere, which would be the flat rail again one level down.
  await go(page, "/dashboard");
  const noChildren = await page.locator(".portal-nav__child").count();
  check("F-38f", "Children are not expanded when you are elsewhere", noChildren === 0, `${noChildren} shown`);
  await context.close();
}

// ── F-39: old URLs still resolve ────────────────────────────────────────────
{
  const { context, page } = await session("root");
  for (const { from, to } of LEGACY_REDIRECTS) {
    await go(page, from);
    const landed = new URL(page.url()).pathname.replace(`/p/${TOKEN}`, "");
    check(`F-39:${from}`, `Legacy ${from} resolves to ${to}`, landed === to, `landed on ${landed}`);
  }

  // Every pre-existing URL from the recon inventory, not only the redirected
  // ones: a route that silently 404s to the dashboard is a broken bookmark.
  const PRIOR_ROUTES = [
    "/dashboard", "/queue", "/reports", "/appeals", "/users", "/bug-reports", "/feedback",
    "/performance", "/transparency", "/audit", "/accounts", "/policy", "/emergency", "/system",
    "/reservations", "/backer-codes", "/readiness", "/support-services", "/operations",
    "/verses", "/incidents", "/automation", "/settings",
    "/control-plane/intelligence/economics", "/control-plane/intelligence/reliability",
    "/control-plane/intelligence/routing", "/control-plane/intelligence/health",
    "/control-plane/intelligence/accounting",
    "/control-plane/systems", "/control-plane/observer", "/control-plane/observations",
    "/control-plane/anomalies", "/control-plane/analyses", "/control-plane/reports",
    "/control-plane/recommendations",
  ];
  const broken = [];
  for (const route of PRIOR_ROUTES) {
    await go(page, route);
    const landed = new URL(page.url()).pathname.replace(`/p/${TOKEN}`, "");
    if (landed !== route) broken.push(`${route} -> ${landed}`);
  }
  check("F-39a", "Every pre-existing URL still resolves to itself",
    broken.length === 0, broken.length ? broken.join("; ") : `${PRIOR_ROUTES.length} routes`);
  await context.close();
}

// ── F-39: one catalog, not two ──────────────────────────────────────────────
{
  const { context, page } = await session("root");
  await go(page, "/dashboard");
  await page.evaluate(() => {
    [...document.querySelectorAll(".portal-workspace")].find((b) => b.textContent.trim() === "Platform")?.click();
  });
  await page.waitForTimeout(200);
  const labels = await page.locator(".portal-nav__link").allInnerTexts();
  const catalogEntries = labels.filter((text) => /control plane|operations/i.test(norm(text)));
  check("F-39b", "One navigation entry onto the operation catalog, not two",
    catalogEntries.length === 1, `entries: ${JSON.stringify(catalogEntries)}`);
  await context.close();
}

// ── F-40: every page names itself, and has exactly one h1 ───────────────────
{
  const { context, page } = await session("root");
  const SAMPLE = ["/dashboard", "/queue", "/audit", "/emergency", "/readiness", "/operations",
    "/operations/registry", "/control-plane/systems", "/control-plane/intelligence/economics", "/settings"];
  const titles = [];
  const h1Counts = [];
  for (const route of SAMPLE) {
    await go(page, route);
    titles.push({ route, title: await page.title() });
    h1Counts.push({ route, count: await page.locator("h1").count(), text: await page.locator("h1").first().innerText() });
  }
  const unique = new Set(titles.map((entry) => entry.title));
  check("F-40a", "Browser titles are specific, not one string for every page",
    unique.size === SAMPLE.length && ![...unique].includes("Privileged Access"),
    `${unique.size} distinct titles for ${SAMPLE.length} pages`);
  check("F-40b", "Every title names the page first",
    titles.every((entry) => entry.title.endsWith("Rora Privileged") && entry.title.length > "Rora Privileged".length),
    titles.map((entry) => entry.title).join(" | "));
  check("F-40c", "Exactly one h1 per page, and it is the page's own name",
    h1Counts.every((entry) => entry.count === 1 && entry.text !== "Rora"),
    h1Counts.map((entry) => `${entry.route}:${entry.count}:${entry.text}`).join(" | "));
  await context.close();
}

// ── F-41: a record page names the record ────────────────────────────────────
{
  const { context, page } = await session("root");
  await go(page, "/control-plane/anomalies");
  const listHeading = await page.locator("h1").first().innerText();
  await go(page, "/users/1234");
  const recordHeading = await page.locator("h1").first().innerText();
  const crumbs = await page.locator(".breadcrumb__item").allInnerTexts();
  check("F-41a", "A list page and a record page do not share one heading",
    listHeading !== recordHeading && listHeading === "Anomalies",
    `list "${listHeading}" record "${recordHeading}"`);
  check("F-41b", "A record page carries a breadcrumb back to its list",
    crumbs.length >= 2 && crumbs.some((text) => norm(text).includes("users")),
    JSON.stringify(crumbs));
  await context.close();
}

// ── Permission parity: a mod's navigation matches a mod's routes ────────────
{
  for (const tier of ["mod", "admin", "root"]) {
    const { context, page } = await session(tier);
    await go(page, "/dashboard");
    const allowed = new Set(actionsFor(tier));
    const shownWorkspaces = await page.locator(".portal-workspace").allInnerTexts();

    const expected = WORKSPACES.filter((workspace) => DESTINATIONS.some((destination) =>
      destination.workspace === workspace.id
      && (!destination.actions.length || destination.actions.some((action) => allowed.has(action)))));

    check(`PARITY:${tier}`, `A ${tier} is offered exactly the workspaces they have a destination in`,
      shownWorkspaces.length === expected.length
      && expected.every((workspace) => shownWorkspaces.some((shown) => norm(shown) === norm(workspace.label))),
      `shown ${JSON.stringify(shownWorkspaces)} expected ${JSON.stringify(expected.map((w) => w.label))}`);

    // Nothing a tier cannot reach may be offered — a navigation label must
    // never be the thing that grants or advertises authority.
    let overreach = [];
    for (const workspace of expected) {
      await page.evaluate((labelText) => {
        [...document.querySelectorAll(".portal-workspace")].find((b) => b.textContent.trim() === labelText)?.click();
      }, workspace.label);
      await page.waitForTimeout(120);
      const links = await page.locator(".portal-nav__link").allInnerTexts();
      for (const text of links) {
        const destination = DESTINATIONS.find((entry) => norm(text).includes(norm(entry.label)));
        if (destination && destination.actions.length && !destination.actions.some((action) => allowed.has(action))) {
          overreach.push(`${tier}:${destination.id}`);
        }
      }
    }
    check(`PARITY:${tier}:gate`, `A ${tier} is offered no destination they cannot open`,
      overreach.length === 0, overreach.join(", ") || "no overreach");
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
