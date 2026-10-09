import { expect, test } from "@playwright/test";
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

// Android reports online before the new network can necessarily reach /me.
// One failed first reconnect must not strand the cold unavailable screen.
for (const answer of ["active", "banned", "anonymous"] as const) {
  test(`reconnect tolerates a transient first probe and respects ${answer}`, async ({ page }) => {
    await mockAuthenticatedApi(page);
    let reconnect = false;
    let attempts = 0;
    await page.route("**/rora/main/me", async (route) => {
      if (!reconnect || ++attempts === 1) return route.abort("internetdisconnected");
      if (answer === "banned") return route.fulfill({ status: 403, json: { code: "account_banned" } });
      if (answer === "anonymous") return route.fulfill({ status: 401, json: { code: "not_authenticated" } });
      return route.fulfill({ json: { user: { id: 1001, username: "visual_user", display_name: "Visual User" } } });
    });
    await page.goto("/main/verses");
    await expect(page.getByRole("heading", { name: "Rora can’t be reached", exact: true })).toBeVisible();
    reconnect = true;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect.poll(() => attempts, { timeout: 8000 }).toBe(2);
    if (answer === "active") await expect(page.getByRole("button", { name: "Messages", exact: true })).toBeVisible();
    if (answer === "banned") await expect(page.getByRole("heading", { name: "This account is permanently closed" })).toBeVisible();
    if (answer === "anonymous") await expect(page).toHaveURL(/\/login/);
    await page.waitForTimeout(2500);
    expect(attempts).toBe(2);
  });
}

test("an unreachable reconnect stops retrying within its bounded budget", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await page.clock.install();
  let reconnect = false;
  let attempts = 0;
  await page.route("**/rora/main/me", async route => {
    if (reconnect) attempts += 1;
    return route.abort("internetdisconnected");
  });
  await page.goto("/main/verses");
  await expect(page.getByRole("heading", { name: "Rora can’t be reached", exact: true })).toBeVisible();
  reconnect = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => attempts).toBe(1);
  for (const [advance, count] of [[2100, 2], [5100, 3], [10100, 4]]) {
    // Let each aborted request settle before advancing its next backoff.
    await page.waitForTimeout(100);
    await page.clock.fastForward(advance);
    await expect.poll(() => attempts).toBe(count);
  }
  await page.clock.fastForward(60000);
  expect(attempts).toBe(4);
  await expect(page.getByRole("heading", { name: "Rora can’t be reached", exact: true })).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
});
