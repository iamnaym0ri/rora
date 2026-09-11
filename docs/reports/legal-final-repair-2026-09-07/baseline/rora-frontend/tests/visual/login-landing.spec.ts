import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mockUnauthenticatedApi } from "./helpers";

test.beforeEach(async ({ page }) => {
  await mockUnauthenticatedApi(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 1920, height: 950 },
  { width: 1920, height: 900 },
  { width: 2560, height: 1080 },
  { width: 1366, height: 768 },
  { width: 1280, height: 720 },
  { width: 1024, height: 768 },
  { width: 834, height: 1194 },
  { width: 390, height: 844 },
  { width: 375, height: 667 },
  { width: 320, height: 568 },
]) {
  test(`login landing fits ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Log in", exact: true })).toBeVisible();
    const assertNoScroll = async () => {
      expect(await page.evaluate(() => ({
        horizontal: document.documentElement.scrollWidth > innerWidth + 1,
        vertical: document.documentElement.scrollHeight > innerHeight + 1,
        footerClipped: document.querySelector(".login-footer")!.getBoundingClientRect().bottom > innerHeight + 1,
      }))).toEqual({ horizontal: false, vertical: false, footerClipped: false });
    };
    await assertNoScroll();
    const formGeometry = await page.evaluate(() => {
      const form = document.querySelector(".login-form-content")!.getBoundingClientRect();
      const layout = document.querySelector(".login-layout")!.getBoundingClientRect();
      return { x: form.x + form.width / 2, y: form.y + form.height / 2, layoutY: layout.y + layout.height / 2, bottom: form.bottom };
    });
    expect(formGeometry.bottom).toBeLessThan(viewport.height);
    await page.screenshot({ path: `/tmp/rora-login-${viewport.width}.png`, fullPage: true });
    if (viewport.width >= 900) {
      expect(formGeometry.x).toBeCloseTo(viewport.width / 4, 0);
      expect(formGeometry.y).toBeCloseTo(formGeometry.layoutY, 0);
      expect((await page.locator(".login-showcase").boundingBox())!.x + (await page.locator(".login-showcase").boundingBox())!.width).toBeLessThanOrEqual(viewport.width - 40);
    } else {
      await page.getByLabel("Email or Username").fill("demo-roran");
      await page.getByRole("button", { name: "Explore Rora", exact: true }).click();
      await expect(page.getByLabel("Email or Username")).toBeHidden();
    }
    await expect(page.getByRole("heading", { name: "Discover or create a Verse for your niche!" })).toBeVisible();
    await expect(page.locator(".login-carousel-slide.is-active img")).toBeVisible();
    await assertNoScroll();
    expect(await page.locator(".login-showcase").evaluate(node => node.getBoundingClientRect().bottom <= document.querySelector(".login-footer")!.getBoundingClientRect().top)).toBe(true);
    expect(await page.locator(".login-showcase, .login-carousel, .login-layout").evaluateAll(nodes => nodes.every(node => node.scrollHeight <= node.clientHeight + 1))).toBe(true);
    if (viewport.width < 900) {
      await page.screenshot({ path: `/tmp/rora-login-${viewport.width}-explore.png`, fullPage: true });
      await page.getByRole("button", { name: "Show log in", exact: true }).click();
      await expect(page.getByLabel("Email or Username")).toHaveValue("demo-roran");
      await assertNoScroll();
    }
  });
}

test("all five previews load; keyboard navigation wraps and reduced motion stops autoplay", async ({ page }) => {
  await page.clock.install();
  await page.goto("/login");
  const carousel = page.getByRole("region", { name: "Explore Rora Main" });
  for (const title of ["Verses", "Feed", "Messages", "Overview", "Profile"]) {
    await page.getByRole("button", { name: `Show ${title} preview` }).click();
    const slide = carousel.getByRole("group", { name: new RegExp(`of 5: ${title}`) });
    await expect(slide).toBeVisible();
    await expect.poll(() => slide.locator("img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
  }
  await carousel.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("button", { name: "Show Verses preview" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("button", { name: "Show Profile preview" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Email or Username").focus();
  await page.clock.fastForward(20000);
  await expect(page.getByRole("button", { name: "Show Profile preview" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Pause automatic previews" })).toHaveCount(0);
});

test("automatic previews loop, pause on hover/focus, and resume after manual selection", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.install();
  await page.goto("/login");
  const dot = (title: string) => page.getByRole("button", { name: `Show ${title} preview` });
  await expect(dot("Verses")).toHaveAttribute("aria-pressed", "true");
  await page.clock.fastForward(6100);
  await expect(dot("Feed")).toHaveAttribute("aria-pressed", "true");
  const carousel = page.getByRole("region", { name: "Explore Rora Main" });
  await carousel.hover();
  await page.clock.fastForward(13000);
  await expect(dot("Feed")).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(0, 0);
  await carousel.focus();
  await page.clock.fastForward(13000);
  await expect(dot("Feed")).toHaveAttribute("aria-pressed", "true");
  await dot("Profile").click();
  await page.mouse.move(0, 0);
  await page.getByLabel("Email or Username").focus();
  await page.clock.fastForward(13000);
  await expect(dot("Profile")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Resume automatic previews" }).click();
  await page.mouse.move(0, 0);
  await page.getByLabel("Email or Username").focus();
  await page.clock.fastForward(6100);
  await expect(dot("Verses")).toHaveAttribute("aria-pressed", "true");
});

test("swiping changes previews without treating vertical gestures as navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByRole("button", { name: "Explore Rora", exact: true }).click();
  const viewport = page.locator(".login-carousel-viewport");
  const swipe = async (start: [number, number], end: [number, number]) => {
    await viewport.evaluate((node, { start, end }) => {
      const touch = (point: [number, number]) => new Touch({ identifier: 1, target: node, clientX: point[0], clientY: point[1] });
      node.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [touch(start)] }));
      node.dispatchEvent(new TouchEvent("touchend", { bubbles: true, changedTouches: [touch(end)] }));
    }, { start, end });
  };
  await swipe([300, 500], [100, 510]);
  await expect(page.getByRole("button", { name: "Show Feed preview" })).toHaveAttribute("aria-pressed", "true");
  await swipe([200, 500], [205, 300]);
  await expect(page.getByRole("button", { name: "Show Feed preview" })).toHaveAttribute("aria-pressed", "true");
  await expect(viewport).toHaveCSS("touch-action", "pan-y");
});

test("public homepage links work and login remains usable without WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (String(type).includes("webgl")) return null;
      return original.call(this, type, ...args);
    } as typeof original;
  });
  await page.route("**/rora/main/login", route => route.fulfill({
    status: 401,
    contentType: "application/json",
    body: JSON.stringify({ message: "Incorrect password.", code: "invalid_credentials" }),
  }));
  await page.route("**/rora/main/csrf", route => route.fulfill({ status: 200, json: { token: "test-csrf" } }));
  await page.goto("/");
  await expect(page.locator(".galaxy-container")).toBeAttached();
  await expect(page.locator(".galaxy-container canvas")).toHaveCount(0);
  await page.getByLabel("Email or Username").fill("demo-user");
  await page.getByLabel("Password", { exact: true }).fill("example-password");
  await page.getByRole("button", { name: "Show password", exact: true }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  const loginRequest = page.waitForRequest(request => request.url().endsWith("/rora/main/login"));
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  expect((await loginRequest).postDataJSON()).toEqual({ identifier: "demo-user", password: "example-password" });
  await expect(page.getByText("Incorrect password.", { exact: true })).toBeVisible();
  const footer = page.getByRole("navigation", { name: "Legal and contact" });
  await expect(footer.getByRole("link", { name: "Contact us" })).toHaveAttribute("href", "/contact");
  await footer.getByRole("link", { name: "Contact us" }).click();
  await expect(page.getByRole("link", { name: "rora-contact@rorasocial.com" })).toHaveAttribute("href", "mailto:rora-contact@rorasocial.com");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await footer.getByRole("link", { name: "Privacy Policy" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { name: "Privacy Policy", exact: true })).toBeVisible();
  await page.goBack();
  await footer.getByRole("link", { name: "Terms of Service" }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("heading", { name: "Terms of Service", exact: true })).toBeVisible();
});

test("Galaxy renders, reacts to the pointer, and handles context loss", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1366, height: 768 });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/login");
  const canvas = page.locator(".galaxy-container canvas");
  await expect(canvas).toBeVisible();
  await page.mouse.move(900, 120);
  await page.screenshot({ path: "/tmp/rora-login-galaxy.png" });
  await canvas.evaluate((node: HTMLCanvasElement) => node.getContext("webgl")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(canvas).toBeHidden();
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("login landing has no WCAG A/AA accessibility violations", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator(".login-showcase")).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("narrow homepage login and preview both pass accessibility checks", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  for (const preview of [false, true]) {
    if (preview) await page.getByRole("button", { name: "Explore Rora", exact: true }).click();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations).toEqual([]);
  }
});

test("homepage continuously adapts to window height without clipping either panel", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto("/");
  await expect(page.locator(".login-showcase")).toBeVisible();
  for (const height of [975, 925, 901, 899, 825, 769, 750, 700]) {
    await page.setViewportSize({ width: 1920, height });
    expect(await page.evaluate(() => ({
      overflow: document.documentElement.scrollHeight > innerHeight + 1,
      clipped: [".login-showcase", ".login-carousel", ".login-form-side"].some(selector => {
        const node = document.querySelector(selector)!;
        return node.scrollHeight > node.clientHeight + 1 || node.getBoundingClientRect().top < 0;
      }),
    }))).toEqual({ overflow: false, clipped: false });
  }
});

test("auth footer and action labels stay on one line on phones and tablets", async ({ page }) => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 600, height: 900 }, { width: 834, height: 1194 }]) {
    await page.setViewportSize(viewport);
    for (const path of ["/login", "/register"]) {
      await page.goto(path);
      await expect(page.getByRole("navigation", { name: "Legal and contact" })).toBeVisible();
      const result = await page.evaluate(() => {
        const pill = document.querySelector(".login-footer-pill")!;
        const rows = [...pill.children].map(node => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return [...new Set([...range.getClientRects()].map(rect => rect.top))];
        });
        return {
          rows,
          clipped: [pill, ...pill.children, ...document.querySelectorAll(".auth-entry-submit, .auth-entry-oauth-btn")]
            .some(node => node.scrollWidth > node.clientWidth + 1 || node.getBoundingClientRect().right > innerWidth + 1 || node.getBoundingClientRect().left < 0),
          overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1,
          buttonsWrap: [...document.querySelectorAll(".auth-entry-submit, .auth-entry-oauth-btn")].some(node => getComputedStyle(node).whiteSpace !== "nowrap"),
        };
      });
      expect(result.rows.every(lines => lines.length === 1)).toBe(true);
      expect(Math.max(...result.rows.flat()) - Math.min(...result.rows.flat())).toBeLessThan(2);
      expect(result).toMatchObject({ clipped: false, overflow: false, buttonsWrap: false });
    }
  }
});

test.describe("touch galaxy", () => {
  test.use({ hasTouch: true });
  test("finger drags update the stars and release settles them without blocking inputs", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.addInitScript(() => {
      const probe = { active: 0, x: .5, y: .5 };
      (window as unknown as { galaxyProbe: typeof probe }).galaxyProbe = probe;
      const names = new WeakMap<WebGLUniformLocation, string>();
      const proto = WebGLRenderingContext.prototype;
      const getLocation = proto.getUniformLocation;
      const scalar = proto.uniform1f;
      const vector = proto.uniform2fv;
      proto.getUniformLocation = function (program, name) {
        const location = getLocation.call(this, program, name);
        if (location) names.set(location, name);
        return location;
      };
      proto.uniform1f = function (location, value) {
        if (location && names.get(location) === "uMouseActiveFactor") probe.active = value;
        scalar.call(this, location, value);
      };
      proto.uniform2fv = function (location, value) {
        if (location && names.get(location) === "uMouse") { probe.x = value[0]; probe.y = value[1]; }
        vector.call(this, location, value);
      };
    });
    await page.goto("/login");
    await expect(page.locator(".galaxy-container canvas")).toBeVisible();
    const probe = () => page.evaluate(() => (window as unknown as { galaxyProbe: { active: number, x: number, y: number } }).galaxyProbe);
    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 6, y: 150 }] });
    await expect.poll(async () => (await probe()).active).toBeGreaterThan(.1);
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 330, y: 420 }] });
    await expect.poll(async () => (await probe()).x).toBeGreaterThan(.7);
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(async () => (await probe()).active).toBeLessThan(.02);
    const email = page.getByLabel("Email or Username");
    await email.tap();
    await expect(email).toBeFocused();
    await email.fill("touch-roran");
    await expect(email).toHaveValue("touch-roran");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect.poll(async () => (await probe()).active).toBe(0);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 6, y: 150 }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 330, y: 420 }] });
    await page.waitForTimeout(150);
    expect((await probe()).active).toBe(0);
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await touch.detach();
  });
});

test("short landscape phones keep the footer fixed and the full login form reachable", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/login");
  const panel = page.locator(".login-form-side");
  await expect(page.getByLabel("Email or Username")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
  expect(await panel.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
  await panel.evaluate(node => { node.scrollTop = node.scrollHeight; });
  const link = page.getByRole("link", { name: "Create an account", exact: true });
  expect(await link.evaluate(node => node.getBoundingClientRect().bottom <= document.querySelector(".login-footer")!.getBoundingClientRect().top)).toBe(true);
  await link.click();
  await expect(page).toHaveURL(/\/register$/);
});
