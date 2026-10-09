import { expect, test } from "./guarded-fixture";
import { mockAuthenticatedApi } from "./helpers";

// All session responses are fixtures. A reconnect may ask the existing auth
// path again, but must never bypass a restriction or invent a signed-in user.
for (const answer of ["active", "banned", "anonymous"] as const) {
  test(`cold unavailable screen retries on reconnect and respects ${answer}`, async ({ page }) => {
    await mockAuthenticatedApi(page);
    let reachable = false;
    let probes = 0;
    let release: (() => void) | undefined;
    await page.route("**/rora/main/me", async (route) => {
      probes += 1;
      if (!reachable) return route.abort("internetdisconnected");
      await new Promise<void>((resolve) => { release = resolve; });
      if (answer === "banned") return route.fulfill({ status: 403, json: { code: "account_banned" } });
      if (answer === "anonymous") return route.fulfill({ status: 401, json: { code: "not_authenticated" } });
      return route.fulfill({ json: { user: { id: 1001, username: "visual_user", display_name: "Visual User" } } });
    });
    await page.goto("/main/verses");
    await expect(page.getByRole("heading", { name: "Rora can’t be reached", exact: true })).toBeVisible();
    const before = probes;
    reachable = true;
    await page.evaluate(() => {
      for (let n = 0; n < 3; n += 1) window.dispatchEvent(new Event("online"));
    });
    await expect.poll(() => probes, { timeout: 5000 }).toBe(before + 1);
    await expect(page.locator(".main-shell")).toHaveCount(0);
    release?.();
    if (answer === "active") await expect(page.getByRole("button", { name: "Messages", exact: true })).toBeVisible();
    if (answer === "banned") await expect(page.getByRole("heading", { name: "This account is permanently closed" })).toBeVisible();
    if (answer === "anonymous") await expect(page).toHaveURL(/\/login/);
    // Once the result is authoritative, online events must not keep probing.
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForTimeout(300);
    expect(probes).toBe(before + 1);
  });
}
