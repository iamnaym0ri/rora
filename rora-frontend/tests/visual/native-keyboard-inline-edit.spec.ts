import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// Real nativeKeyboard module and browser layout. Only its native-platform
// imports and the Android IME event are substituted; no phone or API traffic.
const runtime = readFileSync(new URL("../../src/platform/nativeKeyboard.js", import.meta.url), "utf8")
  .replace('from "@capacitor/core"', 'from "./capacitor.js"');

async function openFixture(page: Page, { bodyBottom = 484, fieldTop = 390, platform = "android", native = true, form = true, auth = false } = {}) {
  await page.setViewportSize({ width: 384, height: 832 });
  await page.route("**/__keyboard/**", route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/runtime.js")) return route.fulfill({ contentType: "text/javascript", body: runtime });
    if (path.endsWith("/capacitor.js")) return route.fulfill({ contentType: "text/javascript", body: `export const Capacitor={getPlatform:()=>${JSON.stringify(platform)}};` });
    if (path.endsWith("/native.js")) return route.fulfill({ contentType: "text/javascript", body: `export const isNativeTrial=()=>${native};` });
    return route.fulfill({ contentType: "text/html", body: `<!doctype html><style>
      *{box-sizing:border-box}body{margin:0}.scroller{position:absolute;top:100px;width:384px;height:${bodyBottom - 100}px;overflow-y:auto;padding-bottom:14px}
      .spacer{height:${fieldTop - 100}px}.tail{height:900px}form{margin:0 0 0 78px;width:274px}textarea{display:block;width:274px;height:68px;margin:0;padding:0;font-size:16px}
      .actions{display:flex;gap:7px;margin-top:8px}button{height:28px;border:0;padding:0 8px}.auth-shell{position:absolute;top:${fieldTop}px}
      </style><${auth ? 'section class="auth-shell"' : 'section class="scroller"'}>
      ${auth ? '' : '<div class="spacer"></div>'}<form ${form ? 'class="main-chat-inline-edit"' : ''}>
      <textarea aria-label="Edit message">harmless fixture</textarea><div class="actions"><button type="submit">Save edit</button><button type="button">Cancel</button></div></form>${auth ? '' : '<div class="tail"></div>'}</section>
      <script type="module">import './runtime.js';window.fixtureReady=true;</script>` });
  });
  await page.goto("/__keyboard/index.html");
  await page.waitForFunction(() => (window as any).fixtureReady);
}

async function focusWithoutHarnessScroll(page: Page) {
  await page.evaluate(() => (document.querySelector("textarea") as HTMLTextAreaElement).focus({ preventScroll: true }));
}

async function keyboard(page: Page, cover: number) {
  await page.evaluate(cover => window.dispatchEvent(new CustomEvent("rora:keyboard", { detail: { cover } })), cover);
}

async function expectActionsVisible(page: Page, boundary: number) {
  await expect.poll(() => page.locator("form").evaluate(el => el.getBoundingClientRect().bottom), { timeout: 2000 }).toBeLessThanOrEqual(boundary - 15);
  for (const name of ["Save edit", "Cancel"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeEnabled();
    expect(await page.getByRole("button", { name, exact: true }).evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    })).toBe(true);
  }
}

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`inline edit includes Save/Cancel above the keyboard (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await openFixture(page);
    await focusWithoutHarnessScroll(page);
    await keyboard(page, 358);
    await expectActionsVisible(page, 474);
    await keyboard(page, 0);
    await expect(page.locator(".scroller")).toHaveCSS("padding-bottom", "14px");
  });
}

test("inline actions also clear a scroll container ending above the keyboard", async ({ page }) => {
  await openFixture(page, { bodyBottom: 410, fieldTop: 335 });
  await focusWithoutHarnessScroll(page);
  await keyboard(page, 358);
  await expectActionsVisible(page, 410);
});

test("focus while the keyboard is already open reveals the complete editor", async ({ page }) => {
  await openFixture(page);
  await keyboard(page, 358);
  await focusWithoutHarnessScroll(page);
  await expectActionsVisible(page, 474);
});

test("an already visible editor does not move or acquire temporary padding", async ({ page }) => {
  await openFixture(page, { fieldTop: 220 });
  await focusWithoutHarnessScroll(page);
  await keyboard(page, 358);
  await page.waitForTimeout(100);
  expect(await page.locator(".scroller").evaluate(el => el.scrollTop)).toBe(0);
  await expect(page.locator(".scroller")).toHaveCSS("padding-bottom", "14px");
});

test("ordinary fields keep the existing field-only reveal behavior", async ({ page }) => {
  await openFixture(page, { form: false, fieldTop: 420 });
  await focusWithoutHarnessScroll(page);
  await keyboard(page, 358);
  await expect.poll(() => page.locator("textarea").evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(459);
  await keyboard(page, 0);
  await expect(page.locator(".scroller")).toHaveCSS("padding-bottom", "14px");
});

test("auth field shift still restores when the keyboard closes", async ({ page }) => {
  await openFixture(page, { form: false, auth: true, fieldTop: 500 });
  await focusWithoutHarnessScroll(page);
  await keyboard(page, 358);
  await expect.poll(() => page.locator("textarea").evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(459);
  await keyboard(page, 0);
  await expect(page.locator(".auth-shell")).toHaveCSS("transform", "none");
});

for (const [label, platform, native] of [
  ['iOS', 'ios', true], ['browser', 'web', false], ['non-bundled Android', 'android', false],
] as const) {
  test(`${label} does not enter the Android native reveal path`, async ({ page }) => {
    await openFixture(page, { platform, native });
    await focusWithoutHarnessScroll(page);
    await keyboard(page, 358);
    await page.waitForTimeout(100);
    expect(await page.locator(".scroller").evaluate(el => el.scrollTop)).toBe(0);
    await expect(page.locator(".scroller")).toHaveCSS("padding-bottom", "14px");
  });
}
