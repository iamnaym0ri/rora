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
      const sectionCount = await page.locator(".main-settings-rail-btn").count();
      expect(sectionCount).toBeGreaterThan(0);
      await expect(page.locator(".main-settings-rail-btn .main-settings-rail-icon svg")).toHaveCount(sectionCount);
      await firstSection.click();
      const card = page.locator(".main-settings-card").first();
      await expect(card).toBeVisible();
      const geometry = await page.locator(".main-settings-shell.is-phone-settings-detail").evaluate((shell) => {
        const rect = (selector: string) => shell.querySelector(selector)?.getBoundingClientRect();
        const body = rect(".main-settings-body");
        const contentShell = rect(".main-settings-content-shell");
        const scrollerNode = shell.querySelector(".main-settings-content-scroller");
        const scroller = scrollerNode?.getBoundingClientRect();
        const selectedCard = rect(".main-settings-card");
        const scrollerStyle = scrollerNode ? window.getComputedStyle(scrollerNode) : null;
        const cardStyle = shell.querySelector(".main-settings-card")
          ? window.getComputedStyle(shell.querySelector(".main-settings-card") as Element)
          : null;
        return {
          bodyWidth: body?.width || 0,
          bodyHeight: body?.height || 0,
          contentShellWidth: contentShell?.width || 0,
          contentShellHeight: contentShell?.height || 0,
          scrollerWidth: scroller?.width || 0,
          scrollerHeight: scroller?.height || 0,
          cardWidth: selectedCard?.width || 0,
          cardHeight: selectedCard?.height || 0,
          scrollerRadius: scrollerStyle?.borderRadius || "",
          scrollerBorder: scrollerStyle?.borderTopWidth || "",
          cardRadius: cardStyle?.borderRadius || "",
        };
      });
      expect(Math.abs(geometry.contentShellWidth - geometry.bodyWidth), JSON.stringify(geometry)).toBeLessThanOrEqual(1);
      expect(Math.abs(geometry.contentShellHeight - geometry.bodyHeight), JSON.stringify(geometry)).toBeLessThanOrEqual(1);
      expect(Math.abs(geometry.scrollerWidth - geometry.bodyWidth), JSON.stringify(geometry)).toBeLessThanOrEqual(1);
      expect(Math.abs(geometry.scrollerHeight - geometry.bodyHeight), JSON.stringify(geometry)).toBeLessThanOrEqual(1);
      expect(Math.abs(geometry.cardWidth - geometry.scrollerWidth), JSON.stringify(geometry)).toBeLessThanOrEqual(1);
      expect(geometry.cardHeight, JSON.stringify(geometry)).toBeGreaterThanOrEqual(geometry.scrollerHeight - 1);
      expect(geometry.scrollerRadius).toBe("0px");
      expect(geometry.scrollerBorder).toBe("0px");
      expect(geometry.cardRadius).toBe("0px");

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

  test("Verse Settings uses the same icon index and full-size phone detail", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page);
    await page.goto("/verse-settings");
    await waitForAppReady(page, ".main-verse-root-shell.is-phone-verse-settings");

    const rail = page.locator(".main-verse-root-rail");
    await expect(rail).toBeVisible();
    const sectionCount = await rail.locator(".main-verse-root-rail-btn").count();
    expect(sectionCount).toBeGreaterThan(0);
    await expect(rail.locator(".main-verse-root-rail-icon svg")).toHaveCount(sectionCount);

    await rail.getByRole("button", { name: "Data & Learning" }).click();
    const shell = page.locator(".main-verse-root-shell.is-phone-verse-settings-detail");
    await expect(shell).toBeVisible();
    await expect(page.getByRole("heading", { name: "Data & Learning", exact: true }).first()).toBeVisible();
    await expect(page.locator("#verse-settings-data")).toBeVisible();
    await expect(rail).toBeHidden();

    const geometry = await shell.evaluate((root) => {
      const rect = (selector: string) => root.querySelector(selector)?.getBoundingClientRect();
      const body = rect(".main-verse-root-body");
      const contentShell = rect(".main-verse-root-content-shell");
      const scrollerNode = root.querySelector(".main-verse-root-content-scroller");
      const scroller = scrollerNode?.getBoundingClientRect();
      const cardNode = root.querySelector(".main-verse-root-card");
      const card = cardNode?.getBoundingClientRect();
      const scrollerStyle = scrollerNode ? window.getComputedStyle(scrollerNode) : null;
      const cardStyle = cardNode ? window.getComputedStyle(cardNode) : null;
      return {
        bodyWidth: body?.width || 0,
        bodyHeight: body?.height || 0,
        contentShellWidth: contentShell?.width || 0,
        contentShellHeight: contentShell?.height || 0,
        scrollerWidth: scroller?.width || 0,
        scrollerHeight: scroller?.height || 0,
        cardWidth: card?.width || 0,
        cardHeight: card?.height || 0,
        scrollerRadius: scrollerStyle?.borderRadius || "",
        scrollerBorder: scrollerStyle?.borderTopWidth || "",
        cardRadius: cardStyle?.borderRadius || "",
      };
    });
    expect(Math.abs(geometry.contentShellWidth - geometry.bodyWidth), JSON.stringify(geometry)).toBeLessThanOrEqual(1);
    expect(Math.abs(geometry.contentShellHeight - geometry.bodyHeight), JSON.stringify(geometry)).toBeLessThanOrEqual(1);
    expect(Math.abs(geometry.scrollerWidth - geometry.bodyWidth), JSON.stringify(geometry)).toBeLessThanOrEqual(1);
    expect(Math.abs(geometry.scrollerHeight - geometry.bodyHeight), JSON.stringify(geometry)).toBeLessThanOrEqual(1);
    expect(Math.abs(geometry.cardWidth - geometry.scrollerWidth), JSON.stringify(geometry)).toBeLessThanOrEqual(1);
    expect(geometry.cardHeight, JSON.stringify(geometry)).toBeGreaterThanOrEqual(geometry.scrollerHeight - 1);
    expect(geometry.scrollerRadius).toBe("0px");
    expect(geometry.scrollerBorder).toBe("0px");
    expect(geometry.cardRadius).toBe("0px");

    await page.getByRole("button", { name: "Back to Verse settings" }).click();
    await expect(rail).toBeVisible();
  });
});
