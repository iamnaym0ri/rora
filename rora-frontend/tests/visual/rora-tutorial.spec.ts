import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

// The Rora Main tutorial (src/main/tutorial/) end to end against the shared
// mocked API. GET/PATCH /rora/main/onboarding are mocked here; every PATCH
// body is recorded so the run-tagged lifecycle can be asserted, not assumed.
//
// Set TUTORIAL_SHOTS_DIR to also save a screenshot per step for review.

type OnboardingMock = {
  tutorial?: Record<string, unknown>;
  checklist?: Record<string, unknown>;
  tasks?: Record<string, { done: boolean | null }>;
};

const SHOTS_DIR = process.env.TUTORIAL_SHOTS_DIR || "";

const OPEN_TASKS = {
  "join-verse": { done: false },
  "create-verse": { done: false },
  "add-friend": { done: false },
  "invite-to-verse": { done: false },
  "setup-profile": { done: false },
};

async function mockOnboarding(page: Page, mock: OnboardingMock) {
  const reports: Array<Record<string, unknown>> = [];
  await page.route("**/rora/main/onboarding*", async (route) => {
    const method = route.request().method().toUpperCase();
    if (method === "PATCH") {
      reports.push(route.request().postDataJSON());
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        version: 1,
        tutorial: { status: "unseen", runId: null, stepId: null, eligible: true, version: 1, ...(mock.tutorial || {}) },
        checklist: { dismissed: false, ...(mock.checklist || {}) },
        tasks: mock.tasks || OPEN_TASKS,
      }),
    });
  });
  return reports;
}

// A real self profile, so the Profile beat can spotlight the row that counts
// subaccounts, Verses and Verse posts (the shared mock's resolver has no user).
async function mockOwnProfile(page: Page) {
  const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  const profile = {
    core: { userId: 1001, username: "visual_user", name: "Visual User", bio: "", profilePicture: pixel, profileVisibility: "public" },
    banner: { bannerPicture: null, backgroundImage: null },
    presence: { status: "online", lastActiveAt: "2026-09-18T10:00:00.000Z" },
    viewerRelation: "self",
    friends: { totalCount: 0, friends: [] },
    publicCounts: { subaccountCount: 1, joinedVerseCount: 1, contentCount: 0 },
    subaccounts: [],
    content: { items: [], hasMore: false, nextCursor: null },
    savedContent: { items: [], hasMore: false, nextCursor: null },
    activity: {},
  };
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: 1001, canonicalUsername: "visual_user", isPrivate: false }) });
    }
    if (path.endsWith("/activity")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(profile) });
  });
}

async function shot(page: Page, name: string) {
  if (!SHOTS_DIR) return;
  await page.screenshot({ path: `${SHOTS_DIR}/${name}.png` });
}

const card = (page: Page) => page.locator(".rora-tour-card");

async function waitForStep(page: Page, stepId: string) {
  await expect(page.locator(`.rora-tour[data-tour-step="${stepId}"][data-tour-phase="ready"]`)).toBeVisible({ timeout: 15000 });
  await expect(card(page)).toHaveAttribute("data-ready", "true");
  // Let the glide settle before measuring or capturing.
  await page.waitForTimeout(520);
}

async function holeRect(page: Page) {
  return page.locator(".rora-tour__hole").evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  });
}

async function anchorRect(page: Page, name: string) {
  return page.locator(`[data-tutorial-anchor="${name}"]:visible`).first().evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  });
}

function expectHoleFrames(hole: { left: number; top: number; width: number; height: number }, target: { left: number; top: number; width: number; height: number }) {
  // The light traces its target: the same box a few pixels out (the distance
  // Rora's focus rings keep), never a loose frame around it.
  expect(hole.left).toBeLessThanOrEqual(target.left + 1);
  expect(hole.top).toBeLessThanOrEqual(target.top + 1);
  expect(hole.left + hole.width).toBeGreaterThanOrEqual(target.left + target.width - 1);
  expect(hole.top + hole.height).toBeGreaterThanOrEqual(target.top + target.height - 1);
  expect(hole.width).toBeLessThanOrEqual(target.width + 8);
  expect(hole.height).toBeLessThanOrEqual(target.height + 8);
}

// The highlight is ONE line with a glow behind it: three shadow layers on one
// element (line, glow, dim) and nothing stacked on top of it.
async function expectSingleHighlight(page: Page) {
  const hole = page.locator(".rora-tour__hole");
  const info = await hole.evaluate((node) => {
    const style = getComputedStyle(node);
    const after = getComputedStyle(node, "::after");
    const before = getComputedStyle(node, "::before");
    // Split the shadow list on the commas that are not inside rgb(…).
    const layers = style.boxShadow.split(/,(?![^(]*\))/).map((layer) => layer.trim());
    return {
      layers,
      pseudo: [after.content, before.content],
      radius: style.borderTopLeftRadius,
    };
  });
  expect(info.layers).toHaveLength(3);
  expect(info.layers[0]).toContain("inset");
  expect(info.pseudo.every((content) => content === "none" || content === "normal")).toBe(true);
  return info;
}

test.describe("rora tutorial", () => {
  test("Rora opens in the Verse Hub, not the feed", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page).toHaveURL(/\/main\/verses$/);
    await page.goto("/main");
    await expect(page).toHaveURL(/\/main\/verses$/);
  });

  test("an unknown onboarding answer never opens the tour", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page); // its catch-all answers GET /onboarding with {}
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await page.waitForTimeout(800);
    await expect(page.locator(".rora-tour")).toHaveCount(0);
    await expect(page.locator(".rora-checklist")).toHaveCount(0);
  });

  test("an existing account (not eligible) is never ambushed", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, { tutorial: { eligible: false } });
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await page.waitForTimeout(800);
    await expect(page.locator(".rora-tour")).toHaveCount(0);
  });

  test("desktop: the whole story, from the heart of Rora to the first steps", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    // A hub with Verses in it: the story's first illustration is a real one.
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
    await mockOwnProfile(page);
    const reports = await mockOnboarding(page, {});

    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page).toHaveURL(/\/main\/verses$/);

    const welcome = page.getByRole("dialog", { name: "Find your people. Make yourself at home." });
    await expect(welcome).toBeVisible({ timeout: 15000 });
    await waitForStep(page, "welcome");
    await shot(page, "desktop-01-welcome");
    const historyBefore = await page.evaluate(() => window.history.length);

    // The welcome carries Rora's own logo file, not a drawing of it.
    const logo = welcome.locator(".rora-tour-logo img");
    await expect(logo).toBeVisible();
    expect(await logo.evaluate((node: HTMLImageElement) => node.naturalWidth > 0 && /RoraSM/.test(node.src))).toBe(true);
    // Titles stand out by their face (the landing's Cormorant), never by weight.
    const titleStyle = await welcome.locator(".rora-tour-card__title").evaluate((node) => {
      const style = getComputedStyle(node);
      return { family: style.fontFamily, weight: Number(style.fontWeight) };
    });
    expect(titleStyle.family).toContain("Cormorant");
    expect(titleStyle.weight).toBeLessThanOrEqual(500);

    await page.getByRole("button", { name: "Show me around" }).click();
    await waitForStep(page, "what-is-a-verse");
    // The illustration is the product: a real Verse card is lit.
    await expect(page.getByRole("heading", { name: "This is a Verse" })).toBeVisible();
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "verse-card");
    expectHoleFrames(await holeRect(page), await anchorRect(page, "verse-card"));
    const traced = await expectSingleHighlight(page);
    const cardRadius = await page.locator('[data-tutorial-anchor="verse-card"]:visible').first().evaluate((node) => parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0);
    // The light takes the card's own corners (plus the few pixels it stands out).
    expect(Math.abs(parseFloat(traced.radius) - (cardRadius + 3))).toBeLessThanOrEqual(1.5);
    await expect(page.locator(".rora-tour svg:not(.lucide)")).toHaveCount(0);
    await shot(page, "desktop-02-what-is-a-verse");

    const next = page.getByRole("button", { name: "Next", exact: true });
    await next.click();
    await waitForStep(page, "why-verses");
    await shot(page, "desktop-03-why-verses");

    await next.click();
    await waitForStep(page, "verse-hub");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "nav-verses");
    expectHoleFrames(await holeRect(page), await anchorRect(page, "nav-verses"));
    await shot(page, "desktop-04-verse-hub");

    await next.click();
    await waitForStep(page, "your-verses");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "verse-hub-tabs");
    expectHoleFrames(await holeRect(page), await anchorRect(page, "verse-hub-tabs"));
    await shot(page, "desktop-05-your-verses");

    await next.click();
    await waitForStep(page, "library");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "verse-hub-library");
    expectHoleFrames(await holeRect(page), await anchorRect(page, "verse-hub-library"));
    await shot(page, "desktop-06-library");

    await next.click();
    await waitForStep(page, "make-a-verse");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "verse-hub-create");
    await shot(page, "desktop-07-make-a-verse");

    // Back goes back, and the card keeps up.
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await waitForStep(page, "library");
    await next.click();
    await waitForStep(page, "make-a-verse");

    await next.click();
    await waitForStep(page, "a-profile-for-each-place");
    // An idea is told in words: a centred card, nothing lit, nothing drawn.
    await expect(page.locator(".rora-tour")).toHaveClass(/is-centered/);
    await expect(page.getByRole("heading", { name: "One account, a profile per Verse" })).toBeVisible();
    // The idea is pinned to something the reader already uses.
    await expect(page.locator(".rora-tour-card__body")).toContainText("nickname on each Discord server");
    await expect(page.locator(".rora-tour-card img, .rora-tour-card svg:not(.lucide)")).toHaveCount(0);
    await shot(page, "desktop-08-subaccounts");

    await next.click();
    await expect(page).toHaveURL(/\/main\/feed$/, { timeout: 15000 });
    await waitForStep(page, "feed");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "feed-stream");
    await shot(page, "desktop-09-feed");

    await next.click();
    await expect(page).toHaveURL(/\/profile\/visual_user/, { timeout: 15000 });
    await waitForStep(page, "profile");
    // The shell remounted (Main → /profile/:username); the tour carried on.
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "profile-identity");
    await expect(page.locator('[data-tutorial-anchor="profile-identity"]')).toContainText("Subaccounts");
    await shot(page, "desktop-10-profile");

    await next.click();
    await expect(page).toHaveURL(/\/main\/overview$/, { timeout: 15000 });
    await waitForStep(page, "overview");
    // Overview is lit whole — its cards AND the panel beside them — never sliced.
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "overview-page");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-fit", "over");
    const overviewHole = await holeRect(page);
    for (const part of [".main-cockpit-orbit", ".main-cockpit-detail", ".main-overview-top-row"]) {
      const box = await page.locator(part).first().evaluate((node) => {
        const rect = node.getBoundingClientRect();
        return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
      });
      expect(box.left, `${part} left`).toBeGreaterThanOrEqual(overviewHole.left - 1);
      expect(box.top, `${part} top`).toBeGreaterThanOrEqual(overviewHole.top - 1);
      expect(box.right, `${part} right`).toBeLessThanOrEqual(overviewHole.left + overviewHole.width + 1);
      expect(box.bottom, `${part} bottom`).toBeLessThanOrEqual(overviewHole.top + overviewHole.height + 1);
    }
    await shot(page, "desktop-11-overview");

    await next.click();
    await expect(page).toHaveURL(/\/main\/messages$/, { timeout: 15000 });
    await waitForStep(page, "messages");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "messages-list");
    await shot(page, "desktop-12-messages");

    await next.click();
    await expect(page).toHaveURL(/\/main\/verses$/, { timeout: 15000 });
    await waitForStep(page, "finale");
    // The logo closes the story it opened.
    await expect(page.locator(".rora-tour-card.is-finale .rora-tour-logo img")).toBeVisible();
    await shot(page, "desktop-13-finale");

    // Five sections visited, and not one history entry added: Back after the
    // tour leads out of Rora's front door, not through the tour's route.
    expect(await page.evaluate(() => window.history.length)).toBe(historyBefore);

    await page.getByRole("button", { name: "Show my first steps" }).click();
    await expect(page.locator(".rora-tour")).toHaveCount(0);
    const panel = page.locator(".rora-checklist-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Your first steps" })).toBeVisible();
    await expect(panel.locator(".rora-checklist-task")).toHaveCount(5);
    await expect(panel.locator('[data-task="invite-to-verse"]')).toHaveAttribute("data-state", "blocked");
    await page.waitForTimeout(400);
    await shot(page, "desktop-14-checklist");

    // Every report belongs to one run, which starts, steps, and completes.
    await expect.poll(() => reports.some((body) => body.action === "complete")).toBe(true);
    const runIds = new Set(reports.filter((body) => body.runId).map((body) => body.runId));
    expect(runIds.size).toBe(1);
    expect(reports[0]).toMatchObject({ action: "start", stepId: "what-is-a-verse" });
    expect(reports.filter((body) => body.action === "step").map((body) => body.stepId)).toContain("messages");
    expect(reports.at(-1)).toMatchObject({ action: "complete" });

    // The panel folds into its pill and back.
    await panel.getByRole("button", { name: "Minimise your first steps" }).click();
    const pill = page.locator(".rora-checklist-pill");
    await expect(pill).toBeVisible();
    await expect(pill).toContainText("0/5");
    await pill.click();
    await expect(panel).toBeVisible();
  });

  test("an empty hub: the Verse step says it in words, at once, instead of lighting nothing", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, {});
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await waitForStep(page, "welcome");
    await expect(page.locator('[data-tutorial-anchor="verse-hub-empty"]')).toBeVisible();
    const started = Date.now();
    await page.getByRole("button", { name: "Show me around" }).click();
    await waitForStep(page, "what-is-a-verse");
    // No 3-second wait for a card that the empty state says is not coming.
    expect(Date.now() - started).toBeLessThan(2500);
    await expect(page.locator(".rora-tour")).toHaveClass(/is-centered/);
    await expect(page.getByRole("heading", { name: "It all happens in Verses" })).toBeVisible();
    await shot(page, "desktop-02b-empty-hub");
  });

  test("skipping from the welcome card goes straight to the first steps", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    const reports = await mockOnboarding(page, {});
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await waitForStep(page, "welcome");
    await page.getByRole("button", { name: "Skip for now" }).click();
    await expect(page.locator(".rora-tour")).toHaveCount(0);
    await expect(page.locator(".rora-checklist-panel")).toBeVisible();
    await expect.poll(() => reports.map((body) => body.action)).toEqual(["skip"]);
  });

  test("Escape leaves the tour mid-way", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    const reports = await mockOnboarding(page, {});
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await waitForStep(page, "welcome");
    await page.getByRole("button", { name: "Show me around" }).click();
    await waitForStep(page, "what-is-a-verse");
    await page.keyboard.press("Escape");
    await expect(page.locator(".rora-tour")).toHaveCount(0);
    await expect.poll(() => reports.map((body) => body.action)).toEqual(["start", "skip"]);
  });

  test("a tour left part-way offers to pick up where it stopped", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    const reports = await mockOnboarding(page, { tutorial: { status: "active", stepId: "overview", runId: "run-resume01" } });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page.getByRole("dialog", { name: "Welcome back" })).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "Continue the tour" }).click();
    await expect(page).toHaveURL(/\/main\/overview$/, { timeout: 15000 });
    await waitForStep(page, "overview");
    expect(reports[0]).toEqual({ action: "step", runId: "run-resume01", stepId: "overview" });
  });

  test("a tour offered afresh opens even on a device that answered it before", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, { tutorial: { eligible: true, offeredAt: "2026-09-19T12:00:00.000Z" } });
    // What the first builds remembered after an answer: no time, so older than any offer.
    await page.addInitScript(() => window.localStorage.setItem("rora.tutorial.answered.1001", "1"));
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await waitForStep(page, "welcome");
  });

  test("an answer given after the offer still keeps the welcome closed", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, { tutorial: { eligible: true, offeredAt: "2026-09-19T12:00:00.000Z" } });
    // Answered on this device after the offer; the server has not heard yet.
    await page.addInitScript(() => window.localStorage.setItem(
      "rora.tutorial.answered.1001",
      String(Date.parse("2026-09-19T12:05:00.000Z")),
    ));
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await page.waitForTimeout(1500);
    await expect(page.locator(".rora-tour")).toHaveCount(0);
  });

  test("a phone on its side: the welcome fits with its logo; Welcome back is words only", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, {});
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await waitForStep(page, "welcome");
    await expect(page.locator(".rora-tour")).toHaveClass(/is-compact/);
    // The whole lockup shows inside its band, and the card inside the screen.
    const fit = await page.evaluate(() => {
      const band = document.querySelector(".rora-tour-logo")!.getBoundingClientRect();
      const card = document.querySelector(".rora-tour-card")!.getBoundingClientRect();
      const main = document.querySelector(".rora-tour-card__main") as HTMLElement;
      return { band: band.height, cardTop: card.top, cardBottom: card.bottom, scrolls: main.scrollHeight > main.clientHeight + 1, viewport: window.innerHeight };
    });
    // The lockup is 29% of the file's height and the file is drawn at 190% of the band: 55% of it.
    expect(fit.band).toBeGreaterThanOrEqual(90);
    expect(fit.cardTop).toBeGreaterThanOrEqual(0);
    expect(fit.cardBottom).toBeLessThanOrEqual(fit.viewport);
    expect(fit.scrolls).toBe(false);
    await context.close();

    const resumed = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const again = await resumed.newPage();
    await mockAuthenticatedApi(again);
    await mockOnboarding(again, { tutorial: { status: "active", stepId: "feed", runId: "run-resume02" } });
    await again.goto("/main/verses");
    await waitForAppReady(again, ".main-shell-root");
    await expect(again.getByRole("dialog", { name: "Welcome back" })).toBeVisible({ timeout: 15000 });
    await expect(again.locator(".rora-tour-card")).not.toHaveClass(/has-art/);
    await expect(again.locator(".rora-tour-logo")).toHaveCount(0);
    await resumed.close();
  });

  test("first steps: a hint points at the people search, then hands it over", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, { tutorial: { status: "skipped", eligible: false } });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    const pill = page.locator(".rora-checklist-pill");
    await expect(pill).toBeVisible({ timeout: 15000 });
    await pill.click();
    await page.locator('[data-task="add-friend"]').getByRole("button", { name: "Find people" }).click();
    await expect(page).toHaveURL(/\/main\/feed$/, { timeout: 15000 });
    await waitForStep(page, "hint-find-people");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "main-search");
    await shot(page, "desktop-15-hint-find-people");
    await page.getByRole("button", { name: "Start searching" }).click();
    await expect(page.locator(".rora-tour")).toHaveCount(0);
    await expect(page.locator(".main-top-search input")).toBeFocused();
  });

  test("first steps: Create a Verse opens Verse Studio from anywhere", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, { tutorial: { status: "completed", eligible: false } });
    await page.goto("/main/feed");
    await waitForAppReady(page, ".main-shell-root");
    await page.locator(".rora-checklist-pill").click();
    await page.locator('[data-task="create-verse"]').getByRole("button", { name: "Create a Verse" }).click();
    await expect(page).toHaveURL(/\/main\/verses$/, { timeout: 15000 });
    await expect(page.locator(".vc-root")).toBeVisible({ timeout: 15000 });
  });

  test("a finished list says so", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, {
      tutorial: { status: "completed", eligible: false },
      tasks: Object.fromEntries(Object.keys(OPEN_TASKS).map((key) => [key, { done: true }])),
    });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await page.locator(".rora-checklist-pill").click();
    await expect(page.getByText("You are all set.")).toBeVisible();
    await expect(page.locator('.rora-checklist-task[data-state="done"]')).toHaveCount(5);
    await shot(page, "desktop-16-all-done");
  });

  test("Report a bug from the Verse Hub starts on Rora Main; a Verse's preview still starts on that Verse", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
    await page.route("**/verses/preview/aesthetics", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verse: { verse_id: 501, slug: "aesthetics", name: "Aesthetics Verse", template_key: "aesthetics", is_predefined: true },
        showcase: { title: "Aesthetics Verse", tagline: "Curate your visual identity", description: "A visual-first lane.", stats: [] },
        viewer: { authenticated: true, cta: "enter" },
      }),
    }));

    const reportOrigin = async () => {
      await page.locator(".main-support-rail__handle").click();
      await page.locator(".main-support-rail__menu.is-open").getByRole("button", { name: "Report a bug" }).click();
      const picker = page.getByRole("radiogroup", { name: "Support surface" });
      await expect(picker).toBeVisible();
      const pressed = await picker.locator('button[aria-pressed="true"]').innerText();
      await page.getByRole("button", { name: "Close modal" }).click();
      await expect(picker).toBeHidden();
      return pressed.trim();
    };

    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page).toHaveURL(/\/main\/verses$/);
    expect(await reportOrigin()).toBe("Rora Main");

    await page.goto("/main/aesthetics/preview");
    await waitForAppReady(page, ".main-shell-root");
    expect(await reportOrigin()).toBe("Verse");
  });

  test("light theme: the card, the hint and the list follow the theme; the scrim stays dark", async ({ page }) => {
    await page.addInitScript(() => {
      try { window.localStorage.setItem("rora.theme", "light"); } catch { /* ignore */ }
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, {});
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page.locator("html")).toHaveAttribute("data-rora-theme", "light");
    await waitForStep(page, "welcome");
    await shot(page, "light-01-welcome");
    await page.getByRole("button", { name: "Show me around" }).click();
    await waitForStep(page, "what-is-a-verse");
    const next = page.getByRole("button", { name: "Next", exact: true });
    await next.click();
    await waitForStep(page, "why-verses");
    await next.click();
    await waitForStep(page, "verse-hub");
    await next.click();
    await waitForStep(page, "your-verses");
    await next.click();
    await waitForStep(page, "library");
    await shot(page, "light-02-library");

    const colors = await page.evaluate(() => {
      const cardNode = document.querySelector(".rora-tour-card");
      const title = document.querySelector(".rora-tour-card__title");
      return {
        card: cardNode ? getComputedStyle(cardNode).backgroundColor : "",
        title: title ? getComputedStyle(title).color : "",
      };
    });
    // A light surface with dark ink, not a dark card pasted onto a light app.
    const channels = (value: string) => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    expect(Math.min(...channels(colors.card))).toBeGreaterThan(200);
    expect(Math.max(...channels(colors.title))).toBeLessThan(80);

    await page.keyboard.press("Escape");
    await expect(page.locator(".rora-checklist-panel")).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, "light-03-checklist");
  });

  test("tablet: the tour runs on the touch layout", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, {});
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await waitForStep(page, "welcome");
    await page.getByRole("button", { name: "Show me around" }).tap();
    await waitForStep(page, "what-is-a-verse");
    const next = page.getByRole("button", { name: "Next", exact: true });
    for (const stepId of ["why-verses", "verse-hub", "your-verses", "library", "make-a-verse"]) {
      await next.tap();
      await waitForStep(page, stepId);
    }
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "verse-hub-create");
    await shot(page, "tablet-01-make-a-verse");
    await next.tap();
    await waitForStep(page, "a-profile-for-each-place");
    await next.tap();
    await expect(page).toHaveURL(/\/main\/feed$/, { timeout: 15000 });
    await waitForStep(page, "feed");
    await shot(page, "tablet-02-feed");
    await context.close();
  });

  test("phone: the card docks away from what it points at", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, {});
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root.is-phone");
    await waitForStep(page, "welcome");
    await shot(page, "phone-01-welcome");
    await page.getByRole("button", { name: "Show me around" }).click();
    await waitForStep(page, "what-is-a-verse");
    await shot(page, "phone-02-what-is-a-verse");

    const next = page.getByRole("button", { name: "Next", exact: true });
    await next.click();
    await waitForStep(page, "why-verses");
    await next.click();
    await waitForStep(page, "verse-hub");
    // The star sits in the dock at the bottom, so the card docks at the top.
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "nav-verses");
    await expect(card(page)).toHaveAttribute("data-placement", "dock-top");
    await shot(page, "phone-03-verse-hub");

    await next.click();
    await waitForStep(page, "your-verses");
    await next.click();
    await waitForStep(page, "library");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "verse-hub-library");
    await shot(page, "phone-04-library");

    // The card never covers the thing it describes.
    const hole = await holeRect(page);
    const box = await card(page).evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom };
    });
    const overlaps = box.top < hole.top + hole.height && box.bottom > hole.top;
    expect(overlaps).toBe(false);

    await page.getByRole("button", { name: "Skip the tour" }).click();
    await expect(page.locator(".rora-tour")).toHaveCount(0);
    // Open, the list is the shared phone sheet (portaled to the shell root).
    const sheet = page.locator(".rora-checklist-sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText("Your first steps");
    await expect(sheet.locator(".rora-checklist-task")).toHaveCount(5);
    await page.waitForTimeout(500);
    await shot(page, "phone-05-checklist-sheet");

    // Closed, it folds into a pill above the dock.
    await sheet.getByRole("button", { name: /close/i }).first().click();
    const pill = page.locator(".rora-checklist.is-phone .rora-checklist-pill");
    await expect(pill).toBeVisible();
    const pillBox = await pill.boundingBox();
    const dockBox = await page.locator(".main-mobile-dock .main-bottom-dock-inner").boundingBox();
    expect(pillBox && dockBox && pillBox.y + pillBox.height <= dockBox.y).toBeTruthy();
    await shot(page, "phone-06-checklist-pill");
  });
});
