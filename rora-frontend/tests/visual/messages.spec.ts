import { expect, test } from "@playwright/test";
import {
  DESKTOP_VIEWPORTS,
  mockAuthenticatedApi,
  snapshotName,
  stabilizeForScreenshot,
  waitForAppReady,
} from "./helpers";

test.describe("visual-messages", () => {
  for (const viewport of DESKTOP_VIEWPORTS) {
    test(`messages-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page);

      await page.goto("/app");
      await waitForAppReady(page, ".main-shell-root");

      await page.getByRole("button", { name: "Messages" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Messages", { timeout: 20000 });
      await stabilizeForScreenshot(page);

      await expect(page).toHaveScreenshot(snapshotName("messages", viewport.width, viewport.height), {
        fullPage: true,
        animations: "disabled",
      });
    });
  }
});

test("conversation header display name keeps the thin aesthetic font and transform-only hover", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });

  await page.goto("/app");
  await waitForAppReady(page, ".main-shell-root");
  await page.getByRole("button", { name: "Messages" }).click();
  await expect(page.locator(".main-thread-row").first()).toBeVisible({ timeout: 20_000 });
  await page.locator(".main-thread-row").first().click();

  const conversationOptions = page.getByRole("button", { name: "Conversation options" });
  const conversationDots = conversationOptions.locator(".lucide-ellipsis-vertical");
  await expect(conversationDots).toHaveCount(1);
  await expect(conversationOptions.locator(".lucide-ellipsis")).toHaveCount(0);
  const restingDotsTransform = await conversationDots.evaluate((node) => getComputedStyle(node).transform);
  await conversationOptions.hover();
  await expect.poll(() => conversationDots.evaluate((node) => getComputedStyle(node).transform)).not.toBe(restingDotsTransform);

  const displayName = page.locator(".main-chat-head-profile-link");
  await expect(displayName).toHaveText("leah spikes");
  const resting = await displayName.evaluate((node) => {
    const style = window.getComputedStyle(node);
    return {
      family: style.fontFamily,
      weight: style.fontWeight,
      decoration: style.textDecorationLine,
      transform: style.transform,
    };
  });
  expect(resting.family).toContain("Edu AU VIC WA NT Pre");
  expect(resting.weight).toBe("400");
  expect(resting.decoration).toBe("none");

  await displayName.hover();
  await expect(displayName).toHaveCSS("text-decoration-line", "none");
  await expect.poll(
    async () => displayName.evaluate((node) => window.getComputedStyle(node).transform),
  ).not.toBe(resting.transform);
});
