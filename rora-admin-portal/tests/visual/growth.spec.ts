import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { ACTIONS, buildSession, gotoPortal, installPortalMock } from "./helpers";

// PLATFORM GROWTH — the screen, against a mocked API.
//
// What is checked is the honesty rules the portal already enforces elsewhere:
// an unavailable number reads "unavailable" and never 0; "up from nothing" is
// not a percentage; a moderator is refused and told which tier would grant the
// screen; the sidebar offers Growth to an admin. And the two things this screen
// adds: the recent-signup list links to the account, and a migration that has
// not been applied is named rather than drawn as an empty chart.

const EVIDENCE_DIR = "./test-results/growth";

function evidencePath(name: string) {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  return `${EVIDENCE_DIR}/${name}`;
}

const TODAY = new Date().toISOString().slice(0, 10);

function day(offset: number) {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
}

function growthPayload(overrides: Record<string, any> = {}) {
  // The last three days are measured by the ledger; earlier days are
  // reconstruction only (ledger counts null, drawn as gaps).
  const series = Array.from({ length: 30 }, (_, i) => {
    const d = day(i - 29);
    const newUsers = i === 29 ? 1 : i % 9 === 0 ? 2 : 0;
    const measured = i >= 27;
    return {
      day: d, recorded: true, newUsers, totalUsers: 33 + Math.floor(i / 9) * 2 + (i === 29 ? 1 : 0),
      measured, registrations: measured ? (i === 29 ? 2 : 0) : null, deletions: measured ? (i === 29 ? 1 : 0) : null,
    };
  });
  return {
    range: { from: day(-29), to: TODAY, days: 30 },
    series,
    period: { days: 30, newInRange: 7, totalAtStart: 33, totalAtEnd: 40, measuredDays: 3, registrationsInRange: 2, deletionsInRange: 1 },
    baseline: { day: day(-2), startedAt: `${day(-2)}T17:00:00.000Z`, openingTotal: 39, note: "reliable from here" },
    summary: {
      totalAccounts: 40, newToday: 1, newYesterday: 0,
      new7d: 3, prev7d: 2, change7d: 0.5,
      new30d: 7, prev30d: 0, change30d: null,
      firstSignupAt: "2026-03-25T01:09:44.412Z", lastSignupAt: `${TODAY}T17:59:00.000Z`,
      pendingDeletion: 0,
    },
    active: { online15m: 2, active24h: 2, active7d: 3, active30d: 3, withSession: 3, liveSessions: 85, windowDays: 30 },
    channels: [
      { key: "password", label: "Email & password", value: 29 },
      { key: "discord", label: "Discord", value: 7 },
      { key: "unknown", label: "Not recorded", value: 4 },
    ],
    takenAt: new Date().toISOString(),
    utcDay: TODAY,
    availability: { source: "accounts", computedOnRead: true, cadence: "on_read", liveTopic: "growth", activityIsEstimate: true, note: "Counts computed when the page loads." },
    ...overrides,
  };
}

const RECENT = {
  recent: [
    { id: 40, username: "newest_person", createdAt: `${TODAY}T17:59:00.000Z`, channel: "password" },
    { id: 39, username: "second_newest", createdAt: "2026-06-17T22:22:47.732Z", channel: "discord" },
  ],
  takenAt: new Date().toISOString(),
  identifiable: true,
};

/** A figure by its exact label, so "Last 7 days" cannot also match a hint that mentions 7 days. */
function figure(page: any, label: string) {
  return page.locator(".audience-figure", { has: page.locator(".audience-figure__label", { hasText: new RegExp(`^${label}$`) }) });
}

function growthHandlers(payload: Record<string, any> | { status: number; body: any }) {
  return [
    async ({ path }: { path: string }) => {
      // The live stream is out of scope here; a 403 stops the client retrying.
      if (path === "/stream") return { status: 403, body: { error: "Forbidden" } };
      if (path === "/platform/growth/recent") return { status: 200, body: RECENT };
      if (path === "/platform/growth") {
        return "status" in payload && "body" in payload ? payload : { status: 200, body: payload };
      }
      return undefined;
    },
  ];
}

test("an admin sees the growth figures, the charts and the recent signups", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
    customHandlers: growthHandlers(growthPayload()),
  });
  await gotoPortal(page, "/growth");

  await expect(page.getByRole("heading", { name: "Platform Growth" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Growth" })).toBeVisible();

  await expect(figure(page, "Total accounts").locator(".audience-figure__value")).toHaveText("40");
  await expect(figure(page, "New today").locator(".audience-figure__value")).toHaveText("1");
  await expect(figure(page, "Online now").locator(".audience-figure__value")).toHaveText("2");

  // +50% against a real previous period; "up from nothing" is worded, not +Infinity%.
  await expect(figure(page, "Last 7 days")).toContainText("+50% vs previous 7 days (2)");
  const month = figure(page, "Last 30 days");
  await expect(month).toContainText("0 in the previous 30 days");
  await expect(month).not.toContainText("Infinity");
  await expect(month).not.toContainText("NaN");

  await expect(page.locator("figure.timeseries")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "@newest_person" })).toHaveAttribute("href", /\/users\/40$/);
  await expect(page.getByRole("list", { name: "Most recent signups" }).locator("li")).toHaveCount(2);
  // Ledger and reconstruction are named apart, the baseline is dated, and the
  // unmeasured days before it are drawn as a gap rather than zeros.
  await expect(page.getByText("2 registered · 1 deleted · 3 of 30 days measured")).toBeVisible();
  await expect(page.getByText(/Measured from/)).toContainText("39 accounts existed");
  // Both lines are drawn; the ledger line simply starts at the baseline. No
  // day is shaded as a gap, because the reconstruction covers every day.
  await expect(page.locator("figure.timeseries").first().locator("path.timeseries__line")).toHaveCount(2);
  await expect(page.locator("figure.timeseries").first().locator("rect.timeseries__gap")).toHaveCount(0);
  await expect(page.getByText(/estimate ·/)).toBeVisible();

  await page.screenshot({ path: evidencePath("growth-admin.png"), fullPage: true });
});

test("an unavailable figure says so and is never drawn as 0", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
    customHandlers: growthHandlers(growthPayload({
      summary: { totalAccounts: 40, newToday: null, newYesterday: null, new7d: null, prev7d: null, change7d: null, new30d: 7, prev30d: 0, change30d: null, firstSignupAt: null, lastSignupAt: null, pendingDeletion: null },
      active: { online15m: null, active24h: null, active7d: null, active30d: null, withSession: null, liveSessions: null, windowDays: 30 },
    })),
  });
  await gotoPortal(page, "/growth");

  await expect(figure(page, "New today").locator(".audience-figure__value")).toHaveText("unavailable");
  await expect(figure(page, "Online now").locator(".audience-figure__value")).toHaveText("unavailable");
  // New today, last 7 days, and the four activity windows are unknown; the two
  // known figures (total, last 30 days) keep their numbers.
  await expect(page.locator(".audience-figure--unknown")).toHaveCount(6);
  await expect(figure(page, "Total accounts").locator(".audience-figure__value")).toHaveText("40");
  await expect(figure(page, "Last 30 days").locator(".audience-figure__value")).toHaveText("7");
});

test("a migration that has not been applied is named, not drawn as an empty chart", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
    customHandlers: growthHandlers({ status: 503, body: { error: "The growth function platform_growth_summary_v1 does not exist yet. Apply scripts/sql/2026-09-12_platform_growth.sql.", code: "growth_migration_missing" } }),
  });
  await gotoPortal(page, "/growth");

  await expect(page.getByRole("alert")).toContainText("have not been created in the database yet");
  await expect(page.getByRole("alert")).toContainText("applyPlatformGrowth.mjs apply");
  await expect(page.locator("figure.timeseries")).toHaveCount(0);
  await page.screenshot({ path: evidencePath("growth-migration-missing.png"), fullPage: true });
});

test("an operator without account access sees the counts and no handles", async ({ page }) => {
  const actions = ACTIONS.admin.filter((action) => action !== "view_user_history");
  let recentRequested = false;
  await installPortalMock(page, {
    session: buildSession("admin", actions),
    customHandlers: [
      async ({ path }: { path: string }) => {
        if (path === "/platform/growth/recent") { recentRequested = true; return { status: 403, body: { error: "Forbidden" } }; }
        return undefined;
      },
      ...growthHandlers(growthPayload()),
    ],
  });
  await gotoPortal(page, "/growth");
  await expect(figure(page, "Total accounts").locator(".audience-figure__value")).toHaveText("40");
  await expect(page.getByText("Account handles need the same access as the Users screen.")).toBeVisible();
  await expect(page.getByRole("link", { name: "@newest_person" })).toHaveCount(0);
  expect(recentRequested).toBe(false);
});

test("a moderator is refused, is told Admin would grant it, and is not offered the destination", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("mod", ACTIONS.mod),
    customHandlers: growthHandlers(growthPayload()),
  });
  await gotoPortal(page, "/growth");

  await expect(page.getByRole("heading", { name: "Not authorized" })).toBeVisible();
  await expect(page.getByText(/needs .*Admin.* access/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Growth" })).toHaveCount(0);
  await page.screenshot({ path: evidencePath("growth-mod-refused.png"), fullPage: true });
});
