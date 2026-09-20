import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

/**
 * Signing out, sending feedback and reporting a bug — reachable on every device.
 *
 * All three used to depend on the viewport. Log out existed only at the bottom
 * of Settings › "Sessions & Password", a section name that never says "log
 * out"; feedback and bug reporting existed on the desktop support rail and the
 * tablet actions pill, and on a phone they existed nowhere at all.
 */
const PHONE = { width: 390, height: 844 };

async function bootPhoneShell(page: Page) {
  await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
  // `/main` opens the Verse Hub, which is Rora Main: the guided forms below
  // must default to the Main origin there, not ask which Verse first.
  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");
  await page.locator(".main-mobile-overflow-btn").first().waitFor({ state: "visible" });
  await page.waitForTimeout(400);
  await page.locator(".main-mobile-overflow-btn").first().click();
  await page.locator(".main-mobile-action-list").waitFor({ state: "visible" });
}

test.describe("shell account actions", () => {
  test("the phone menu carries settings, support and sign-out", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    // Observed rather than intercepted: the shared mock already answers
    // `**/rora/main/**`, and a later route would only shadow it.
    let loggedOut = false;
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith("/rora/main/logout")) loggedOut = true;
    });
    await bootPhoneShell(page);

    await expect(page.locator(".main-mobile-action-row")).toHaveText([
      "Settings",
      "Verse Settings",
      "Take the tour",
      "Send feedback",
      "Report a bug",
      "Log out",
      "Cancel",
    ]);

    await page.locator(".main-mobile-action-row.is-destructive").click();
    await expect.poll(() => loggedOut).toBe(true);
    await expect.poll(() => new URL(page.url()).pathname).toBe("/login");
    await ctx.close();
  });

  test("a phone reports a bug through the guided form, with device context", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const sent: Array<Record<string, unknown>> = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/moderation/bug-report")) {
        sent.push(request.postDataJSON());
      }
    });
    await page.route("**/rora/main/moderation/**", (route) => route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ reportId: 1, message: "ok" }),
    }));
    await bootPhoneShell(page);

    await page.getByRole("button", { name: "Report a bug" }).click();
    const card = page.locator(".main-support-modal-card");
    await expect(card).toBeVisible();

    // The sheet must not push the page sideways on a 390px screen.
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

    await card.locator("select").first().selectOption({ index: 1 });
    await card.getByRole("button", { name: /Something doesn't work/i }).click();
    await card.locator("textarea").first().fill("The composer discards a draft when the keyboard closes.");
    await card.getByRole("button", { name: /Send report|Submit/i }).click();

    await expect.poll(() => sent.length).toBe(1);
    const payload = sent[0] as Record<string, any>;
    expect(payload.origin_architecture).toBe("main");
    expect(String(payload.description || "")).toContain("keyboard closes");
    // The phone form used to be the one that carried no device context at all.
    expect(payload.client_context?.viewport).toBe("390x844");
    expect(payload.client_context?.pointer).toBe("touch");
    await ctx.close();
  });

  test("guided feedback names its own kind", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const sent: Array<Record<string, unknown>> = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/moderation/feedback")) {
        sent.push(request.postDataJSON());
      }
    });
    await page.route("**/rora/main/moderation/**", (route) => route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ feedbackId: 1 }),
    }));
    await bootPhoneShell(page);

    await page.getByRole("button", { name: "Send feedback" }).click();
    const card = page.locator(".main-support-modal-card");
    await expect(card).toBeVisible();
    await expect(card.locator(".main-support-chip")).toHaveText([
      "An idea",
      "Something I like",
      "Something I don't",
      "How it feels",
      "Something else",
    ]);

    await card.locator("textarea").first().fill("The verse switcher feels great.");
    await card.locator(".main-support-rating-card button").nth(4).click();

    // Every submission used to post `experience_feedback`, so praise, a feature
    // request and a complaint were indistinguishable in triage. The kind is now
    // required rather than assumed.
    await card.getByRole("button", { name: /Send feedback/ }).click();
    await page.waitForTimeout(400);
    expect(sent).toHaveLength(0);

    await card.getByRole("radio", { name: "Something I like" }).click();
    await expect(card.locator(".main-support-caption")).toHaveText("Ready to send.");
    await card.getByRole("button", { name: /Send feedback/ }).click();

    await expect.poll(() => sent.length).toBe(1);
    const payload = sent[0] as Record<string, any>;
    expect(payload.category).toBe("praise");
    expect(String(payload.subject || "")).toContain("Something I like");
    expect(String(payload.body || "")).toContain("Kind: Something I like");
    await ctx.close();
  });

  test("settings carries a sign-out at every width", async ({ page }) => {
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await mockAuthenticatedApi(page);
      await page.goto("/settings");
      await waitForAppReady(page, ".main-settings-shell");
      const logout = page.locator(".main-settings-head-logout");
      await expect(logout).toBeVisible();
      const box = await logout.boundingBox();
      expect((box?.x || 0) + (box?.width || 0)).toBeLessThanOrEqual(width + 1);
    }
  });
});
