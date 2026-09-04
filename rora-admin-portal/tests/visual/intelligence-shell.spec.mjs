// Visual + behavioural verification of the Intelligence screen and the static
// portal shell. Real browser, real CSS, real component tree; only the network
// is stubbed, with payloads shaped exactly like the live endpoints.
//
// Run: node tests/visual/intelligence-shell.spec.mjs
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = "http://127.0.0.1:4174";
const OUT = "/tmp/claude-1000/-home-iamnaym0ri-projects-rora/ccf845e0-bc5c-4901-8704-896230facf35/scratchpad";
mkdirSync(OUT, { recursive: true });

// A ROOT actor's action set. The admin case below deliberately omits the
// mutation actions, which is what proves the controls are gated by permission
// rather than merely hidden by a route.
const ACTIONS = ["view_control_plane", "view_intelligence_economics", "view_platform_metrics",
                 "manage_intelligence_routing", "manage_intelligence_pricing",
                 "revalue_intelligence_calls", "halt_intelligence_routing"];

const ECONOMICS = {
  state: "ok", windowHours: 24, currency: "USD", totalAttempts: 98,
  spend: { amount: 0.6091, isComplete: false, pricedAttempts: 92, unpricedAttempts: 6, indeterminateAttempts: 2 },
  byWorkloadProviderModel: [
    { workload: "translation", provider: "openai", model: "gpt-5.5-2026-04-23", attempts: 34, amount: 0.3419, pricedAttempts: 34, unpricedAttempts: 0 },
    { workload: "translation", provider: "anthropic", model: "claude-opus-5", attempts: 18, amount: 0.2189, pricedAttempts: 18, unpricedAttempts: 0 },
    { workload: "observability", provider: "anthropic", model: "claude-haiku-4-5-20251001", attempts: 30, amount: 0.0447, pricedAttempts: 30, unpricedAttempts: 0 },
    { workload: "aesthetic_naming", provider: "openai", model: "gpt-5.4-nano-2026-03-17", attempts: 14, amount: 0.0036, pricedAttempts: 8, unpricedAttempts: 6 },
  ],
};
const RELIABILITY = {
  state: "ok", windowHours: 24, attempts: 98,
  outcomes: { ok: 88, refused: 0, incomplete: 3, malformed: 0, failed: 7 },
  billing: { knownUsage: 89, knownUnbilled: 7, possiblyProcessed: 2, usageUnavailable: 0 },
  latencyMs: { p50: 3297, p95: 9853 },
};
const ROUTING = {
  state: "ok", effectiveSource: "policy",
  activeRevision: { seq: 2, activatedAt: "2026-09-04T19:47:00.000Z", note: "Seq 2 — target routing.",
    rules: [
      { workload: "translation", call_role: "recipe", provider_id: "openai", model_policy_key: "deep", enabled: true },
      { workload: "observability", call_role: "reasoning", provider_id: "anthropic", model_policy_key: "balanced", enabled: true },
    ]},
  providers: [{ id: "anthropic", label: "Anthropic" }, { id: "openai", label: "OpenAI" }],
  models: [{ provider: "anthropic", id: "claude-opus-5", provenance: "repo default" },
           { provider: "openai", id: "gpt-5.5-2026-04-23", provenance: "live proof 2026-09-04" }],
  capabilityRevision: "2026-09-04.3",
  modelPolicy: { revision: "2026-09-04.5" }, executionPolicy: { maxCoreRetries: 2, sdkManagedRetries: 0 },
};
const HEALTH = {
  state: "ok", windowHours: 24, evidenceWindowCalls: 98,
  providers: [
    { providerId: "anthropic", label: "Anthropic", configured: true, routed: true, reachable: true, recentCalls: 53, state: "healthy" },
    { providerId: "openai", label: "OpenAI", configured: true, routed: true, reachable: true, recentCalls: 45, state: "healthy" },
  ],
  routes: [
    { route: "translation.framing", provider: "openai", model: "gpt-5.5-2026-04-23", source: "policy", revision: "2", state: "healthy", recentCalls: 12 },
    { route: "observability.critical", provider: "anthropic", model: "claude-opus-5", source: "policy", revision: "2", state: "unknown", recentCalls: 0 },
  ],
};
const GAPS = { state: "not_applicable", windowHours: 720, guarantee: "best_effort_with_observable_gaps", totalLostAttempts: 0, oldestLossAt: null, gaps: [] };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });

await page.route("**/*", async (route) => {
  const request = route.request();
  const url = request.url();
  // Only intercept XHR/fetch. The page URL itself contains "/intelligence/",
  // so matching on the URL alone served JSON in place of the HTML document and
  // nothing mounted — a harness bug that looked exactly like a broken shell.
  if (request.resourceType() === "document") return route.continue();
  const json = (body) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  if (url.includes("/auth/me")) return json({ account: { id: "root-1", username: "root", tier: "root" }, availableActions: ACTIONS });
  if (url.includes("/csrf")) return json({ csrfToken: "test" });
  if (url.includes("/intelligence/economics")) return json(ECONOMICS);
  if (url.includes("/intelligence/reliability")) return json(RELIABILITY);
  if (url.includes("/intelligence/routing")) return json(ROUTING);
  if (url.includes("/intelligence/health")) return json(HEALTH);
  if (url.includes("/intelligence/accounting-gaps")) return json(GAPS);
  if (url.includes("/api/") || url.includes("/control-plane/") || url.includes("/auth/")) return json({});
  return route.continue();
});

const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));

const results = [];
const check = (name, pass, detail = "") => { results.push({ name, pass, detail }); };

await page.goto(`${BASE}/control-plane/intelligence/economics`, { waitUntil: "networkidle" });
await page.waitForTimeout(700);

// ── the shell must be static ────────────────────────────────────────────────
const doc = await page.evaluate(() => ({
  docScrollable: document.documentElement.scrollHeight > document.documentElement.clientHeight + 1,
  bodyScrollable: document.body.scrollHeight > document.body.clientHeight + 1,
  htmlOverflow: getComputedStyle(document.documentElement).overflow,
  shellH: document.querySelector(".portal-shell")?.getBoundingClientRect().height,
  viewportH: window.innerHeight,
}));
check("document does not scroll", !doc.docScrollable && !doc.bodyScrollable,
  `doc=${doc.docScrollable} body=${doc.bodyScrollable} overflow=${doc.htmlOverflow}`);
check("shell is exactly one viewport tall", Math.abs((doc.shellH ?? 0) - doc.viewportH) < 2,
  `shell=${doc.shellH} viewport=${doc.viewportH}`);

// Try to force a page scroll; nothing should move.
await page.mouse.move(720, 500);
await page.mouse.wheel(0, 2000);
await page.waitForTimeout(200);
const after = await page.evaluate(() => ({ y: window.scrollY, contentTop: document.querySelector(".portal-main__scroll")?.scrollTop }));
check("wheel over content scrolls the content, not the page", after.y === 0,
  `window.scrollY=${after.y} contentScrollTop=${after.contentTop}`);

// ── internal scrollers ──────────────────────────────────────────────────────
const regions = await page.evaluate(() => {
  const el = (s) => document.querySelector(s);
  const info = (s) => { const n = el(s); if (!n) return null;
    return { overflowY: getComputedStyle(n).overflowY, canScroll: n.scrollHeight > n.clientHeight + 1,
             h: Math.round(n.getBoundingClientRect().height) }; };
  return { nav: info(".portal-nav"), content: info(".portal-main__scroll"), sidebar: info(".portal-sidebar") };
});
check("option rail scrolls internally", regions.nav?.overflowY === "auto", `overflowY=${regions.nav?.overflowY}`);
check("content container scrolls internally", regions.content?.overflowY === "auto", `overflowY=${regions.content?.overflowY}`);
check("sidebar itself does not scroll as a whole", regions.sidebar?.overflowY === "hidden", `overflowY=${regions.sidebar?.overflowY}`);

// ── titles stay visible ─────────────────────────────────────────────────────
const titleBefore = await page.evaluate(() => document.querySelector(".panel-header h1")?.getBoundingClientRect().top);
await page.evaluate(() => { document.querySelector(".portal-main__scroll").scrollTop = 1200; });
await page.waitForTimeout(200);
const titleAfter = await page.evaluate(() => {
  const h = document.querySelector(".panel-header h1");
  const r = h?.getBoundingClientRect();
  const scroller = document.querySelector(".portal-main__scroll").getBoundingClientRect();
  return { top: r?.top, visible: r && r.bottom > scroller.top && r.top < scroller.bottom,
           scrolled: document.querySelector(".portal-main__scroll").scrollTop };
});
check("panel title stays visible while content scrolls",
  titleAfter.visible === true, `beforeTop=${Math.round(titleBefore)} afterTop=${Math.round(titleAfter.top)} scrollTop=${titleAfter.scrolled}`);

// The rail's identity must survive nav scrolling too.
await page.evaluate(() => { const n = document.querySelector(".portal-nav"); if (n) n.scrollTop = 9999; });
await page.waitForTimeout(150);
const railHead = await page.evaluate(() => {
  const head = document.querySelector(".portal-sidebar__head")?.getBoundingClientRect();
  const foot = document.querySelector(".portal-sidebar__footer")?.getBoundingClientRect();
  return { headTop: head?.top, footBottom: foot?.bottom, vh: window.innerHeight };
});
check("rail head stays pinned while nav scrolls", railHead.headTop >= 0 && railHead.headTop < 120, `headTop=${Math.round(railHead.headTop)}`);
check("rail footer stays on screen", railHead.footBottom <= railHead.vh + 2, `footBottom=${Math.round(railHead.footBottom)} vh=${railHead.vh}`);

// ── the screen renders its economics honestly ───────────────────────────────
const body = await page.evaluate(() => document.body.innerText);
check("spend is rendered", /\$0\.61|\$0\.6091/.test(body), body.match(/\$[\d.]+/g)?.slice(0,3).join(" "));
check("incomplete total is labelled a FLOOR", /floor/i.test(body) && /unpriced/i.test(body), "");
check("sub-cent cost does not render as $0.00", !/\$0\.00\b/.test(body), "");
await page.screenshot({ path: `${OUT}/intel-economics.png` });

for (const [slug, probe] of [["reliability", /possibly processed/i], ["routing", /revision 2/i],
                             ["health", /idle|healthy/i], ["accounting", /no accounting gaps/i]]) {
  await page.goto(`${BASE}/control-plane/intelligence/${slug}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  const t = await page.evaluate(() => document.body.innerText);
  check(`${slug} view renders`, probe.test(t), t.slice(0, 60).replace(/\n/g, " "));
  await page.screenshot({ path: `${OUT}/intel-${slug}.png` });
}

// ── narrow viewport keeps the guarantee ─────────────────────────────────────
await page.setViewportSize({ width: 900, height: 700 });
await page.goto(`${BASE}/control-plane/intelligence/economics`, { waitUntil: "networkidle" });
await page.waitForTimeout(500);
const narrow = await page.evaluate(() => ({
  docScrollable: document.documentElement.scrollHeight > document.documentElement.clientHeight + 1,
  contentScrolls: (() => { const n = document.querySelector(".portal-main__scroll"); return n ? getComputedStyle(n).overflowY : null; })(),
}));
check("still static at 900px", !narrow.docScrollable, `docScrollable=${narrow.docScrollable}`);
check("content still scrolls at 900px", narrow.contentScrolls === "auto", `overflowY=${narrow.contentScrolls}`);
await page.screenshot({ path: `${OUT}/intel-narrow.png` });

// The dangerous billing state must be visually flagged, not rendered as a
// routine grey counter — a tone map keyed in the wrong case did exactly that.
await page.setViewportSize({ width: 1440, height: 860 });
await page.goto(`${BASE}/control-plane/intelligence/reliability`, { waitUntil: "networkidle" });
await page.waitForTimeout(400);
const tone = await page.evaluate(() => {
  const labels = [...document.querySelectorAll(".detail-meta-grid__label")];
  const cell = labels.find((l) => /possibly processed/i.test(l.textContent))?.parentElement;
  return cell?.querySelector(".status-badge")?.className || "none";
});
check("possibly-processed is flagged as danger", /status-badge--danger/.test(tone), tone);

// ── root controls: visible to root, absent for admin ────────────────────────
await page.setViewportSize({ width: 1440, height: 860 });
await page.goto(`${BASE}/control-plane/intelligence/routing`, { waitUntil: "networkidle" });
await page.waitForTimeout(500);
const rootView = await page.evaluate(() => document.body.innerText);
check("root sees the routing controls", /routing controls/i.test(rootView) && /preview & arm/i.test(rootView), "");
check("root sees the halt control", /halt to bootstrap/i.test(rootView), "");
await page.screenshot({ path: `${OUT}/intel-routing-root.png` });

// Re-authenticate as an ADMIN: economics reads, no mutation controls.
await page.unrouteAll({ behavior: "ignoreErrors" });
await page.route("**/*", async (route) => {
  const type = route.request().resourceType();
  if (type !== "fetch" && type !== "xhr") return route.continue();
  const u = route.request().url();
  const json = (x) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(x) });
  if (u.includes("/auth/me")) return json({ account: { id: "2", username: "adm", tier: "admin" },
    availableActions: ["view_control_plane", "view_intelligence_economics"] });
  if (u.includes("/csrf")) return json({ csrfToken: "t" });
  if (u.includes("/intelligence/routing")) return json(ROUTING);
  if (u.includes("/intelligence/economics")) return json(ECONOMICS);
  if (u.includes("/intelligence/accounting-gaps")) return json(GAPS);
  return json({});
});
await page.goto(`${BASE}/control-plane/intelligence/routing`, { waitUntil: "networkidle" });
await page.waitForTimeout(600);
const adminView = await page.evaluate(() => document.body.innerText);
check("admin still sees effective routing", /effective routing/i.test(adminView), "");
check("admin does NOT see mutation controls",
  !/routing controls/i.test(adminView) && !/preview & arm/i.test(adminView) && !/halt to bootstrap/i.test(adminView),
  adminView.match(/routing controls|preview & arm|halt to bootstrap/i)?.[0] || "");
await page.screenshot({ path: `${OUT}/intel-routing-admin.png` });

// A malformed payload must degrade, not blank the portal. The routing view
// took the whole shell down on `payload.models.map` when the endpoint answered
// an empty object.
await page.unrouteAll({ behavior: "ignoreErrors" });
await page.route("**/*", async (route) => {
  const type = route.request().resourceType();
  if (type !== "fetch" && type !== "xhr") return route.continue();
  const u = route.request().url();
  const json = (x) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(x) });
  if (u.includes("/auth/me")) return json({ account: { id: "1", username: "root", tier: "root" }, availableActions: ACTIONS });
  if (u.includes("/csrf")) return json({ csrfToken: "t" });
  return json({});                       // deliberately useless payload
});
for (const slug of ["economics", "reliability", "routing", "health", "accounting"]) {
  await page.goto(`${BASE}/control-plane/intelligence/${slug}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  const survived = await page.evaluate(() => !!document.querySelector(".portal-shell"));
  check(`${slug} survives a malformed payload`, survived, survived ? "" : "portal blanked");
}

check("no console errors", errors.length === 0, errors.slice(0, 2).join(" | "));

await browser.close();
let failed = 0;
for (const r of results) { if (!r.pass) failed++;
  console.log(`  ${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  [${r.detail}]` : ""}`); }
console.log(`\nvisual: ${results.length - failed} passed, ${failed} failed`);
console.log(`screenshots in ${OUT}`);
process.exit(failed ? 1 : 0);
