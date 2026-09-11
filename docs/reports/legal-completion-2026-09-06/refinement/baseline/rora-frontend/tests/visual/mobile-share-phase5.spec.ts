import { expect, test, Page } from "@playwright/test";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

type ShareResolve = { status: number; body: Record<string, unknown> };

async function mockShareEnvironment(page: Page, resolve: ShareResolve) {
  // Playwright matches routes in REVERSE registration order, so the broad
  // fallbacks are registered FIRST and the specific overrides LAST (highest
  // precedence). No shared-helper or backend changes.
  await page.route("**/api/**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
  await page.route("**/rora/main/**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
  await page.route("**/rora/main/auth/signup/mode**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ mode: "public", waitlistUrl: "" }) });
  });
  // Share resolve is the controllable surface.
  await page.route("**/api/share/resolve/**", async (route) => {
    await route.fulfill({
      status: resolve.status,
      contentType: "application/json",
      body: JSON.stringify(resolve.body),
    });
  });
  // Logged-out viewer (registered last → wins over the Main catch-all).
  await page.route("**/rora/main/me", async (route) => {
    await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "not authed" }) });
  });
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    docClientWidth: document.documentElement.clientWidth,
    docScrollWidth: document.documentElement.scrollWidth,
  }));
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
}

test.describe("mobile-share-phase5", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`share preview phone-safe ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      // Resolve error → the logged-out preview card stays in-page with CTAs.
      await mockShareEnvironment(page, {
        status: 404,
        body: { message: "This shared item isn't available anymore.", code: "post_not_found" },
      });

      await page.goto("/s/post/abc123");

      const card = page.locator(".main-share-public-card");
      await expect(card).toBeVisible({ timeout: 30000 });
      await expect(page.locator(".main-share-public-shell.is-phone-share")).toBeVisible();

      const widths = await card.evaluate((node) => ({
        cardWidth: node.getBoundingClientRect().width,
        viewportWidth: document.documentElement.clientWidth,
      }));
      expect(widths.cardWidth).toBeLessThanOrEqual(widths.viewportWidth + 1);

      // Clear, touch-safe CTAs back into Rora.
      await expect(page.getByRole("button", { name: /Try again/ })).toBeVisible();
      await expect(page.getByRole("link", { name: /Go to Rora/ })).toBeVisible();

      await expectNoHorizontalOverflow(page);
    });
  }

  test("auth-gated share preserves the return path through login", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockShareEnvironment(page, {
      status: 200,
      body: {
        share: {
          type: "post",
          id: "abc123",
          creator: { username: "sablefox" },
          destination: { inAppPath: "/profile/sablefox?post=abc123" },
        },
      },
    });

    await page.goto("/s/post/abc123");

    // Logged-out auth-gated share routes to login with the return path preserved.
    await page.waitForURL("**/login**", { timeout: 30000 });
    const url = new URL(page.url());
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBeTruthy();
    expect(decodeURIComponent(url.searchParams.get("next") || "")).toContain("/profile/sablefox");
    await expectNoHorizontalOverflow(page);
  });

  test("profile share routes to the public profile in share mode", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockShareEnvironment(page, {
      status: 200,
      body: {
        share: {
          type: "profile",
          id: "sablefox",
          user: { username: "sablefox" },
        },
      },
    });

    await page.goto("/s/profile/sablefox");

    // Profile shares open the public profile route and preserve share mode so a
    // logged-out viewer can preview before the login CTA. Wait specifically for
    // the redirect OFF the /s/ landing route.
    await page.waitForURL((url) => url.pathname === "/profile/sablefox", { timeout: 30000 });
    expect(page.url()).toContain("/profile/sablefox");
    expect(page.url()).toContain("share=1");
  });
});
