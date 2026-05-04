import { expect, test } from "@playwright/test";

test.describe("Rora landing page", () => {
  test("renders the hero and primary CTA on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto("/");

    await expect(
      page.getByRole("heading", {
        name: "Create social worlds, not just communities.",
      })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Enter Rora" }).first()).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "A ready-to-use social world. Shaped around your niche.",
      })
    ).toBeVisible();
  });

  test("stays within the mobile viewport and keeps key content visible", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Enter Rora" }).first()).toBeVisible();

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));

    expect(overflow.scrollWidth).toBe(overflow.clientWidth);
  });

  test("contains the conversion footer and main destination", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Learn more" }).click();

    await expect(page.getByRole("link", { name: "Enter Rora" }).last()).toBeVisible();
    await expect(page.getByText("© 2026 Rora")).toBeVisible();
  });
});
