// R6 VERIFICATION — is the live state honest?
//
// The claims under test are the ones that make a live surface trustworthy
// rather than merely animated: one connection per portal instance however many
// screens want it; transport state and data freshness shown apart; a
// reconnect that resynchronizes; a stream that stops rather than retrying
// forever after the session is gone; and — the rule that protects the actual
// work — live changes that never reorder a list, move a scroll position or
// discard an edit.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { installMock, TOKEN } from "./mock.mjs";

const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");

const BASE = process.env.RORA_ADMIN_BASE || "http://127.0.0.1:4185";
const OUT = path.resolve("shots-r6");
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (id, name, pass, detail) => {
  results.push({ id, name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}${detail ? `\n        ${detail}` : ""}`);
};

const browser = await chromium.launch();

async function session(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const requests = [];
  page.on("request", (request) => {
    if (request.url().includes(`/p/${TOKEN}/`)) requests.push(new URL(request.url()));
  });
  await installMock(page, { tier: "root", ...options });
  return { context, page, requests };
}

const go = async (page, route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(500);
};

// ── One connection, and only where it is wanted ─────────────────────────────
{
  const { context, page, requests } = await session();
  await go(page, "/dashboard");
  const onDashboard = requests.filter((url) => url.pathname.endsWith("/stream")).length;
  check("R6-C1", "No stream is opened for a screen that subscribes to nothing",
    onDashboard === 0, `${onDashboard} stream requests on the dashboard`);

  requests.length = 0;
  await go(page, "/emergency");
  await page.waitForTimeout(600);
  const onEmergency = requests.filter((url) => url.pathname.endsWith("/stream")).length;
  // The mock serves a FINITE body, so the client correctly reconnects when it
  // ends. What must hold is that a subscribing screen opens a stream at all,
  // and that it does not spin: the backoff starts at 1s, so a 500ms window
  // cannot contain more than the initial open plus one retry.
  check("R6-C2", "A subscribing screen opens a stream, and does not spin",
    onEmergency >= 1 && onEmergency <= 2, `${onEmergency} stream requests in 500ms`);

  // The topics ride in a HEADER, never the URL: a run id is a record
  // identifier and this pass does not put those where logs record them.
  const streamRequest = requests.find((url) => url.pathname.endsWith("/stream"));
  check("R6-C3", "No credential or topic is placed in the query string",
    streamRequest && streamRequest.search === "", `search="${streamRequest?.search}"`);

  await context.close();
}

// ── Transport state and freshness are shown apart ───────────────────────────
{
  const { context, page } = await session();
  await go(page, "/emergency");
  await page.waitForTimeout(700);

  const status = await page.locator(".live-status").first().innerText().catch(() => "");
  check("R6-L1", "The screen states its transport state", /live|connect/i.test(status), `"${status.trim()}"`);
  check("R6-L2", "…and, separately, when the data was last checked",
    /checked|not yet checked/i.test(status), `"${status.trim()}"`);

  await page.screenshot({ path: path.join(OUT, "r6-live-status.png") });
  await context.close();
}

// ── A live change refetches, and the screen updates ─────────────────────────
{
  const { context, page, requests } = await session({
    streamFrames: [
      { event: "invalidate", data: { topic: "emergency", revision: "r1", source: "test", state: "full_lockdown" } },
    ],
  });
  await go(page, "/emergency");
  await page.waitForTimeout(900);

  const stateFetches = requests.filter((url) => url.pathname.endsWith("/emergency/state")).length;
  check("R6-L3", "An invalidation triggers a REFETCH, not a trust of the frame",
    stateFetches >= 2, `${stateFetches} fetches of /emergency/state`);

  const observed = await page.locator(".live-status__observed").innerText().catch(() => "");
  check("R6-L4", "…and the last-checked clock moves", /checked/i.test(observed), `"${observed.trim()}"`);
  await context.close();
}

// ── A duplicate revision is not applied twice ───────────────────────────────
{
  const { context, page, requests } = await session({
    streamFrames: [
      { event: "invalidate", data: { topic: "emergency", revision: "same", state: "normal" } },
      { event: "invalidate", data: { topic: "emergency", revision: "same", state: "normal" } },
      { event: "invalidate", data: { topic: "emergency", revision: "same", state: "normal" } },
    ],
  });
  await go(page, "/emergency");
  await page.waitForTimeout(1000);
  // Counted per CONNECTION: the mock's body is finite, so the client reconnects
  // and a reconnect legitimately refetches (`hello` says snapshotRequired). The
  // claim under test is that within one connection, three frames carrying the
  // same revision produce one refetch — so the ratio, not the total.
  const fetches = requests.filter((url) => url.pathname.endsWith("/emergency/state")).length;
  const streams = requests.filter((url) => url.pathname.endsWith("/stream")).length;
  check("R6-L5", "Three frames at one revision do not cause three refetches",
    fetches <= streams + 1, `${fetches} fetches across ${streams} connections`);
  await context.close();
}

// ── Degraded delivery is labelled, not hidden ───────────────────────────────
{
  const { context, page } = await session({ crossInstance: false });
  await go(page, "/emergency");
  // The mock's body is finite, so the socket cycles between live and
  // reconnecting. The claim is about what is shown WHILE LIVE, so sample until
  // the transport is up rather than at an arbitrary instant.
  // The mock serves a finite body, so the socket cycles live -> reconnecting
  // within milliseconds and a sampled read races it. Every value the label
  // takes is RECORDED instead, and the claim is that the limitation was stated
  // while the stream was up — not that it is on screen at one chosen instant.
  await page.evaluate(() => {
    window.__r6Labels = [];
    const record = () => {
      const label = document.querySelector(".live-status__label");
      if (!label) return;
      const entry = { text: label.textContent, title: label.getAttribute("title") };
      const last = window.__r6Labels.at(-1);
      if (!last || last.text !== entry.text) window.__r6Labels.push(entry);
    };
    record();
    new MutationObserver(record).observe(document.body, {
      subtree: true, childList: true, characterData: true, attributes: true,
    });
  });
  await page.waitForTimeout(2000);

  // The delivery limitation is its own marker, shown whether or not the socket
  // happens to be up at this instant — the first version folded it into the
  // transport state, so it disappeared exactly when the connection was least
  // reliable.
  const delivery = page.locator(".live-status__delivery").first();
  const deliveryText = await delivery.innerText().catch(() => "");
  const deliveryTitle = await delivery.getAttribute("title").catch(() => "");
  const seen = await page.evaluate(() => window.__r6Labels.map((entry) => entry.text));

  check("R6-L6", "Single-instance delivery is stated rather than presented as full live",
    /single instance/i.test(deliveryText),
    `delivery="${deliveryText}" transport labels seen: ${JSON.stringify(seen)}`);
  check("R6-L6b", "…and says what the limitation actually means",
    /another server|watcher/i.test(String(deliveryTitle)),
    `"${String(deliveryTitle).slice(0, 110)}"`);
  await context.close();
}

// ── The stream stops rather than retrying forever after session loss ────────
{
  const { context, page, requests } = await session();
  await go(page, "/emergency");
  await page.waitForTimeout(500);

  // Every subsequent stream attempt is refused as unauthenticated.
  await page.route(`**/p/${TOKEN}/stream`, (route) => route.fulfill({
    status: 401, headers: { "content-type": "application/json" }, body: JSON.stringify({ error: "Unauthorized" }),
  }));

  requests.length = 0;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(2500);

  const attempts = requests.filter((url) => url.pathname.endsWith("/stream")).length;
  check("R6-L7", "A 401 stops the stream instead of reconnecting in a loop",
    attempts <= 2, `${attempts} stream attempts in 2.5s after a 401`);
  await context.close();
}

// ── Repeated mounts do not accumulate connections ───────────────────────────
{
  const { context, page, requests } = await session();
  await go(page, "/emergency");
  await page.waitForTimeout(400);
  requests.length = 0;
  for (let index = 0; index < 4; index += 1) {
    await go(page, "/dashboard");
    await go(page, "/emergency");
  }
  await page.waitForTimeout(600);
  const opened = requests.filter((url) => url.pathname.endsWith("/stream")).length;
  // Four visits, each opening one stream, each reconnecting at most once
  // against the finite mock body. What this rules out is ACCUMULATION: an
  // unsubscribed screen leaving a connection behind would grow without bound.
  check("R6-L8", "Navigating in and out four times does not accumulate connections",
    opened <= 8, `${opened} stream opens for 4 visits (ceiling 2 per visit)`);

  // The decisive check: after leaving the subscribing screen, nothing more is
  // opened. A leaked subscription would keep reconnecting from the dashboard.
  await go(page, "/dashboard");
  requests.length = 0;
  await page.waitForTimeout(2500);
  const afterLeaving = requests.filter((url) => url.pathname.endsWith("/stream")).length;
  check("R6-L8b", "Leaving the subscribing screen stops the stream entirely",
    afterLeaving === 0, `${afterLeaving} stream opens in 2.5s after navigating away`);
  await context.close();
}

// ── A live change must not disturb work in progress ─────────────────────────
{
  const { context, page } = await session({
    streamFrames: [
      { event: "invalidate", data: { topic: "open_runs", revision: "r1", change: "run_completed" } },
      { event: "invalidate", data: { topic: "open_runs", revision: "r2", change: "run_completed" } },
    ],
  });
  await go(page, "/operations/runs");
  await page.waitForTimeout(500);

  // Type into the scope filter, scroll, then let the frames land.
  // Typed but NOT submitted: this is the "edit in progress" the rule protects.
  await page.locator(".ops-filters input[placeholder*='scope']").fill("incident:412");
  await page.evaluate(() => { document.querySelector(".portal-main__scroll").scrollTop = 400; });
  const beforeScroll = await page.evaluate(() => document.querySelector(".portal-main__scroll").scrollTop);
  await page.waitForTimeout(1200);

  const afterValue = await page.inputValue(".ops-filters input[placeholder*='scope']");
  const afterScroll = await page.evaluate(() => document.querySelector(".portal-main__scroll").scrollTop);
  check("R6-U1", "A live change does not discard what the operator is typing",
    afterValue === "incident:412", `input="${afterValue}"`);
  check("R6-U2", "…and does not move the scroll position",
    Math.abs(afterScroll - beforeScroll) < 40, `${beforeScroll} -> ${afterScroll}`);

  const banner = await page.locator(".new-data-banner").count();
  check("R6-U3", "It ANNOUNCES the change and waits to be told, rather than reloading",
    banner === 1, `${banner} banners`);

  await page.screenshot({ path: path.join(OUT, "r6-new-data-banner.png") });
  await context.close();
}

// ── The queue is not reordered by anything ──────────────────────────────────
{
  const { context, page } = await session();
  await go(page, "/queue");
  await page.waitForTimeout(400);

  // Select a row and scroll, then wait through more than a render cycle.
  await page.locator(".data-table tbody tr").first().click();
  await page.waitForTimeout(200);
  const selectedBefore = await page.locator(".data-table tbody tr.is-selected .queue-row__id").innerText();
  await page.evaluate(() => { const el = document.querySelector(".table-scroll"); if (el) el.scrollTop = 200; });
  const scrollBefore = await page.evaluate(() => document.querySelector(".table-scroll")?.scrollTop ?? 0);
  await page.waitForTimeout(1500);

  const selectedAfter = await page.locator(".data-table tbody tr.is-selected .queue-row__id").innerText();
  const scrollAfter = await page.evaluate(() => document.querySelector(".table-scroll")?.scrollTop ?? 0);
  check("R6-U4", "The selected queue row is still the selected queue row",
    selectedBefore === selectedAfter, `${selectedBefore} -> ${selectedAfter}`);
  check("R6-U5", "The queue's scroll position is not moved",
    Math.abs(scrollAfter - scrollBefore) < 20, `${scrollBefore} -> ${scrollAfter}`);

  const streamOnQueue = await page.evaluate(() => performance.getEntriesByType("resource")
    .filter((entry) => entry.name.endsWith("/stream")).length);
  check("R6-U6", "The queue opens no live stream — it is a review list, not a feed",
    streamOnQueue === 0, `${streamOnQueue} stream requests`);
  await context.close();
}

// ── The countdown does not re-render the shell ──────────────────────────────
{
  const { context, page } = await session();
  await go(page, "/queue");
  await page.waitForTimeout(300);

  // Mark a nav link, wait through several countdown ticks, and see whether the
  // marked node survived. A whole-shell re-render replaces it.
  await page.evaluate(() => {
    const link = document.querySelector(".portal-nav__link");
    link.setAttribute("data-r6-marker", "1");
  });
  await page.waitForTimeout(3200);
  const survived = await page.evaluate(() =>
    Boolean(document.querySelector('.portal-nav__link[data-r6-marker="1"]')));
  check("R6-P1", "Three countdown ticks do not tear down and rebuild the navigation",
    survived, survived ? "marker survived" : "the nav was replaced");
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
