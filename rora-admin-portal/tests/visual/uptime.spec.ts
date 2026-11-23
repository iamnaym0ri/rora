import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { ACTIONS, buildSession, gotoPortal, installPortalMock } from "./helpers";

// UPTIME (2.2.19z) — the screen, against a mocked API. Checked: an admin is offered it and sees the state per target,
// the three uptime windows (an unwatched window is a dash, never 0 % or 100 %), the response-time chart in both
// periods, the incidents with a TEST one marked, and the blind spot stated; a moderator is refused.

const EVIDENCE_DIR = "./test-results/uptime";
function evidencePath(name: string) {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  return `${EVIDENCE_DIR}/${name}`;
}

const now = Date.now();
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
const hourIso = (h: number) => { const d = new Date(now - h * 3_600_000); d.setUTCMinutes(0, 0, 0); return d.toISOString(); };
const window = (checks: number, okChecks: number, minutes: number) =>
  checks ? { checks, okChecks, uptimePct: Math.round((10000 * okChecks) / checks) / 100, coveragePct: Math.round(Math.min(1000, (1000 * checks) / minutes)) / 10 }
    : { checks: 0, okChecks: 0, uptimePct: null, coveragePct: 0 };

const PAYLOAD = {
  generatedAt: iso(5_000),
  targets: [
    { target: "api", label: "API", detail: "api.rorasocial.com/health: 200 and status ok", isTest: false, state: "up",
      last: { checkedAt: iso(20_000), ok: true, httpStatus: 200, latencyMs: 142, errorCode: null }, openIncident: null,
      uptime: { h24: window(1440, 1438, 1440), d7: window(1500, 1498, 10080), d30: window(1500, 1498, 43200) }, latency24h: { p50: 130, p95: 310 } },
    { target: "app", label: "Web app", detail: "app.rorasocial.com", isTest: false, state: "up",
      last: { checkedAt: iso(20_000), ok: true, httpStatus: 200, latencyMs: 88, errorCode: null }, openIncident: null,
      uptime: { h24: window(1440, 1440, 1440), d7: window(1500, 1500, 10080), d30: window(1500, 1500, 43200) }, latency24h: { p50: 80, p95: 120 } },
    { target: "site", label: "Website", detail: "rorasocial.com", isTest: false, state: "down",
      last: { checkedAt: iso(20_000), ok: false, httpStatus: 502, latencyMs: 60, errorCode: "http_502" },
      openIncident: { id: 9, startedAt: iso(140_000), openedAt: iso(80_000), lastError: "http_502", failedChecks: 3 },
      uptime: { h24: window(1440, 1437, 1440), d7: window(1500, 1497, 10080), d30: window(1500, 1497, 43200) }, latency24h: { p50: 90, p95: 140 } },
    { target: "admin", label: "Admin portal", detail: "served by the API at its concealed path", isTest: false, state: "unknown",
      last: null, openIncident: null, uptime: { h24: window(0, 0, 1440), d7: window(0, 0, 10080), d30: window(0, 0, 43200) }, latency24h: null },
    { target: "test-dryrun", label: "TEST target (test-dryrun)", detail: null, isTest: true, state: "up",
      last: { checkedAt: iso(3_600_000), ok: true, httpStatus: 200, latencyMs: 70, errorCode: null }, openIncident: null,
      uptime: { h24: window(3, 1, 1440), d7: window(3, 1, 10080), d30: window(3, 1, 43200) }, latency24h: null },
  ],
  hourly: Array.from({ length: 24 }, (_, h) => [
    { target: "api", hour: hourIso(h), checks: 60, okChecks: 60, avgMs: 120 + (h % 5) * 10, p95Ms: 300 },
    { target: "app", hour: hourIso(h), checks: 60, okChecks: 60, avgMs: 80, p95Ms: 110 },
    { target: "site", hour: hourIso(h), checks: 60, okChecks: h === 0 ? 57 : 60, avgMs: 90, p95Ms: 130 },
  ]).flat(),
  daily: [{ target: "api", day: new Date(now).toISOString().slice(0, 10), checks: 1440, okChecks: 1438, avgMs: 131 }],
  incidents: [
    { id: 9, target: "site", label: "Website", isTest: false, startedAt: iso(140_000), openedAt: iso(80_000), closedAt: null,
      firstError: "http_502", lastError: "http_502", failedChecks: 3, openAlertSentAt: iso(75_000), closeAlertSentAt: null },
    { id: 8, target: "test-dryrun", label: "TEST target (test-dryrun)", isTest: true, startedAt: iso(3_604_000), openedAt: iso(3_602_000),
      closedAt: iso(3_600_000), firstError: "connect_failed", lastError: "connect_failed", failedChecks: 2, openAlertSentAt: iso(3_601_000), closeAlertSentAt: null },
  ],
  checker: {
    blindSpot: "if the data VPS is down the checker cannot run; the API emails after 2 minutes without the database. If both are down at once, no alert is sent.",
    retentionDays: 90,
  },
};

function uptimeHandlers(reply: { status: number; body: any }) {
  return [
    async ({ path }: { path: string }) => {
      if (path === "/stream") return { status: 403, body: { error: "Forbidden" } };
      if (path === "/platform/uptime") return reply;
      return undefined;
    },
  ];
}

test("an admin sees the state per target, uptime windows, the chart and the incidents", async ({ page }) => {
  await installPortalMock(page, { session: buildSession("admin", ACTIONS.admin), customHandlers: uptimeHandlers({ status: 200, body: PAYLOAD }) });
  await gotoPortal(page, "/uptime");

  await expect(page.getByRole("heading", { name: "Uptime" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Uptime" })).toBeVisible();
  const now = page.locator("table.data-table").first();
  await expect(now.locator("tbody tr")).toHaveCount(4); // the TEST target is not a production target
  await expect(now.locator("tbody tr").nth(0)).toContainText("Up");
  await expect(now.locator("tbody tr").nth(0)).toContainText("142 ms");
  await expect(now.locator("tbody tr").nth(0)).toContainText("99.86 %");
  await expect(now.locator("tbody tr").nth(1)).toContainText("100 %");
  await expect(now.locator("tbody tr").nth(2)).toContainText("Down");
  await expect(now.locator("tbody tr").nth(2)).toContainText("http_502 (502)");
  await expect(now.locator("tbody tr").nth(3)).toContainText("No checks yet");
  // 1500 checks in 7 days is about 15 % of the window watched: said, not hidden.
  await expect(now.locator("tbody tr").nth(0)).toContainText("watched 14.9 %");
  await expect(page.getByText("1 open incident")).toBeVisible();

  const chart = page.locator("figure.timeseries");
  await expect(chart).toHaveCount(1);
  await expect(chart.locator("path.timeseries__line")).toHaveCount(3);
  await page.getByRole("button", { name: "30 d, by day" }).click();
  await expect(chart.locator("circle.timeseries__dot")).toHaveCount(1); // one measured day: a point, not a line
  await page.getByRole("button", { name: "24 h, by hour" }).click();

  const incidents = page.locator("table.data-table").nth(1);
  await expect(incidents.locator("tbody tr")).toHaveCount(2);
  await expect(incidents.locator("tbody tr").nth(0)).toContainText("Open");
  await expect(incidents.locator("tbody tr").nth(1)).toContainText("TEST");
  await expect(incidents.locator("tbody tr").nth(1)).toContainText("up: none (test)");
  await expect(page.getByText(/If both are down at once, no alert is sent\./)).toBeVisible();
  await page.screenshot({ path: evidencePath("uptime-admin.png"), fullPage: true });
});

test("a missing migration is named, not drawn as an empty page", async ({ page }) => {
  await installPortalMock(page, { session: buildSession("admin", ACTIONS.admin),
    customHandlers: uptimeHandlers({ status: 503, body: { error: "The uptime tables are not installed (migration 68).", code: "uptime_migration_missing" } }) });
  await gotoPortal(page, "/uptime");
  await expect(page.getByRole("alert")).toContainText("migration 68");
});

test("a moderator is refused and is not offered the destination", async ({ page }) => {
  await installPortalMock(page, { session: buildSession("mod", ACTIONS.mod), customHandlers: uptimeHandlers({ status: 200, body: PAYLOAD }) });
  await gotoPortal(page, "/uptime");
  await expect(page.getByRole("heading", { name: "Not authorized" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Uptime" })).toHaveCount(0);
});
