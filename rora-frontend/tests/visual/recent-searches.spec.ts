import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const STORAGE_KEY = "rora.main.recent-searches.v1:1001";

async function prepare(page: Page, width: number, count = 3) {
  await page.setViewportSize({ width, height: 844 });
  await mockAuthenticatedApi(page);
  await page.addInitScript(({ key, count }) => {
    if (sessionStorage.getItem("recent-search-fixture-ready")) return;
    sessionStorage.setItem("recent-search-fixture-ready", "true");
    localStorage.setItem(key, JSON.stringify([
      ...Array.from({ length: count }, (_, i) => ({ query: `member${i + 1}`, mode: "users" })),
      { query: "aesthetic", mode: "verses" },
    ]));
    localStorage.setItem("rora.main.recent-searches.v1:9999", JSON.stringify([{ query: "other-account", mode: "users" }]));
  }, { key: STORAGE_KEY, count });
  await page.goto("/main/feed");
  await waitForAppReady(page, ".main-feed-section");
}

async function openHistory(page: Page, width: number) {
  if (width < 768) await page.getByRole("button", { name: "Open Search users" }).click();
  else await page.locator(".main-top-search input").click();
  const history = page.getByRole("region", { name: "Recent searches" });
  await expect(history).toBeVisible();
  return history;
}

async function stored(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) || "[]"), STORAGE_KEY);
}

for (const width of [360, 390, 1024, 1440]) {
  test(`${width}px recent searches fit one to three rows and support persistent deletion`, async ({ page }, testInfo) => {
    await prepare(page, width);
    const history = await openHistory(page, width);
    const list = history.locator(".main-recent-search-list");
    for (const count of [3, 2, 1]) {
      await expect(list.locator("li")).toHaveCount(count);
      const geometry = await list.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const last = node.lastElementChild!.getBoundingClientRect();
        const host = node.closest(".main-mobile-search-sheet, .main-recent-search-dropdown")!.getBoundingClientRect();
        return {
          height: rect.height, scrollHeight: node.scrollHeight, clientHeight: node.clientHeight,
          lastBottom: last.bottom, bottom: rect.bottom, hostBottom: host.bottom,
        };
      });
      expect(geometry.scrollHeight).toBeLessThanOrEqual(geometry.clientHeight + 1);
      expect(geometry.height).toBeCloseTo(count * 50 + (count - 1) * 7, 0);
      expect(geometry.lastBottom).toBeLessThanOrEqual(geometry.bottom + 1);
      expect(geometry.bottom).toBeLessThanOrEqual(geometry.hostBottom);
      if (count === 3) await page.screenshot({ path: testInfo.outputPath("recent-searches.png") });
      if (width < 768) {
        const row = list.locator(".main-recent-search-row").first();
        await row.dispatchEvent("pointerdown", { pointerId: 1, pointerType: "touch", clientX: 220, clientY: 240 });
        await row.dispatchEvent("pointermove", { pointerId: 1, pointerType: "touch", clientX: 132, clientY: 243 });
        await row.dispatchEvent("pointerup", { pointerId: 1, pointerType: "touch", clientX: 132, clientY: 243 });
        await expect(list.locator("li").first()).toHaveClass(/is-revealed/);
        await row.dispatchEvent("click");
        await expect(page.locator(".main-mobile-search-form input")).toHaveValue("");
      }
      await list.getByRole("button", { name: /Delete recent search/ }).first().click();
    }
    expect((await stored(page)).filter((row) => row.mode === "users")).toHaveLength(0);
    expect((await stored(page)).find((row) => row.mode === "verses")?.query).toBe("aesthetic");
    await page.reload();
    await waitForAppReady(page, ".main-feed-section");
    if (width < 768) await page.getByRole("button", { name: "Open Search users" }).click();
    else await page.locator(".main-top-search input").click();
    await expect(page.getByRole("button", { name: /^Search again for member/ })).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("rora.main.recent-searches.v1:9999"))).toContain("other-account");
  });

  test(`${width}px longer recent history scrolls internally, replays searches, and clears all`, async ({ page }) => {
    await prepare(page, width, 6);
    const history = await openHistory(page, width);
    const list = history.locator(".main-recent-search-list");
    await expect(list.locator("li")).toHaveCount(6);
    const geometry = await list.evaluate((node) => ({ height: node.clientHeight, scrollHeight: node.scrollHeight }));
    expect(geometry.height).toBe(164);
    expect(geometry.scrollHeight).toBeGreaterThan(geometry.height);
    await list.evaluate((node) => { node.scrollTop = node.scrollHeight; });
    await history.getByRole("button", { name: "Search again for member6", exact: true }).click();
    const input = width < 768 ? page.locator(".main-mobile-search-form input") : page.locator(".main-top-search input");
    await expect(input).toHaveValue("member6");
    expect((await stored(page))[0].query).toBe("member6");
    expect((await stored(page)).filter((row) => row.query === "member6")).toHaveLength(1);
    await input.fill("");
    if (width >= 768) await input.click();
    await history.getByRole("button", { name: "Clear all", exact: true }).click();
    expect(await stored(page)).toEqual([]);
    await expect(page.getByRole("button", { name: /^Search again for/ })).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("rora.main.recent-searches.v1:9999"))).toContain("other-account");
  });
}

test("phone history allows native vertical scrolling and reveals deletion with a real left swipe", async ({ page }) => {
  await prepare(page, 390, 6);
  const history = await openHistory(page, 390);
  const list = history.locator(".main-recent-search-list");
  const session = await page.context().newCDPSession(page);
  const swipe = async (x: number, y: number, dx: number, dy: number) => {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let step = 1; step <= 5; step++) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ x: x + dx * step / 5, y: y + dy * step / 5 }],
      });
      await page.waitForTimeout(30);
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const rect = await list.boundingBox();
  await swipe(rect!.x + 180, rect!.y + 140, 0, -90);
  await expect.poll(() => list.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  await expect(list.locator(".is-revealed")).toHaveCount(0);
  await list.evaluate((node) => { node.scrollTop = 0; });
  await swipe(rect!.x + 230, rect!.y + 25, -100, 0);
  await expect(list.locator("li").first()).toHaveClass(/is-revealed/);
  await expect(history.getByRole("button", { name: "Delete recent search for member1", exact: true })).toBeVisible();
  await expect(page.locator(".main-mobile-search-form input")).toHaveValue("");
  await session.detach();
});

test("desktop submissions save new history, deduplicate case, and keep the storage bound", async ({ page }) => {
  await prepare(page, 1440, 20);
  const input = page.locator(".main-top-search input");
  await input.fill("member99");
  await input.press("Enter");
  expect((await stored(page))[0].query).toBe("member99");
  expect(await stored(page)).toHaveLength(20);
  await input.fill("Member99");
  await input.press("Enter");
  expect((await stored(page)).filter((row) => row.query.toLowerCase() === "member99")).toHaveLength(1);
});

test("tablet Verse search uses its own recent history and search mode", async ({ page }) => {
  await prepare(page, 1024);
  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-verses-section");
  const history = await openHistory(page, 1024);
  await expect(history.locator("li")).toHaveCount(1);
  await history.getByRole("button", { name: "Search again for aesthetic", exact: true }).click();
  await expect(page.locator(".main-top-search input")).toHaveValue("aesthetic");
  expect((await stored(page))[0]).toEqual({ query: "aesthetic", mode: "verses" });
});
