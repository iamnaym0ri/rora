import { expect, test } from "@playwright/test";

test.describe("Rora landing page", () => {
  test("renders the hero and primary CTA on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto("/");

    await expect(
      page.getByRole("heading", {
        name: "Rora is not one social app. It is a system for building many.",
      })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Enter Rora" }).first()).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Architecture that changes what the platform can become",
      })
    ).toBeVisible();
  });

  test("stays within the mobile viewport and keeps key content visible", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "What is Rora" })).toBeVisible();

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));

    expect(overflow.scrollWidth).toBe(overflow.clientWidth);
  });

  test("contains the conversion footer and main destination", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "See the Verse architecture" }).click();

    await expect(page.getByRole("link", { name: "rorasocial.com" })).toBeVisible();
    await expect(page.getByText(/All rights reserved\./)).toBeVisible();
  });
});
