// Track A / A2a — operator UI for outreach drafts (R7): the capability gate,
// draft mode in Create a Verse, the one-link result, and the drafts panel.
// Every API call is mocked; the server contract is covered by backend tests.

import { expect, test, type Page, type Route } from "@playwright/test";

import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const TOKEN = "Ab3dEf6hIj9lMn2pQr5tUv8xYz1bCd4fGh7jKl0nPq_";

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

const LIVE_DRAFT = {
  id: 41,
  communityName: "The Salt Line Writers",
  recipeKey: "editorial_journal.reader",
  recipeLabel: "Reader",
  createdAt: "2026-09-20T10:00:00.000Z",
  expiresAt: "2026-10-20T10:00:00.000Z",
  status: "active",
  tokenTail: TOKEN.slice(-6),
  previewPath: `/p/${TOKEN}`,
};

const ENDED_DRAFT = {
  id: 40,
  communityName: "Harbour Frames",
  recipeKey: "gallery_showcase.showcase_wall",
  recipeLabel: "Showcase",
  createdAt: "2026-08-01T10:00:00.000Z",
  expiresAt: "2026-08-31T10:00:00.000Z",
  status: "expired",
  tokenTail: "zzzzzz",
  previewPath: null,
};

async function mockHub(page: Page, { operator }: { operator: boolean }) {
  const calls = { generate: [] as Array<{ body: unknown; contentType: string }>, discard: [] as string[] };
  await page.route("**/rora/main/verses/hub", (route) => json(route, {
    joined: [],
    recommended: [],
    directory: [],
    buckets: { likelyNext: [], friendRelevant: [], trending: [] },
    hiddenRecommendations: [],
    settingsContext: { defaultVerse: "", pinnedVerses: [], favouriteVerses: [] },
  }));
  await page.route("**/rora/main/verses/likes", (route) => json(route, { likes: [] }));
  await page.route("**/verses/mine**", (route) => json(route, { owned: [] }));
  await page.route("**/verses/resolve/**", (route) => json(route, { error: "not found" }, 404));
  await page.route("**/verses/outreach-drafts/capability", (route) => (operator
    ? json(route, { enabled: true })
    : json(route, { error: "Not found" }, 404)));
  await page.route("**/verses/outreach-drafts", (route) => json(route, { drafts: [LIVE_DRAFT, ENDED_DRAFT] }));
  await page.route("**/verses/outreach-drafts/*/discard", (route) => {
    calls.discard.push(new URL(route.request().url()).pathname);
    return json(route, { draft: { ...LIVE_DRAFT, status: "discarded", previewPath: null } });
  });
  await page.route("**/verses/generate", async (route) => {
    calls.generate.push({
      body: route.request().postDataJSON(),
      contentType: route.request().headers()["content-type"] || "",
    });
    await new Promise((resolve) => setTimeout(resolve, 400));
    return json(route, {
      verseId: 900,
      slug: "d-bcdfghjk",
      recipeId: "editorial_journal.reader",
      draft: { ...LIVE_DRAFT, id: 42 },
    }, 201);
  });
  return calls;
}

async function openHub(page: Page) {
  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-verses-section");
}

test.describe("Outreach drafts — operator UI", () => {
  test("stays invisible to anyone the server does not name as an operator", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await mockAuthenticatedApi(page);
    await mockHub(page, { operator: false });
    await openHub(page);

    await page.getByRole("button", { name: "Create a Verse" }).first().click();
    const panel = page.locator("[data-testid='verse-generate']");
    await expect(panel).toBeVisible();
    await expect(page.getByRole("heading", { name: "Create your new Verse!" })).toBeVisible();
    await expect(panel.getByRole("radio", { name: "Outreach draft" })).toHaveCount(0);
    await expect(page.locator("[data-testid='outreach-drafts-open']")).toHaveCount(0);
  });

  test("builds a draft from three inputs and hands back one preview link", async ({ page, context }, testInfo) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await mockAuthenticatedApi(page);
    const calls = await mockHub(page, { operator: true });
    await openHub(page);

    await expect(page.locator("[data-testid='outreach-drafts-open']")).toBeVisible();
    await page.getByRole("button", { name: "Create a Verse" }).first().click();
    const panel = page.locator("[data-testid='verse-generate']");
    await panel.getByRole("radio", { name: "Outreach draft" }).click();
    await expect(page.getByRole("heading", { name: "Build an outreach draft" })).toBeVisible();

    const form = panel.locator("[data-testid='outreach-draft-form']");
    // No address, privacy or image inputs exist in draft mode.
    await expect(form.locator("input[type='file']")).toHaveCount(0);
    await expect(form.getByText("Verse address")).toHaveCount(0);
    await expect(form.getByRole("radio", { name: /Invite only|Unlisted|Public/ })).toHaveCount(0);

    const submit = form.getByRole("button", { name: "Build outreach draft" });
    await expect(submit).toBeDisabled();
    await form.locator("input[type='text']").fill("The Salt Line Writers");
    await form.getByRole("radio", { name: /Reader/ }).click();
    await form.locator("textarea").fill("A writing circle that shares long essays by season and keeps a reading list of references.");
    await page.screenshot({ path: testInfo.outputPath("outreach-form-1440.png") });
    await submit.click();

    await expect(page.getByRole("heading", { name: "Outreach draft ready" })).toBeVisible();
    expect(calls.generate).toHaveLength(1);
    expect(calls.generate[0].contentType).toContain("application/json");
    expect(calls.generate[0].body).toEqual({
      mode: "outreach_draft",
      name: "The Salt Line Writers",
      recipeHint: "editorial_journal.reader",
      description: "A writing circle that shares long essays by season and keeps a reading list of references.",
    });

    const result = panel.locator("[data-testid='outreach-draft-result']");
    const origin = new URL(page.url()).origin;
    await expect(result.locator(".od-linkInput")).toHaveValue(`${origin}/p/${TOKEN}`);
    await result.getByRole("button", { name: "Copy" }).click();
    await expect(result.getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${origin}/p/${TOKEN}`);
    await page.screenshot({ path: testInfo.outputPath("outreach-result-1440.png") });

    await result.getByRole("button", { name: "View outreach drafts" }).click();
    await expect(page.locator("[data-testid='outreach-drafts-panel']")).toBeVisible();
    await expect(panel).toHaveCount(0);
  });

  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    test(`lists drafts, copies a live link, and discards with confirmation @${viewport.width}`, async ({ page, context }, testInfo) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page);
      const calls = await mockHub(page, { operator: true });
      await openHub(page);

      if (viewport.width < 700) {
        // The phone hub has no header row; the panel is reached from a
        // finished build. Open it the same way an operator would.
        await page.getByRole("tab", { name: "Create" }).click();
        const flow = page.locator("[data-testid='verse-generate']");
        await flow.getByRole("radio", { name: "Outreach draft" }).click();
        const form = flow.locator("[data-testid='outreach-draft-form']");
        await form.locator("input[type='text']").fill("The Salt Line Writers");
        await form.getByRole("radio", { name: /Reader/ }).click();
        await form.locator("textarea").fill("A writing circle that shares long essays by season and keeps a reading list.");
        await page.screenshot({ path: testInfo.outputPath("outreach-form-390.png") });
        await form.getByRole("button", { name: "Build outreach draft" }).click();
        await expect(page.getByRole("heading", { name: "Outreach draft ready" })).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath("outreach-result-390.png") });
        await flow.getByRole("button", { name: "View outreach drafts" }).click();
      } else {
        await page.locator("[data-testid='outreach-drafts-open']").click();
      }

      const drafts = page.locator("[data-testid='outreach-drafts-panel']");
      await expect(drafts).toBeVisible();
      const rows = drafts.locator(".od-row");
      await expect(rows).toHaveCount(2);
      const live = rows.filter({ hasText: "The Salt Line Writers" });
      const ended = rows.filter({ hasText: "Harbour Frames" });
      await expect(live.locator(".od-status")).toHaveText("Live");
      await expect(ended.locator(".od-status")).toHaveText("Expired");
      await expect(ended.getByRole("button", { name: /Copy preview link|Discard/ })).toHaveCount(0);

      // No horizontal overflow at either width.
      const overflow = await drafts.evaluate((node) => {
        const panel = node.querySelector(".od-panel");
        return panel ? panel.scrollWidth - panel.clientWidth : 0;
      });
      expect(overflow).toBeLessThanOrEqual(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

      await live.getByRole("button", { name: "Copy preview link" }).click();
      await expect(live.getByRole("button", { name: "Copied" })).toBeVisible();
      const origin = new URL(page.url()).origin;
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${origin}/p/${TOKEN}`);
      await page.screenshot({ path: testInfo.outputPath(`outreach-panel-${viewport.width}.png`) });

      await live.getByRole("button", { name: "Discard" }).click();
      expect(calls.discard).toHaveLength(0);
      await live.getByRole("button", { name: "Discard for good" }).click();
      await expect(live.locator(".od-status")).toHaveText("Discarded");
      expect(calls.discard).toEqual(["/verses/outreach-drafts/41/discard"]);
      await expect(live.getByRole("button", { name: /Copy preview link|Discard/ })).toHaveCount(0);
    });
  }
});
