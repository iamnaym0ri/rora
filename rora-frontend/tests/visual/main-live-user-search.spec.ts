import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

test("top search narrows username matches while the user types", async ({ page }) => {
  const searchQueries: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith("/rora/main/users/search")) {
      searchQueries.push(String(url.searchParams.get("q") || ""));
    }
  });

  await page.setViewportSize({ width: 1440, height: 960 });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");
  await page.getByRole("button", { name: "Messages" }).click();
  await expect(page.locator(".main-shell-watermark span")).toHaveText("Messages");
  await page.waitForTimeout(200);

  const searchInput = page.locator(".main-top-search input");
  await expect(searchInput).toHaveAttribute("placeholder", "Search users");
  await searchInput.fill("a");

  const dropdown = page.locator(".main-user-search-dropdown");
  await expect(dropdown).toBeVisible();
  await expect(dropdown.locator(".main-search-user-row")).toHaveCount(2);
  await expect(dropdown).toContainText("@leahspikes");
  await expect(dropdown).toContainText("@mangaorbit");

  await searchInput.fill("manga");
  await expect(dropdown.locator(".main-search-user-row")).toHaveCount(1);
  await expect(dropdown).toContainText("@mangaorbit");
  await expect(dropdown).not.toContainText("@leahspikes");
  await expect.poll(() => searchQueries).toContain("a");
  await expect.poll(() => searchQueries).toContain("manga");
});
