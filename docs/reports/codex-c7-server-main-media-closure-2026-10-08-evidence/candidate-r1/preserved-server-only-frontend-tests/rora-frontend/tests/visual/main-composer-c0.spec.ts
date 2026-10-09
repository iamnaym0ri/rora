import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

// Synthetic browser coverage of the reviewed C0 slice. No live API writes.
for (const phone of [false, true]) {
  for (const held of [false, true]) {
    test(`Main create and confirmed delete (${phone ? "phone" : "desktop"}, ${held ? "review" : "published"})`, async ({ page }) => {
      await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1366, height: 900 });
      await page.route("**/*", (route) => {
        const url = new URL(route.request().url());
        return ["127.0.0.1", "localhost"].includes(url.hostname) ? route.continue() : route.abort();
      });
      await mockAuthenticatedApi(page);
      let creates = 0;
      let deletes = 0;
      let releaseDelete: (() => void) | undefined;
      await page.route("**/rora/main/content/create", async (route) => {
        expect(route.request().method()).toBe("POST");
        creates += 1;
        return route.fulfill({ status: 201, json: {
          id: 771, postType: "tweet", textContent: "C0 synthetic composer proof", visibility: "public",
          author: { userId: 1001 }, ...(held ? { review: { status: "in_review", reason: "pending_review" } } : {}),
        } });
      });
      await page.route("**/rora/main/content/771", async (route) => {
        expect(route.request().method()).toBe("DELETE");
        deletes += 1;
        if (deletes === 1) {
          await new Promise<void>((resolve) => { releaseDelete = resolve; });
          return route.fulfill({ status: 500, json: { error: "Synthetic failure" } });
        }
        return route.fulfill({ status: 200, json: { deleted: true, postId: 771 } });
      });
      await page.goto("/main/verses");
      await waitForAppReady(page, ".main-shell-root");
      if (phone) {
        await page.getByRole("button", { name: "Open menu", exact: true }).click();
        const create = page.getByRole("button", { name: "Create on Main", exact: true });
        await expect(create).toBeVisible();
        await create.click();
      } else {
        await page.locator(".main-top-create-btn").click();
      }
      const composer = page.getByRole("dialog", { name: "Create on Main", exact: true });
      await composer.getByPlaceholder("What is happening in Main?").fill("C0 synthetic composer proof");
      await composer.getByRole("button", { name: "Next", exact: true }).click();
      await composer.locator(".main-composer-footer").getByRole("button", { name: "Publish", exact: true }).click();
      await expect(page.locator(`[data-role="composer-create-${held ? "review" : "published"}"]`)).toBeVisible();
      await expect(composer.getByRole("button", { name: "Done", exact: true })).toBeFocused();
      expect(creates).toBe(1);
      if (held) await expect(composer.getByText("Posted to Main", { exact: true })).toHaveCount(0);

      await composer.getByRole("button", { name: "Delete post", exact: true }).click();
      const confirmation = page.locator('[data-role="main-post-delete-confirm"]');
      const keep = confirmation.getByRole("button", { name: "Keep it", exact: true });
      const first = phone ? page.getByRole("dialog", { name: "Delete this tweet?" }).getByRole("button", { name: "Close", exact: true }) : keep;
      await expect(first).toBeFocused();
      await expect.poll(() => page.locator(".main-shell-root > main").evaluate((node) => Boolean(node.closest("[inert]")))).toBe(true);
      await page.keyboard.press("Shift+Tab");
      await expect(confirmation.getByRole("button", { name: "Delete", exact: true })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(first).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(confirmation).toHaveCount(0);
      await expect(composer.getByRole("button", { name: "Delete post", exact: true })).toBeFocused();
      expect(deletes).toBe(0);
      await composer.getByRole("button", { name: "Delete post", exact: true }).click();
      await keep.click();
      await expect(confirmation).toHaveCount(0);
      await expect(composer.getByRole("button", { name: "Delete post", exact: true })).toBeFocused();
      expect(deletes).toBe(0);

      await composer.getByRole("button", { name: "Delete post", exact: true }).click();
      await confirmation.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(keep).toBeDisabled();
      await expect(confirmation.getByRole("button", { name: "Deleting…", exact: true })).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(confirmation).toBeVisible();
      await expect.poll(() => typeof releaseDelete).toBe("function");
      releaseDelete?.();
      await expect(confirmation.getByRole("alert")).toHaveText("Couldn't confirm deletion. Try again.");
      await expect(composer).toBeVisible();
      await confirmation.getByRole("button", { name: "Try again", exact: true }).click();
      await expect(confirmation).toHaveCount(0);
      await expect(composer).toHaveCount(0);
      expect(deletes).toBe(2);
      expect(creates).toBe(1);
    });
  }
}
