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
    // USE — the nightly record. One day in the middle was never written, to
    // prove a missed night is drawn as a gap and not as nobody using Rora.
    use: usePayload(),
    useUnavailable: null,
    verseSeries: Array.from({ length: 30 }, (_, i) => ({
      day: day(i - 29), newVerses: i === 29 ? 2 : i % 7 === 0 ? 3 : 0,
      totalVerses: 60 + Math.floor(i / 7) * 3 + (i === 29 ? 2 : 0),
    })),
    takenAt: new Date().toISOString(),
    utcDay: TODAY,
    availability: {
      source: "accounts", computedOnRead: true, cadence: "on_read", liveTopic: "growth", activityIsEstimate: true,
      note: "Counts computed when the page loads.",
      useNote: "Use is counted once a day and kept as plain totals — how many accounts were active, never which.",
    },
    ...overrides,
  };
}

const UNRECORDED_DAY_INDEX = 12;

function usePayload(overrides: Record<string, any> = {}) {
  const daily = Array.from({ length: 30 }, (_, i) => {
    const d = day(i - 29);
    if (i === UNRECORDED_DAY_INDEX) {
      return {
        day: d, recorded: false, activeAccounts: null, returningAccounts: null, newActiveAccounts: null,
        active7d: null, active30d: null, accountsTotal: null, inactiveAccounts: null, versesTotal: null,
        versesCreated: null, events: null, fromSessions: null, fromEvents: null, measuredAt: null,
      };
    }
    return {
      day: d, recorded: true,
      activeAccounts: 3 + (i % 4), returningAccounts: 2 + (i % 3), newActiveAccounts: i === 29 ? 1 : 0,
      active7d: 6, active30d: 9, accountsTotal: 40, inactiveAccounts: 31,
      versesTotal: 78, versesCreated: i % 7 === 0 ? 3 : 0, events: 40 + i * 3,
      fromSessions: 2, fromEvents: 3, measuredAt: `${d}T23:50:00.000Z`,
    };
  });
  return {
    today: {
      day: TODAY, activeAccounts: 6, returningAccounts: 5, newActiveAccounts: 1,
      active7d: 11, active30d: 14, accountsTotal: 40, inactiveAccounts: 26,
      versesTotal: 78, versesCreated: 2, events: 127, fromSessions: 3, fromEvents: 4, measuredAt: null,
    },
    daily,
    weekly: [
      { start: day(-28), end: day(-22), complete: true, signups: 1, versesCreated: 4, activeAccounts: 5, events: 300, daysMeasured: 7, daysInSpan: 7, partial: false, changeSignups: null, changeActive: null, changeVerses: null },
      { start: day(-21), end: day(-15), complete: true, signups: 2, versesCreated: 6, activeAccounts: 8, events: 420, daysMeasured: 7, daysInSpan: 7, partial: false, changeSignups: 1, changeActive: 0.6, changeVerses: 0.5 },
      { start: day(-14), end: day(-8), complete: true, signups: 1, versesCreated: 2, activeAccounts: 6, events: 380, daysMeasured: 6, daysInSpan: 7, partial: true, changeSignups: -0.5, changeActive: -0.25, changeVerses: -0.667 },
      { start: day(-7), end: TODAY, complete: false, signups: 3, versesCreated: 10, activeAccounts: 11, events: 500, daysMeasured: 8, daysInSpan: 8, partial: false, changeSignups: 2, changeActive: 0.833, changeVerses: 4 },
    ],
    monthly: [
      { start: day(-90), end: day(-61), complete: true, signups: 9, versesCreated: 4, activeAccounts: 7, events: 137, daysMeasured: 30, daysInSpan: 30, partial: false, changeSignups: null, changeActive: null, changeVerses: null },
      { start: day(-60), end: day(-31), complete: true, signups: 0, versesCreated: 41, activeAccounts: 2, events: 292, daysMeasured: 30, daysInSpan: 30, partial: false, changeSignups: null, changeActive: -0.714, changeVerses: 9.25 },
      { start: day(-30), end: TODAY, complete: false, signups: 7, versesCreated: 14, activeAccounts: 14, events: 2043, daysMeasured: 31, daysInSpan: 31, partial: false, changeSignups: null, changeActive: 6, changeVerses: -0.659 },
    ],
    verses: {
      total: 78, public: 14, owners: 4, newToday: 2, new7d: 10, prev7d: 4, change7d: 1.5,
      new30d: 22, prev30d: 34, change30d: -0.3529, firstAt: "2026-04-06T04:11:26.778Z", lastAt: `${TODAY}T17:00:00.000Z`,
    },
    rollup: { lastDay: day(-1), lastRunAt: `${day(-1)}T23:50:00.000Z`, firstDay: day(-190), daysStored: 190, missingDays: 0, healthy: true },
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

/** A chart by the heading above it, so an assertion cannot drift onto another one. */
function chart(page: any, heading: string) {
  return page.locator(".audience-chart", { has: page.getByRole("heading", { name: heading }) }).locator("figure.timeseries");
}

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

  await expect(page.locator("figure.timeseries")).toHaveCount(6);
  await expect(page.getByRole("link", { name: "@newest_person" })).toHaveAttribute("href", /\/users\/40$/);
  await expect(page.getByRole("list", { name: "Most recent signups" }).locator("li")).toHaveCount(2);
  // Ledger and reconstruction are named apart, the baseline is dated, and the
  // unmeasured days before it are drawn as a gap rather than zeros.
  await expect(page.getByText("2 registered · 1 deleted · 3 of 30 days measured")).toBeVisible();
  await expect(page.getByText(/Measured from/)).toContainText("39 accounts existed");
  // Both lines are drawn; the ledger line simply starts at the baseline. No
  // day is shaded as a gap, because the reconstruction covers every day.
  // Located by its heading: the screen draws six charts and the first one is
  // no longer this one.
  const registrations = chart(page, "Registrations per day");
  await expect(registrations.locator("path.timeseries__line")).toHaveCount(2);
  await expect(registrations.locator("rect.timeseries__gap")).toHaveCount(0);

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
  // New today, last 7 days and "Online now" are unknown. The other activity
  // figures now come from the daily record rather than the session estimate,
  // so they stay known — which is the point of having recorded them.
  await expect(page.locator(".audience-figure--unknown")).toHaveCount(3);
  await expect(figure(page, "Active today").locator(".audience-figure__value")).toHaveText("6");
  await expect(figure(page, "Total accounts").locator(".audience-figure__value")).toHaveText("40");
  await expect(figure(page, "Last 30 days").locator(".audience-figure__value")).toHaveText("7");
});

test("the daily record answers who is actually using Rora, and what is inactive", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
    customHandlers: growthHandlers(growthPayload()),
  });
  await gotoPortal(page, "/growth");

  await expect(figure(page, "Active today").locator(".audience-figure__value")).toHaveText("6");
  await expect(figure(page, "Coming back today").locator(".audience-figure__value")).toHaveText("5");
  await expect(figure(page, "Active this week").locator(".audience-figure__value")).toHaveText("11");
  await expect(figure(page, "Active this month").locator(".audience-figure__value")).toHaveText("14");
  await expect(figure(page, "Not active in 30 days").locator(".audience-figure__value")).toHaveText("26");
  // Distinct over the period: the week must never be the sum of its days.
  await expect(figure(page, "Coming back today")).toContainText("1 signed up and used it the same day");

  // A night the recorder missed is shaded as a gap, not drawn at zero.
  const daily = chart(page, "People using Rora each day");
  await expect(daily.locator("rect.timeseries__gap")).toHaveCount(1);
  await expect(daily.locator("path.timeseries__line")).toHaveCount(2);

  await expect(chart(page, "Traffic").locator("path.timeseries__line")).toHaveCount(1);
  await expect(page.getByText("127 recorded events today")).toBeVisible();
  await expect(page.getByText(/recorded daily · 190 days kept/)).toBeVisible();

  await page.screenshot({ path: evidencePath("growth-use.png"), fullPage: true });
  await daily.screenshot({ path: evidencePath("growth-use-chart.png") });
});

test("Verses are counted, and the weekly and monthly trend say which way it is going", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
    customHandlers: growthHandlers(growthPayload()),
  });
  await gotoPortal(page, "/growth");

  await expect(figure(page, "Verses in total").locator(".audience-figure__value")).toHaveText("78");
  await expect(figure(page, "Verses in total")).toContainText("14 public");
  await expect(figure(page, "Made today").locator(".audience-figure__value")).toHaveText("2");
  await expect(figure(page, "Made in 7 days")).toContainText("+150% vs previous 7 days (4)");
  await expect(figure(page, "Made in 30 days")).toContainText("-35% vs previous 30 days (34)");

  const weekly = page.getByRole("table", { name: /by week/i });
  await expect(weekly.locator("tbody tr")).toHaveCount(4);
  // The week that has not finished says so, and is never drawn as a fall.
  await expect(weekly.locator("tbody tr").last()).toContainText("so far");
  // A week the recorder did not see every day of is marked partial.
  await expect(weekly.locator("tbody tr").nth(2)).toContainText("partial");

  const monthly = page.getByRole("table", { name: /by month/i });
  await expect(monthly.locator("tbody tr")).toHaveCount(3);
  await expect(monthly.locator("tbody tr").last()).toContainText("so far");

  await expect(page.getByText(/not the sum of its days/)).toBeVisible();
  // The element, not the page: the portal shell scrolls internally, so a
  // full-page screenshot stops at the viewport and never shows the tables.
  await weekly.screenshot({ path: evidencePath("growth-trend-weekly.png") });
  await monthly.screenshot({ path: evidencePath("growth-trend-monthly.png") });
});

test("a recorder that stopped is named, and its figures are not passed off as current", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
    customHandlers: growthHandlers(growthPayload({
      use: usePayload({
        rollup: { lastDay: day(-4), lastRunAt: `${day(-4)}T23:50:00.000Z`, firstDay: day(-190), daysStored: 186, missingDays: 3, healthy: false },
      }),
    })),
  });
  await gotoPortal(page, "/growth");

  const warning = page.getByRole("alert").filter({ hasText: "nightly recorder is behind" });
  await expect(warning).toBeVisible();
  await expect(warning).toContainText("3 days are missing");
  await expect(warning).toContainText("rollup:growthDaily");
  await expect(page.getByText(/3 days not recorded — the nightly job has not run/)).toBeVisible();
});

test("the account half still draws when the activity migration has not been applied", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("admin", ACTIONS.admin),
    customHandlers: growthHandlers(growthPayload({
      use: null,
      verseSeries: [],
      useUnavailable: {
        code: "growth_migration_missing",
        reason: "The growth function platform_growth_activity_v1 does not exist yet. Apply scripts/sql/2026-09-20_platform_growth_activity.sql.",
      },
    })),
  });
  await gotoPortal(page, "/growth");

  // Named, not drawn as a platform nobody uses.
  const notice = page.getByRole("alert").filter({ hasText: "Use is not being recorded yet" });
  await expect(notice).toContainText("2026-09-20_platform_growth_activity.sql");
  await expect(notice).toContainText("applyGrowthActivity.mjs apply");

  // The half that does not depend on it is unaffected, and the activity
  // figures fall back to the session estimate rather than vanishing.
  await expect(figure(page, "Total accounts").locator(".audience-figure__value")).toHaveText("40");
  await expect(figure(page, "Active today").locator(".audience-figure__value")).toHaveText("2");
  await expect(figure(page, "Coming back today").locator(".audience-figure__value")).toHaveText("unavailable");
  await expect(page.getByText(/estimate ·/)).toBeVisible();
  await expect(page.locator("figure.timeseries")).toHaveCount(2);
  await expect(page.getByRole("table", { name: /by week/i })).toHaveCount(0);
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
