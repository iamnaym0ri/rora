import { expect, test, type Browser, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

// The Rora Main tutorial (src/main/tutorial/) end to end against the shared
// mocked API. GET/PATCH /rora/main/onboarding are mocked here; every PATCH
// body is recorded so the run-tagged lifecycle can be asserted, not assumed.
//
// Set TUTORIAL_SHOTS_DIR to also save a screenshot per step for review.

type OnboardingMock = {
  tutorial?: Record<string, unknown>;
  // `celebrated` defaults to [] (the baseline already taken), so a task that
  // flips to done mid-test is celebrated. Pass null to exercise the baseline.
  checklist?: Record<string, unknown>;
  // Read at request time: a test mutates this object to "do" a first step.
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
        checklist: { dismissed: false, finished: false, celebrated: [], ...(mock.checklist || {}) },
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
  test("coming back, Rora opens on your own profile", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOwnProfile(page);
    await mockOnboarding(page, { tutorial: { status: "completed", eligible: false } });
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page).toHaveURL(/\/profile\/visual_user$/);
    await expect(page.locator(".rora-tour")).toHaveCount(0);
    // Every "default page" entrance follows the same rule.
    await page.goto("/main");
    await expect(page).toHaveURL(/\/profile\/visual_user$/);
    await page.goto("/somewhere-that-does-not-exist");
    await expect(page).toHaveURL(/\/profile\/visual_user$/);
  });

  test("a first visit opens in the Verse Hub, where the tour begins; after an answer it is the profile", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOwnProfile(page);
    // Any account that never answered the tour, however old: the server says so.
    await mockOnboarding(page, { tutorial: { status: "unseen", eligible: true } });
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page).toHaveURL(/\/main\/verses$/);
    await waitForStep(page, "welcome");
    await page.getByRole("button", { name: "Skip for now" }).click();
    await expect(page.locator(".rora-tour")).toHaveCount(0);
    // Answered (this device remembers, even before the server hears): the profile from now on.
    await page.goto("/app");
    await expect(page).toHaveURL(/\/profile\/visual_user$/);
  });

  test("a tour left part-way brings its owner back to the hub to pick it up", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, { tutorial: { status: "active", eligible: true, runId: "run-abcdefgh-123456", stepId: "library" } });
    await page.goto("/app");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page).toHaveURL(/\/main\/verses$/);
  });

  test("a silent server opens the usual door instead of holding anyone on a spinner", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOwnProfile(page);
    // Measure the application's wait for onboarding, after its request begins.
    // Cold Vite module loading is outside that wait and varies with suite load.
    let started = 0;
    await page.route("**/rora/main/onboarding*", () => { started ||= Date.now(); /* never answers */ });
    await page.goto("/app");
    await expect(page).toHaveURL(/\/profile\/visual_user$/, { timeout: 8000 });
    expect(started).toBeGreaterThan(0);
    expect(Date.now() - started).toBeLessThan(7000);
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

    // Chapter two, "You": the word "subaccount" is defined on the real thing,
    // on Overview, before any later step leans on it.
    await next.click();
    await expect(page).toHaveURL(/\/main\/overview$/, { timeout: 15000 });
    await waitForStep(page, "a-profile-for-each-place");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", /^subaccount-(identity|card)$/);
    await expect(page.locator(".rora-tour-card__title")).toHaveText(/This is a subaccount/);
    await expect(page.locator(".rora-tour-card__body")).toContainText("a profile just for that community");
    await shot(page, "desktop-08-subaccount");

    await next.click();
    await waitForStep(page, "why-subaccounts");
    // An idea is told in words: a centred card, nothing lit, nothing drawn.
    await expect(page.locator(".rora-tour")).toHaveClass(/is-centered/);
    await expect(page.getByRole("heading", { name: "Why a profile per Verse?" })).toBeVisible();
    await expect(page.locator(".rora-tour-card img, .rora-tour-card svg:not(.lucide)")).toHaveCount(0);
    await shot(page, "desktop-09-why-subaccounts");

    await next.click();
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
    await shot(page, "desktop-10-overview");

    // Chapter three, "Main".
    await next.click();
    await expect(page).toHaveURL(/\/main\/feed$/, { timeout: 15000 });
    await waitForStep(page, "feed");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "feed-stream");
    await shot(page, "desktop-11-feed");

    await next.click();
    await expect(page).toHaveURL(/\/profile\/visual_user/, { timeout: 15000 });
    await waitForStep(page, "profile");
    // The shell remounted (Main → /profile/:username); the tour carried on.
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "profile-identity");
    await expect(page.locator('[data-tutorial-anchor="profile-identity"]')).toContainText("Subaccounts");
    await shot(page, "desktop-12-profile");

    await next.click();
    await expect(page).toHaveURL(/\/main\/messages$/, { timeout: 15000 });
    await waitForStep(page, "messages");
    await expect(page.locator(".rora-tour")).toHaveAttribute("data-tour-anchor", "messages-list");
    await shot(page, "desktop-13-messages");

    await next.click();
    await expect(page).toHaveURL(/\/main\/verses$/, { timeout: 15000 });
    await waitForStep(page, "finale");
    // The logo closes the story it opened.
    await expect(page.locator(".rora-tour-card.is-finale .rora-tour-logo img")).toBeVisible();
    // The finale says what Rora is, in one breath.
    await expect(page.locator(".rora-tour-card__body")).toContainText("a profile for each one");
    await shot(page, "desktop-14-finale");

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
    const tourReports = reports.filter((body) => body.runId);
    const runIds = new Set(tourReports.map((body) => body.runId));
    expect(runIds.size).toBe(1);
    expect(tourReports[0]).toMatchObject({ action: "start", stepId: "what-is-a-verse" });
    expect(tourReports.filter((body) => body.action === "step").map((body) => body.stepId)).toContain("messages");
    expect(tourReports.at(-1)).toMatchObject({ action: "complete" });

    // Closing the list folds it into a round button; there is no way to hide it here.
    await expect(panel.getByRole("button", { name: /hide this list/i })).toHaveCount(0);
    await panel.getByRole("button", { name: "Minimise your first steps" }).click();
    const fab = page.locator(".rora-checklist-fab");
    await expect(fab).toBeVisible();
    await expect(fab).toContainText("0/5");
    const size = await fab.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { width: rect.width, height: rect.height, radius: getComputedStyle(node).borderTopLeftRadius };
    });
    expect(Math.round(size.width)).toBe(56);
    expect(Math.round(size.height)).toBe(56);
    expect(size.radius).toBe("50%");
    await fab.click();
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

  // ── First steps: every one opens the real thing ─────────────────────────

  test("first steps: Find people goes to the Feed and puts the cursor in the people search", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, { tutorial: { status: "skipped", eligible: false } });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    const fab = page.locator(".rora-checklist-fab");
    await expect(fab).toBeVisible({ timeout: 15000 });
    await fab.click();
    await page.locator('[data-task="add-friend"]').getByRole("button", { name: "Find people" }).click();
    await expect(page).toHaveURL(/\/main\/feed$/, { timeout: 15000 });
    // No pointer card in between: the search itself, ready to type in.
    await expect(page.locator(".main-top-search input")).toBeFocused({ timeout: 8000 });
    await expect(page.locator(".rora-tour")).toHaveCount(0);
    await expect(page.locator(".main-top-search input")).toHaveAttribute("placeholder", /search users/i);
  });

  test("first steps: Create a Verse opens Verse Studio from anywhere", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, { tutorial: { status: "completed", eligible: false } });
    await page.goto("/main/feed");
    await waitForAppReady(page, ".main-shell-root");
    await page.locator(".rora-checklist-fab").click();
    await page.locator('[data-task="create-verse"]').getByRole("button", { name: "Create a Verse" }).click();
    await expect(page).toHaveURL(/\/main\/verses$/, { timeout: 15000 });
    await expect(page.locator(".vc-root")).toBeVisible({ timeout: 15000 });
  });

  test("first steps: Edit my profile opens the profile editor itself", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOwnProfile(page);
    await mockOnboarding(page, { tutorial: { status: "completed", eligible: false } });
    await page.goto("/main/feed");
    await waitForAppReady(page, ".main-shell-root");
    await page.locator(".rora-checklist-fab").click();
    await page.locator('[data-task="setup-profile"]').getByRole("button", { name: "Edit my profile" }).click();
    await expect(page).toHaveURL(/\/profile\/visual_user/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: "Edit profile" })).toBeVisible({ timeout: 15000 });
    await shot(page, "desktop-15-profile-editor");
    // The token is consumed: a reload does not reopen the editor.
    expect(await page.evaluate(() => window.history.state?.usr?.openProfileEditor ?? null)).toBeNull();
  });

  test("first steps: Invite people lands on Overview, and points the way when the Verse cannot be invited into", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
    await mockOnboarding(page, {
      tutorial: { status: "completed", eligible: false },
      tasks: { ...OPEN_TASKS, "join-verse": { done: true } },
      checklist: { celebrated: ["join-verse"] },
    });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await page.locator(".rora-checklist-fab").click();
    await page.locator('[data-task="invite-to-verse"]').getByRole("button", { name: "Invite people" }).click();
    await expect(page).toHaveURL(/\/main\/overview$/, { timeout: 15000 });
    // The fixture's Verse offers no invite or share control, so the one pointer
    // left says where to look — rather than the button doing nothing.
    const opened = page.locator(".rora-tour[data-tour-step='hint-invite'], [role='dialog'][aria-label*='hare' i], .main-share-sheet");
    await expect(opened.first()).toBeVisible({ timeout: 20000 });
  });

  // ── Celebrations ────────────────────────────────────────────────────────

  test("a first step done is celebrated: confetti, what you did, and the next step one tap away", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    const tasks: Record<string, { done: boolean }> = { ...OPEN_TASKS };
    const reports = await mockOnboarding(page, { tutorial: { status: "completed", eligible: false }, tasks });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page.locator(".rora-checklist-fab")).toContainText("0/5", { timeout: 15000 });
    await expect(page.locator(".rora-celebration")).toHaveCount(0);

    // The person joins a Verse; the hub says something changed.
    tasks["join-verse"] = { done: true };
    await page.evaluate(() => window.dispatchEvent(new Event("rora:first-steps:refresh")));

    const card = page.locator(".rora-celebration-card");
    await expect(card).toBeVisible({ timeout: 10000 });
    await expect(card).toContainText("You joined your first Verse");
    await expect(card).toContainText("1 of 5");
    await expect(card).toContainText("Up next");
    // Rora's own confetti, on a canvas that never takes a click.
    const canvas = page.locator('canvas[data-role="rora-confetti"]');
    await expect(canvas).toHaveCount(1);
    expect(await canvas.evaluate((node) => getComputedStyle(node).pointerEvents)).toBe("none");
    await page.waitForTimeout(450);
    await shot(page, "desktop-16-celebration");
    // Same language as the tour card: display face, nothing bold.
    const title = await card.locator(".rora-celebration-card__title").evaluate((node) => {
      const style = getComputedStyle(node);
      return { family: style.fontFamily, weight: Number(style.fontWeight) };
    });
    expect(title.family).toContain("Cormorant");
    expect(title.weight).toBeLessThanOrEqual(500);
    // Seen means acknowledged: a reload cannot replay it.
    await expect.poll(() => reports.some((body) => body.action === "acknowledge-tasks" && JSON.stringify(body.taskKeys) === JSON.stringify(["join-verse"]))).toBe(true);
    await expect(page.locator(".rora-checklist-fab")).toContainText("1/5");

    // The call to action is the next open step, and it opens the real thing.
    await card.getByRole("button", { name: "Create a Verse" }).click();
    await expect(page.locator(".rora-celebration-card")).toHaveCount(0);
    await expect(page.locator(".vc-root")).toBeVisible({ timeout: 15000 });
    // The confetti cleans up after itself.
    await expect(canvas).toHaveCount(0, { timeout: 6000 });
  });

  test("steps done before the list appeared are acknowledged silently, never applauded", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    const reports = await mockOnboarding(page, {
      tutorial: { status: "completed", eligible: false },
      checklist: { celebrated: null },
      tasks: { ...OPEN_TASKS, "setup-profile": { done: true }, "join-verse": { done: true } },
    });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page.locator(".rora-checklist-fab")).toContainText("2/5", { timeout: 15000 });
    await expect.poll(() => reports.find((body) => body.action === "acknowledge-tasks")?.taskKeys).toEqual(["join-verse", "setup-profile"]);
    await page.waitForTimeout(800);
    await expect(page.locator(".rora-celebration")).toHaveCount(0);
    await expect(page.locator('canvas[data-role="rora-confetti"]')).toHaveCount(0);
  });

  test("the last step done: one final celebration, then the list is gone for good", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    const tasks: Record<string, { done: boolean }> = Object.fromEntries(Object.keys(OPEN_TASKS).map((key) => [key, { done: true }]));
    tasks["add-friend"] = { done: false };
    const reports = await mockOnboarding(page, {
      tutorial: { status: "completed", eligible: false },
      checklist: { celebrated: ["join-verse", "create-verse", "invite-to-verse", "setup-profile"] },
      tasks,
    });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page.locator(".rora-checklist-fab")).toContainText("4/5", { timeout: 15000 });

    tasks["add-friend"] = { done: true };
    await page.evaluate(() => window.dispatchEvent(new Event("rora:first-steps:refresh")));

    // The step that completes the set is folded into the last bow: one card, not two.
    const finale = page.getByRole("dialog", { name: "You have made Rora yours" });
    await expect(finale).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.rora-celebration[data-celebration="task"]')).toHaveCount(0);
    await expect(finale.locator(".rora-tour-logo img")).toBeVisible();
    await expect(page.locator('canvas[data-role="rora-confetti"]')).toHaveCount(1);
    await page.waitForTimeout(500);
    await shot(page, "desktop-17-final-celebration");
    await expect.poll(() => reports.some((body) => body.action === "finish-checklist")).toBe(true);
    // The list has already stepped aside…
    await expect(page.locator(".rora-checklist-fab, .rora-checklist-panel")).toHaveCount(0);
    await finale.getByRole("button", { name: "Finish" }).click();
    await expect(page.locator(".rora-celebration")).toHaveCount(0);
    // …and stays gone.
    await page.waitForTimeout(600);
    await expect(page.locator(".rora-checklist-fab, .rora-checklist-panel")).toHaveCount(0);
  });

  // ── The button ──────────────────────────────────────────────────────────

  test("the closed list is a round button that goes where it is dragged, and stays there", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, { tutorial: { status: "completed", eligible: false } });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    const fab = page.locator(".rora-checklist-fab");
    await expect(fab).toBeVisible({ timeout: 15000 });
    const start = (await fab.boundingBox())!;
    // Bottom-left corner to begin with.
    expect(start.x).toBeLessThan(40);
    expect(start.y + start.height).toBeGreaterThan(900 - 40);

    // Drag it to the upper right. A drag is not a tap: the list stays closed.
    await page.mouse.move(start.x + 28, start.y + 28);
    await page.mouse.down();
    await page.mouse.move(800, 400, { steps: 6 });
    await page.mouse.move(1300, 160, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator(".rora-checklist-panel")).toHaveCount(0);
    const moved = (await fab.boundingBox())!;
    expect(Math.abs(moved.x + 28 - 1300)).toBeLessThan(6);
    expect(Math.abs(moved.y + 28 - 160)).toBeLessThan(6);
    await shot(page, "desktop-18-button-dragged");

    // It remembers its place across a reload (on this device).
    await page.reload();
    await waitForAppReady(page, ".main-shell-root");
    await expect(fab).toBeVisible({ timeout: 15000 });
    const again = (await fab.boundingBox())!;
    expect(Math.abs(again.x - moved.x)).toBeLessThan(3);
    expect(Math.abs(again.y - moved.y)).toBeLessThan(3);

    // A tap opens the list out of that same corner, on screen.
    await fab.click();
    const panel = page.locator(".rora-checklist-panel");
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute("data-corner", "top-right");
    const box = (await panel.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(1440);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(900);
    // From up there it reaches down over the dock's end: it must stop above it.
    const dockUnder = (await page.locator(".main-bottom-dock-inner").boundingBox())!;
    expect(box.x, "this drop stands over the dock").toBeLessThan(dockUnder.x + dockUnder.width);
    expect(box.y + box.height, "the list never comes down on the dock").toBeLessThanOrEqual(dockUnder.y);
    await shot(page, "desktop-19-panel-from-corner");

    // Dropped on the dock, it settles above it instead of covering the way around.
    await panel.getByRole("button", { name: "Minimise your first steps" }).click();
    const parked = (await fab.boundingBox())!;
    await page.mouse.move(parked.x + 28, parked.y + 28);
    await page.mouse.down();
    await page.mouse.move(720, 850, { steps: 8 });
    await page.mouse.up();
    const dock = (await page.locator(".main-bottom-dock-inner").boundingBox())!;
    const settled = (await fab.boundingBox())!;
    expect(settled.y + settled.height).toBeLessThanOrEqual(dock.y);
  });

  test("the list can be switched off in Settings, and comes back the same way", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOwnProfile(page);
    const checklist: Record<string, unknown> = { dismissed: true };
    await mockOnboarding(page, { tutorial: { status: "completed", eligible: false }, checklist });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await page.waitForTimeout(1200);
    // Switched off: no button, no list — and nothing is celebrated behind the person's back.
    await expect(page.locator(".rora-checklist-fab, .rora-checklist-panel, .rora-celebration")).toHaveCount(0);

    // Switched back on (in Settings); returning to Main shows it at once,
    // without a reload. Profile and back remounts the shell, as Settings does.
    checklist.dismissed = false;
    await page.locator('[data-tutorial-anchor="nav-profile"]').click();
    await expect(page).toHaveURL(/\/profile\//, { timeout: 15000 });
    await expect(page.locator(".rora-checklist-fab")).toBeVisible({ timeout: 10000 });
  });

  test("the list links to its switch in Settings", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await mockOnboarding(page, { tutorial: { status: "completed", eligible: false } });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    await page.locator(".rora-checklist-fab").click();
    await page.locator(".rora-checklist-panel").getByRole("button", { name: "Turn off in Settings" }).click();
    // Settings opens on its Platform section (and strips the deep-link parameter once used).
    await expect(page).toHaveURL(/\/settings/, { timeout: 15000 });
    await expect(page.getByText("Show My First Steps")).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Show My First Steps")).toBeInViewport();
    await shot(page, "desktop-20-settings-switch");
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

    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");
    expect(await reportOrigin()).toBe("Rora Main");

    await page.goto("/main/aesthetics/preview");
    await waitForAppReady(page, ".main-shell-root");
    expect(await reportOrigin()).toBe("Verse");
  });

  test("light theme: the card, the list and the celebration follow the theme; the scrim stays dark", async ({ page }) => {
    await page.addInitScript(() => {
      try { window.localStorage.setItem("rora.theme", "light"); } catch { /* ignore */ }
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    const lightTasks: Record<string, { done: boolean }> = { ...OPEN_TASKS };
    await mockOnboarding(page, { tasks: lightTasks });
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

    // The celebration is on <body>, outside the shell: it must follow the theme too.
    await page.locator(".rora-checklist-panel").getByRole("button", { name: "Minimise your first steps" }).click();
    lightTasks["setup-profile"] = { done: true };
    await page.evaluate(() => window.dispatchEvent(new Event("rora:first-steps:refresh")));
    const celebration = page.locator(".rora-celebration-card");
    await expect(celebration).toBeVisible({ timeout: 10000 });
    const celebrationColors = await celebration.evaluate((node) => ({
      card: getComputedStyle(node).backgroundColor,
      title: getComputedStyle(node.querySelector(".rora-celebration-card__title")!).color,
    }));
    expect(Math.min(...channels(celebrationColors.card))).toBeGreaterThan(200);
    expect(Math.max(...channels(celebrationColors.title))).toBeLessThan(80);
    await page.waitForTimeout(450);
    await shot(page, "light-04-celebration");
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
    // "You": subaccounts are explained on Overview, where they live.
    await next.tap();
    await expect(page).toHaveURL(/\/main\/overview$/, { timeout: 15000 });
    await waitForStep(page, "a-profile-for-each-place");
    // Nobody here has a subaccount yet: the step says it in words instead of
    // lighting the "select a slot" placeholder and calling it one.
    await expect(page.locator('[data-tutorial-anchor="overview-empty"]')).toBeVisible();
    await expect(page.locator('[data-tutorial-anchor="subaccount-card"]')).toHaveCount(0);
    await expect(page.locator(".rora-tour")).toHaveClass(/is-centered/);
    await expect(page.getByRole("heading", { name: "In each Verse, you get a subaccount" })).toBeVisible();
    await shot(page, "tablet-02-subaccount");
    await next.tap();
    await waitForStep(page, "why-subaccounts");
    await next.tap();
    await waitForStep(page, "overview");
    await next.tap();
    await expect(page).toHaveURL(/\/main\/feed$/, { timeout: 15000 });
    await waitForStep(page, "feed");
    await shot(page, "tablet-03-feed");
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

    // Closed, it folds into a small round button above the dock.
    await sheet.getByRole("button", { name: /close/i }).first().click();
    const fab = page.locator(".rora-checklist.is-phone .rora-checklist-fab");
    await expect(fab).toBeVisible();
    const fabBox = (await fab.boundingBox())!;
    const dockBox = (await page.locator(".main-mobile-dock .main-bottom-dock-inner").boundingBox())!;
    expect(Math.round(fabBox.width)).toBe(48);
    expect(fabBox.y + fabBox.height).toBeLessThanOrEqual(dockBox.y);
    await shot(page, "phone-06-checklist-button");
  });

  test("phone: the button drags by touch, never under the top bar, and a celebration fits the screen", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await mockAuthenticatedApi(page);
    const tasks: Record<string, { done: boolean }> = { ...OPEN_TASKS };
    await mockOnboarding(page, { tutorial: { status: "completed", eligible: false }, tasks });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root.is-phone");
    const fab = page.locator(".rora-checklist-fab");
    await expect(fab).toBeVisible({ timeout: 15000 });
    expect(await fab.evaluate((node) => getComputedStyle(node).touchAction)).toBe("none");

    // Dragged toward the very top, it stops below the fixed top bar.
    const start = (await fab.boundingBox())!;
    const from = { x: start.x + 24, y: start.y + 24 };
    await page.evaluate(({ from: origin }) => {
      const node = document.querySelector(".rora-checklist-fab")!;
      const fire = (type: string, x: number, y: number) => node.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, button: 0 }));
      fire("pointerdown", origin.x, origin.y);
      for (let step = 1; step <= 8; step += 1) fire("pointermove", origin.x + (300 - origin.x) * (step / 8), origin.y + (10 - origin.y) * (step / 8));
      fire("pointerup", 300, 10);
    }, { from });
    const topbar = (await page.locator(".main-mobile-topbar").boundingBox())!;
    const dropped = (await fab.boundingBox())!;
    expect(dropped.y).toBeGreaterThanOrEqual(topbar.y + topbar.height);
    expect(dropped.x + dropped.width).toBeLessThanOrEqual(390);
    await expect(page.locator(".rora-checklist-sheet")).toHaveCount(0);

    tasks["create-verse"] = { done: true };
    await page.evaluate(() => window.dispatchEvent(new Event("rora:first-steps:refresh")));
    const card = page.locator(".rora-celebration-card");
    await expect(card).toBeVisible({ timeout: 10000 });
    await expect(card).toContainText("You made a Verse");
    const box = (await card.boundingBox())!;
    const dock = (await page.locator(".main-mobile-dock .main-bottom-dock-inner").boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.y + box.height).toBeLessThanOrEqual(dock.y);
    const action = (await card.getByRole("button", { name: "Browse the Library" }).boundingBox())!;
    expect(action.height).toBeGreaterThanOrEqual(44);
    await page.waitForTimeout(450);
    await shot(page, "phone-07-celebration");
    await context.close();
  });
  // ── Every device ────────────────────────────────────────────────────────
  // The list's five buttons and both celebrations on the touch layouts. A phone
  // is a different app in places: the list is a bottom sheet, the people search
  // is a sheet of its own, and the hub has views where the desktop has modes.

  const TOUCH_SCREENS = [
    { name: "phone", width: 390, height: 844 },
    { name: "tablet", width: 820, height: 1180 },
  ];

  for (const screen of TOUCH_SCREENS) {
    const isPhone = screen.name === "phone";
    const shell = isPhone ? ".main-shell-root.is-phone" : ".main-shell-root";

    const openTouchPage = async (browser: Browser) => {
      const context = await browser.newContext({
        viewport: { width: screen.width, height: screen.height },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
      });
      return { context, page: await context.newPage() };
    };

    const tapFirstStep = async (page: Page, taskKey: string, label: string) => {
      const fab = page.locator(".rora-checklist-fab");
      await expect(fab).toBeVisible({ timeout: 15000 });
      await fab.tap();
      const action = page.locator(`[data-task="${taskKey}"]`).getByRole("button", { name: label });
      await expect(action).toBeVisible();
      expect((await action.boundingBox())!.height, `${label} is finger-sized`).toBeGreaterThanOrEqual(36);
      await action.tap();
      // The list gets out of the way of what it opened.
      await expect(page.locator(".rora-checklist-panel, .rora-checklist-sheet")).toHaveCount(0);
    };

    test(`${screen.name}: every first step opens the real thing`, async ({ browser }) => {
      test.setTimeout(180_000);
      const { context, page } = await openTouchPage(browser);
      await mockAuthenticatedApi(page);
      await mockOwnProfile(page);
      await mockOnboarding(page, { tutorial: { status: "completed", eligible: false } });

      // Join a Verse → the Library (a view of the hub on phones, a mode elsewhere).
      await page.goto("/main/feed");
      await waitForAppReady(page, shell);
      await tapFirstStep(page, "join-verse", "Browse the Library");
      await expect(page).toHaveURL(/\/main\/verses$/, { timeout: 15000 });
      await expect(page.locator(isPhone ? '[data-phone-verse-view="discover"]' : ".main-verses-section.is-library-mode")).toBeVisible({ timeout: 15000 });
      await shot(page, `${screen.name}-08-library-from-list`);

      // Make your own Verse → Verse Studio.
      await page.goto("/main/feed");
      await waitForAppReady(page, shell);
      await tapFirstStep(page, "create-verse", "Create a Verse");
      await expect(page).toHaveURL(/\/main\/verses$/, { timeout: 15000 });
      await expect(page.locator(".vc-root")).toBeVisible({ timeout: 15000 });
      await shot(page, `${screen.name}-09-creator-from-list`);

      // Add a friend → the people search, ready to type in.
      await page.goto("/main/verses");
      await waitForAppReady(page, shell);
      await tapFirstStep(page, "add-friend", "Find people");
      await expect(page).toHaveURL(/\/main\/feed$/, { timeout: 15000 });
      if (isPhone) {
        const sheet = page.locator(".main-mobile-search-sheet");
        await expect(sheet).toBeVisible({ timeout: 8000 });
        await expect(sheet).toHaveClass(/is-users-search/);
      } else {
        await expect(page.locator(".main-top-search input")).toBeFocused({ timeout: 8000 });
      }
      await expect(page.locator(".rora-tour")).toHaveCount(0);
      await shot(page, `${screen.name}-10-search-from-list`);

      // Make your profile yours → the editor itself.
      await page.goto("/main/feed");
      await waitForAppReady(page, shell);
      await tapFirstStep(page, "setup-profile", "Edit my profile");
      await expect(page).toHaveURL(/\/profile\/visual_user/, { timeout: 15000 });
      await expect(page.getByRole("heading", { name: "Edit profile" })).toBeVisible({ timeout: 15000 });
      await shot(page, `${screen.name}-11-editor-from-list`);
      await context.close();
    });

    test(`${screen.name}: Invite people lands on Overview and acts, or points the way`, async ({ browser }) => {
      const { context, page } = await openTouchPage(browser);
      await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
      await mockOnboarding(page, {
        tutorial: { status: "completed", eligible: false },
        tasks: { ...OPEN_TASKS, "join-verse": { done: true } },
        checklist: { celebrated: ["join-verse"] },
      });
      await page.goto("/main/verses");
      await waitForAppReady(page, shell);
      await tapFirstStep(page, "invite-to-verse", "Invite people");
      await expect(page).toHaveURL(/\/main\/overview$/, { timeout: 15000 });
      const opened = page.locator(".rora-tour[data-tour-step='hint-invite'], [role='dialog'][aria-label*='hare' i], .main-share-sheet");
      await expect(opened.first()).toBeVisible({ timeout: 20000 });
      // The pointer card, when that is what came up, fits the screen with its button in reach.
      const hintLayer = page.locator(".rora-tour[data-tour-step='hint-invite']");
      if (await hintLayer.count()) {
        await expect(hintLayer).toHaveAttribute("data-tour-phase", "ready", { timeout: 15000 });
        const hint = hintLayer.locator(".rora-tour-card");
        await expect(hint).toBeVisible();
        await page.waitForTimeout(500);
        const box = (await hint.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(screen.width);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(screen.height);
        const done = (await hint.getByRole("button", { name: "Got it" }).boundingBox())!;
        expect(done.height).toBeGreaterThanOrEqual(44);
      }
      await shot(page, `${screen.name}-12-invite-from-list`);
      await context.close();
    });
  }
  // Both celebrations on the tightest and the widest screens there are: a small
  // phone, phones on their side (390 and 320px tall), both tablets, and a 2560
  // desktop (root zoom).
  const CELEBRATION_SCREENS = [
    { name: "phone-390x844", width: 390, height: 844, touch: true, phone: true },
    { name: "phone-320x568", width: 320, height: 568, touch: true, phone: true },
    { name: "phone-landscape-844x390", width: 844, height: 390, touch: true, phone: false },
    { name: "phone-landscape-568x320", width: 568, height: 320, touch: true, phone: true },
    { name: "tablet-820x1180", width: 820, height: 1180, touch: true, phone: false },
    { name: "tablet-1024x768", width: 1024, height: 768, touch: true, phone: false },
    { name: "desktop-2560x1440", width: 2560, height: 1440, touch: false, phone: false },
  ];

  for (const screen of CELEBRATION_SCREENS) {
    test(`${screen.name}: a step's celebration and the last bow both fit the screen`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: screen.width, height: screen.height },
        hasTouch: screen.touch,
        isMobile: screen.touch,
        deviceScaleFactor: screen.touch ? 2 : 1,
      });
      const page = await context.newPage();
      const press = (target: ReturnType<Page["locator"]>) => (screen.touch ? target.tap() : target.click());
      await mockAuthenticatedApi(page);
      const tasks: Record<string, { done: boolean }> = Object.fromEntries(Object.keys(OPEN_TASKS).map((key) => [key, { done: true }]));
      tasks["setup-profile"] = { done: false };
      tasks["add-friend"] = { done: false };
      const reports = await mockOnboarding(page, {
        tutorial: { status: "completed", eligible: false },
        checklist: { celebrated: ["join-verse", "create-verse", "invite-to-verse"] },
        tasks,
      });
      await page.goto("/main/verses");
      await waitForAppReady(page, ".main-shell-root");
      await expect(page.locator(".rora-checklist-fab")).toContainText("3/5", { timeout: 15000 });
      const inside = (box: { x: number; y: number; width: number; height: number }, what: string) => {
        expect(box.x, `${what}: left`).toBeGreaterThanOrEqual(0);
        expect(box.y, `${what}: top`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${what}: right`).toBeLessThanOrEqual(screen.width);
        expect(box.y + box.height, `${what}: bottom`).toBeLessThanOrEqual(screen.height);
      };

      // One step: the card stands above the dock, its next action finger-sized.
      tasks["setup-profile"] = { done: true };
      await page.evaluate(() => window.dispatchEvent(new Event("rora:first-steps:refresh")));
      const card = page.locator('.rora-celebration[data-celebration="task"] .rora-celebration-card');
      await expect(card).toBeVisible({ timeout: 10000 });
      await expect(card).toContainText("Your profile looks like you now");
      await expect(card).toContainText("4 of 5");
      await page.waitForTimeout(600);
      const toast = (await card.boundingBox())!;
      inside(toast, "the step's card");
      const dock = (await page.locator(".main-bottom-dock-inner").first().boundingBox())!;
      expect(toast.y + toast.height, "the card clears the dock").toBeLessThanOrEqual(dock.y);
      if (screen.touch) {
        expect((await card.getByRole("button", { name: "Find people" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      // The confetti covers the whole screen, whatever the root zoom.
      const canvas = (await page.locator('canvas[data-role="rora-confetti"]').boundingBox())!;
      expect(Math.abs(canvas.width - screen.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(canvas.height - screen.height)).toBeLessThanOrEqual(2);
      await shot(page, `${screen.name}-celebration`);
      await press(card.getByRole("button", { name: "Close" }));
      await expect(page.locator(".rora-celebration")).toHaveCount(0);

      // The last one: a dialog in the middle of the screen, all of it on screen.
      tasks["add-friend"] = { done: true };
      await page.evaluate(() => window.dispatchEvent(new Event("rora:first-steps:refresh")));
      const finale = page.getByRole("dialog", { name: "You have made Rora yours" });
      await expect(finale).toBeVisible({ timeout: 10000 });
      await expect(finale.locator(".rora-tour-logo img")).toBeVisible();
      await page.waitForTimeout(700);
      inside((await finale.boundingBox())!, "the last bow");
      const finish = finale.getByRole("button", { name: "Finish" });
      inside((await finish.boundingBox())!, "Finish");
      if (screen.touch) expect((await finish.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const cutOff = await finale.evaluate((node) => node.scrollHeight > node.clientHeight + 1);
      expect(cutOff, "nothing in the last bow is cut off").toBe(false);
      await shot(page, `${screen.name}-final-celebration`);
      await expect.poll(() => reports.some((body) => body.action === "finish-checklist")).toBe(true);
      await press(finish);
      await expect(page.locator(".rora-celebration")).toHaveCount(0);
      await page.waitForTimeout(500);
      await expect(page.locator(".rora-checklist-fab, .rora-checklist-panel, .rora-checklist-sheet")).toHaveCount(0);
      await context.close();
    });
  }
});
