import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

async function preparePhoneSettings(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  // No spec-local settings override needed: the shared **/rora/main/** catch-all
  // resolves GET /rora/main/settings to {} which the settings hook normalizes to
  // schema defaults, so the dense phone index renders with real controls.
  await page.goto("/settings");
  await waitForAppReady(page, ".main-settings-shell.is-phone-settings");
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => {
    const shell = document.querySelector(".main-settings-shell");
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      shellClientWidth: (shell as HTMLElement)?.clientWidth || 0,
      shellScrollWidth: (shell as HTMLElement)?.scrollWidth || 0,
    };
  });
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.shellScrollWidth).toBeLessThanOrEqual(metrics.shellClientWidth + 1);
}

test.describe("mobile-settings-phase5", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`settings index phone-safe ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await preparePhoneSettings(page, viewport);

      await expect(page.locator(".main-settings-shell.is-phone-settings")).toBeVisible();

      // Phone opens on the compact section index; selecting a section reveals
      // its cards without ever borrowing the desktop two-column layout.
      const firstSection = page.locator(".main-settings-rail-btn").first();
      await expect(firstSection).toBeVisible();
      await firstSection.click();
      const card = page.locator(".main-settings-card").first();
      await expect(card).toBeVisible();
      const widths = await card.evaluate((node) => ({
        cardWidth: node.getBoundingClientRect().width,
        viewportWidth: document.documentElement.clientWidth,
      }));
      expect(widths.cardWidth).toBeLessThanOrEqual(widths.viewportWidth + 1);

      await expectNoHorizontalOverflow(page);
    });
  }

  test("settings index rows fit width", async ({ page }) => {
    await preparePhoneSettings(page, { width: 360, height: 740 });
    await page.locator(".main-settings-rail-btn").first().click();

    const rows = page.locator(".main-settings-row");
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < Math.min(count, 8); i += 1) {
      const widths = await rows.nth(i).evaluate((node) => ({
        rowWidth: node.getBoundingClientRect().width,
        viewportWidth: document.documentElement.clientWidth,
      }));
      expect(widths.rowWidth).toBeLessThanOrEqual(widths.viewportWidth + 1);
    }
  });

  test("privacy group opens and exposes real controls", async ({ page }) => {
    await preparePhoneSettings(page, { width: 390, height: 844 });

    await page.locator(".main-settings-rail").getByRole("button", { name: "Privacy" }).click();

    const privacyCard = page.locator("#settings-privacy");
    await expect(privacyCard).toBeVisible();
    // Profile visibility + friend-request policy + online status are first-class.
    await expect(page.getByText("Profile Visibility")).toBeVisible();
    await expect(page.getByText("Friend Request Policy")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("a toggle control is touch-safe", async ({ page }) => {
    await preparePhoneSettings(page, { width: 390, height: 844 });
    await page.locator(".main-settings-rail").getByRole("button", { name: /Privacy/ }).click();

    const toggle = page.locator(".main-settings-toggle-switch").first();
    await expect(toggle).toBeVisible();
    const size = await toggle.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    });
    expect(size.height).toBeGreaterThanOrEqual(28);
    expect(size.width).toBeGreaterThanOrEqual(44);
  });

  test("connected accounts, legal and session rows are reachable", async ({ page }) => {
    await preparePhoneSettings(page, { width: 390, height: 844 });

    await page.locator(".main-settings-rail").getByRole("button", { name: /Connected Accounts/ }).click();
    await expect(page.locator("#settings-connected-accounts")).toBeVisible();
    await expect(page.getByText("Discord", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Back to settings" }).click();
    await page.locator(".main-settings-rail").getByRole("button", { name: /Legal/ }).click();
    await expect(page.getByRole("link", { name: /Open Terms/ })).toBeVisible();

    await page.getByRole("button", { name: "Back to settings" }).click();
    await page.locator(".main-settings-rail").getByRole("button", { name: /Sessions & Password/ }).click();
    const logout = page.getByRole("button", { name: /Log Out/ });
    await expect(logout).toBeVisible();
    const widths = await logout.evaluate((node) => ({
      right: node.getBoundingClientRect().right,
      left: node.getBoundingClientRect().left,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(widths.right).toBeLessThanOrEqual(widths.viewportWidth + 1);
    expect(widths.left).toBeGreaterThanOrEqual(-1);
    await expectNoHorizontalOverflow(page);
  });
});
