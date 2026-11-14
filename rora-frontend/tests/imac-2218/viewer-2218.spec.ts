import { expect, test } from "@playwright/test";

// Release 2.2.18, iMac item 9: a swipe down closes the full-screen picture; the picture follows, the black fades.
const SHOTS = process.env.IMAC_2218_SHOTS || "";

for (const black of [false, true]) test(`item 9: swipe down closes the viewer; the black fades as it follows${black ? " (a slide with its own black)" : ""}`, async ({ page }, info) => {
  await page.route("**/rora/main/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/verses/41/**", (route) => route.fulfill({ json: {} }));
  await page.goto(`/tests/fixtures/imac-2218-cards.html?view=viewer${black ? "&black=1" : ""}`);
  const dialog = page.locator("dialog.rora-post-gallery[open]");
  await expect(dialog).toBeVisible();
  const stage = page.locator(".rora-post-image-stage");
  const box = (await stage.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  // A short pull springs back.
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 30, { steps: 4 }); await page.mouse.up();
  await expect(dialog).toBeVisible();
  // A long, slow pull: mid-way the picture has moved down and shrunk, the black and the slide's black are fading,
  // and the controls have stepped aside.
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 200, { steps: 12 });
  const mid = await page.evaluate(() => {
    const d = document.querySelector("dialog.rora-post-gallery")!;
    const alpha = (c: string) => { const m = c.match(/rgba?\(([^)]+)\)/); const parts = m ? m[1].split(",").map(Number) : [0, 0, 0, 1]; return parts.length > 3 ? parts[3] : 1; };
    return { dialog: alpha(getComputedStyle(d).backgroundColor), slide: alpha(getComputedStyle(document.querySelector(".rora-post-gallery-slide")!).backgroundColor),
      close: Number(getComputedStyle(document.querySelector(".rora-image-viewer-close")!).opacity), transform: (document.querySelector(".rora-post-image-stage img") as HTMLElement).style.transform };
  });
  expect(mid.dialog).toBeLessThan(0.75); expect(mid.slide).toBe(0); expect(mid.close).toBeLessThan(1);
  expect(mid.transform).toMatch(/translate3d\(0px, 2\d\dpx, 0px\) scale\(0\.\d+\)/);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/item9-mid-pull-${black ? "black-slide" : "plain"}-${info.project.name}.png` });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => (window as unknown as { fixtureClosed?: number }).fixtureClosed || 0)).toBe(1);
});

test("item 9: a swipe up does nothing", async ({ page }) => {
  await page.route("**/rora/main/**", (route) => route.fulfill({ json: {} }));
  await page.route("**/verses/41/**", (route) => route.fulfill({ json: {} }));
  await page.goto("/tests/fixtures/imac-2218-cards.html?view=viewer");
  const stage = page.locator(".rora-post-image-stage");
  const box = (await stage.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 250, { steps: 10 }); await page.mouse.up();
  await page.waitForTimeout(400);
  await expect(page.locator("dialog.rora-post-gallery[open]")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { fixtureClosed?: number }).fixtureClosed || 0)).toBe(0);
});
