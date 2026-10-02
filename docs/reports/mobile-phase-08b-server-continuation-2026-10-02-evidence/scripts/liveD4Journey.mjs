// Bounded live D4/D5 check on https://rorasocial.com, designated test accounts only:
// mr.test (50) has the mr.test<->test thread (208) open in headless Chromium; test (64) sends ONE
// message through the real API. Counts mr.test's read POSTs and thread reloads. Aborts (closes the
// browser) at >5 read POSTs. Sessions minted with scripts/intelligence/e2eSession.mjs, dropped after.
// Prints only counts, statuses and timestamps.
import { createRequire } from "node:module";
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-integration/backend-logic/scripts/intelligence/e2eSession.mjs";
const { chromium } = createRequire("/home/iamnaym0ri/projects/rora-p8b-integration/rora-frontend/package.json")("@playwright/test");
const DB = process.env.DATABASE_URL; const SECRET = process.env.SESSION_SECRET;
const API = "https://api.rorasocial.com"; const SITE = "https://rorasocial.com"; const THREAD = "208";
const log = (step, data = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), step, ...data }));
const c = { reads: 0, readStatuses: [], fullLoads: 0, sinceLoads: 0, streams: 0, http5xx: 0 };
let reader, sender, browser, aborted = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function watch(ms, label) {
  const start = Date.now(); const before = { ...c };
  while (Date.now() - start < ms) {
    if (c.reads > 5) { aborted = true; log("ABORT_read_storm", { ...c }); await browser.close(); return; }
    await sleep(500);
  }
  log(label, { readsDelta: c.reads - before.reads, fullLoadsDelta: c.fullLoads - before.fullLoads, sinceLoadsDelta: c.sinceLoads - before.sinceLoads, streamsDelta: c.streams - before.streams, http5xxDelta: c.http5xx - before.http5xx, totals: { ...c, readStatuses: undefined } });
}
try {
  reader = await mintSession({ userId: 50, connectionString: DB, secret: SECRET, ttlMs: 15 * 60 * 1000 });
  sender = await mintSession({ userId: 64, connectionString: DB, secret: SECRET, ttlMs: 15 * 60 * 1000 });
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const value = reader.cookie.slice(reader.cookie.indexOf("=") + 1);
  await context.addCookies([{ name: "connect.sid", value, domain: "api.rorasocial.com", path: "/", secure: true, httpOnly: true, sameSite: "None" }]);
  await context.addInitScript((thread) => { try { sessionStorage.setItem("main.messages.openThreadId", thread); } catch {} }, THREAD);
  const page = await context.newPage();
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname !== "api.rorasocial.com") return;
    if (r.method() === "POST" && u.pathname === `/rora/main/messages/threads/${THREAD}/read`) c.reads += 1;
    if (r.method() === "GET" && u.pathname === `/rora/main/messages/threads/${THREAD}`) { if (u.searchParams.get("since")) c.sinceLoads += 1; else if (!u.searchParams.get("before")) c.fullLoads += 1; }
    if (u.pathname === "/rora/realtime/v1/stream") c.streams += 1;
  });
  page.on("response", (res) => { const u = new URL(res.url()); if (u.hostname === "api.rorasocial.com" && res.status() >= 500) c.http5xx += 1; if (u.pathname === `/rora/main/messages/threads/${THREAD}/read`) c.readStatuses.push(res.status()); });
  log("open", { url: `${SITE}/main/verses` });
  await page.goto(`${SITE}/main/verses`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  const skip = page.getByText("Skip for now", { exact: true });
  if (await skip.waitFor({ state: "visible", timeout: 12000 }).then(() => true).catch(() => false)) { await skip.click(); log("onboarding_tour_skipped"); }
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Messages" }).first().click({ timeout: 30000 });
  await page.waitForTimeout(4000);
  const row = page.locator(".main-thread-row").first();
  await row.waitFor({ timeout: 30000 });
  await row.click();
  await page.waitForTimeout(8000);
  const asset = await page.evaluate(() => [...document.scripts].map((s) => s.src).find((s) => /\/assets\/index-/.test(s)) || null);
  log("loaded", { entryAsset: asset ? asset.replace(/^https:\/\/[^/]+/, "") : null, openThreadVisible: await page.locator(".main-thread-row").count() });
  await watch(45000, "idle_with_thread_open_45s");
  if (!aborted) {
    const csrfRes = await fetch(`${API}/rora/main/csrf`, { headers: { cookie: sender.cookie, origin: SITE } });
    const xsrf = (csrfRes.headers.getSetCookie().find((l) => l.startsWith("XSRF-TOKEN=")) || "").split(";")[0];
    const token = (await csrfRes.json()).token;
    const form = new FormData(); form.set("threadId", THREAD); form.set("text", `[8B server check ${new Date().toISOString().slice(11, 19)}Z] read-credit probe`);
    const sent = await fetch(`${API}/rora/main/messages/send`, { method: "POST", headers: { cookie: `${sender.cookie}; ${xsrf}`, "x-csrf-token": token, origin: SITE }, body: form });
    log("sender_message_sent", { status: sent.status });
    await watch(45000, "after_one_new_message_45s");
  }
  log("result", { reads: c.reads, readStatuses: c.readStatuses, fullLoads: c.fullLoads, sinceLoads: c.sinceLoads, streams: c.streams, http5xx: c.http5xx, aborted });
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const s of [reader, sender]) if (s) await dropSession({ sid: s.sid, connectionString: DB }).catch(() => {});
  log("cleanup_done");
}
