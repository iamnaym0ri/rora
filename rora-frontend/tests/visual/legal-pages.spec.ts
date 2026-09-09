import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mockAuthenticatedApi, mockUnauthenticatedApi } from "./helpers";

test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: "reduce" }); });
const footerLink = (page: Page, name: string) => page.getByRole("navigation", { name: "Legal and contact" }).getByRole("link", { name, exact: true });

for (const [path, title, count] of [["/privacy", "Privacy Policy", 12], ["/terms", "Terms of Service", 14]] as const) {
  test(`${title} uses a full-width desktop section reader`, async ({ page }) => {
    await mockUnauthenticatedApi(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    const rail = page.getByRole("navigation", { name: `${title} sections` });
    const sections = page.locator(".legal-section");
    await expect(rail.getByRole("button")).toHaveCount(count);
    await expect(sections.locator("visible=true")).toHaveCount(1);
    for (let index = 0; index < count; index++) {
      await rail.getByRole("button").nth(index).click();
      await expect(rail.getByRole("button").nth(index)).toHaveAttribute("aria-current", "true");
      await expect(sections.nth(index)).toBeVisible();
      await expect(sections.locator("visible=true")).toHaveCount(1);
    }
    await expect(page.getByRole("button", { name: "Next section", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Previous section", exact: true }).click();
    await expect(sections.nth(count - 2)).toBeVisible();
    const geometry = await page.locator(".legal-reading-pane").evaluate(node => ({
      right: node.getBoundingClientRect().right, left: node.getBoundingClientRect().left,
      railRight: document.querySelector(".legal-section-rail")!.getBoundingClientRect().right,
      width: innerWidth, overflow: document.documentElement.scrollHeight > innerHeight + 1,
    }));
    expect(geometry.left).toBeGreaterThan(geometry.railRight);
    expect(geometry.right).toBeGreaterThan(geometry.width * .95);
    expect(geometry.overflow).toBe(false);
    await rail.getByRole("button").nth(1).click();
    await page.screenshot({ path: `/tmp/rora-legal-${path.slice(1)}-desktop.png`, fullPage: true });
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations).toEqual([]);
    await page.reload();
    await expect(sections.nth(1)).toBeVisible();
    await page.emulateMedia({ media: "print" });
    await expect(sections.locator("visible=true")).toHaveCount(count);
  });

  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 834, height: 1194 }, { width: 1024, height: 768 }]) {
    test(`${title} is one complete document at ${viewport.width}px`, async ({ page }) => {
      await mockUnauthenticatedApi(page);
      await page.setViewportSize(viewport);
      await page.goto(path);
      await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
      await expect(page.locator(".legal-section-rail")).toBeHidden();
      await expect(page.locator(".legal-section").locator("visible=true")).toHaveCount(count);
      expect(await page.evaluate(() => ({
        scrolls: document.querySelector(".info-scroll-body")!.scrollHeight > document.querySelector(".info-scroll-body")!.clientHeight,
        globalScroll: document.documentElement.scrollHeight > innerHeight + 1,
        horizontal: document.documentElement.scrollWidth > innerWidth + 1,
        nestedScroll: getComputedStyle(document.querySelector(".legal-reading-pane")!).overflowY,
      }))).toEqual({ scrolls: true, globalScroll: false, horizontal: false, nestedScroll: "visible" });
      const header = page.locator(".info-header");
      const headerBefore = (await header.boundingBox())!;
      const logo = (await page.getByRole("img", { name: "Rora", exact: true }).boundingBox())!;
      expect(logo.x + logo.width / 2).toBeCloseTo(viewport.width / 2, 0);
      expect(logo.width).toBe(viewport.width < 700 ? 180 : 200);
      const linkGeometry = await page.locator(".info-page-links a").evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect();
        return { top: rect.top, left: rect.left, right: rect.right, fits: node.scrollWidth <= node.clientWidth + 1 };
      }));
      expect(new Set(linkGeometry.map(rect => rect.top)).size).toBe(1);
      expect(linkGeometry.every(rect => rect.left >= 0 && rect.right <= viewport.width && rect.fits)).toBe(true);
      const firstSectionTop = (await page.locator(".legal-section").first().boundingBox())!.y;
      const trigger = page.getByRole("button", { name: `Contents · ${count} sections` });
      await trigger.click();
      const menu = page.getByRole("navigation", { name: `${title} mobile contents` });
      await expect(menu).toHaveCSS("background-color", "rgb(0, 0, 0)");
      expect((await page.locator(".legal-section").first().boundingBox())!.y).toBe(firstSectionTop);
      const menuRect = (await menu.boundingBox())!;
      expect(menuRect.y).toBeGreaterThanOrEqual(headerBefore.y + headerBefore.height);
      expect(menuRect.y + menuRect.height).toBeLessThanOrEqual(viewport.height);
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.press("ArrowDown");
      await expect(menu.getByRole("link").first()).toBeFocused();
      await page.keyboard.press("End");
      await expect(menu.getByRole("link").last()).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(menu).toHaveCount(0);
      await expect(page.locator(".legal-section h2").last()).toBeFocused();
      expect((await page.locator(".legal-section h2").last().boundingBox())!.y).toBeGreaterThanOrEqual(headerBefore.height);
      await page.locator(".legal-reading-end").scrollIntoViewIfNeeded();
      await expect(page.locator(".legal-reading-end")).toBeInViewport();
      const ending = (await page.locator(".legal-reading-end").boundingBox())!;
      expect((await page.locator(".info-footer").boundingBox())!.y).toBeGreaterThanOrEqual(ending.y + ending.height);
      expect(await header.boundingBox()).toEqual(headerBefore);
      await page.screenshot({ path: `/tmp/rora-legal-${path.slice(1)}-${viewport.width}.png`, fullPage: true });
      if (viewport.width === 390) {
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        expect(results.violations).toEqual([]);
      }
    });
  }
}

for (const link of ["Terms of Service", "Privacy Policy", "Contact us"]) {
  test(`${link} returns to the exact homepage view with browser and page Back`, async ({ page }) => {
    await mockUnauthenticatedApi(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?next=/main/verses");
    await page.getByLabel("Email or Username").fill("demo-roran");
    await page.getByRole("button", { name: "Explore Rora", exact: true }).click();
    await page.getByRole("button", { name: "Show Overview preview", exact: true }).click();
    for (const browserBack of [false, true]) {
      await footerLink(page, link).click();
      await expect(page.getByRole("heading", { name: link, exact: true })).toBeVisible();
      if (browserBack) await page.goBack(); else await page.getByRole("button", { name: "Back", exact: true }).click();
      await expect(page).toHaveURL(/\/\?next=\/main\/verses$/);
      await expect(page.getByRole("button", { name: "Explore Rora", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByRole("button", { name: "Show Overview preview", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(footerLink(page, link)).toBeFocused();
    }
    await page.getByRole("button", { name: "Show log in", exact: true }).click();
    await expect(page.getByLabel("Email or Username")).toHaveValue("demo-roran");
  });
}

test("switching policies, sections, and contact preserves the initial signup screen", async ({ page }) => {
  await mockUnauthenticatedApi(page);
  await page.goto("/register?next=/main/messages");
  await page.getByLabel("Email", { exact: true }).fill("demo@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Copper!lake-92-cloud");
  await page.getByLabel("Confirm password", { exact: true }).fill("Copper!lake-92-cloud");
  await footerLink(page, "Privacy Policy").click();
  await page.getByRole("button", { name: "Information We Collect", exact: false }).click();
  await expect(page.getByRole("heading", { name: "Information We Collect", exact: true })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Policies and support" });
  await nav.getByRole("link", { name: "Terms of Service", exact: true }).click();
  await nav.getByRole("link", { name: "Contact us", exact: true }).click();
  await expect(page.locator(".contact-email")).toHaveAttribute("href", "mailto:rora-contact@rorasocial.com");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/register\?next=\/main\/messages$/);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("demo@example.test");
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("Copper!lake-92-cloud");
  await expect(page.getByLabel("Confirm password", { exact: true })).toHaveValue("Copper!lake-92-cloud");
  expect(await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage }, history: history.state }))).not.toContain("Copper!lake-92-cloud");
});

test("OAuth birthday and consent values survive reading a policy", async ({ page }) => {
  await mockUnauthenticatedApi(page);
  await page.goto("/register/complete?token=demo&via=google&next=/main/verses");
  await page.getByLabel("Birth month", { exact: true }).selectOption("02");
  await page.getByLabel("Birth day", { exact: true }).selectOption("29");
  await page.getByLabel("Birth year", { exact: true }).selectOption("2000");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Username", { exact: true }).fill("new_roran");
  await page.getByRole("checkbox").check();
  await page.locator(".auth-entry-legal-check").getByRole("link", { name: "Terms of Service", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Terms of Service", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Make it yours" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toBeChecked();
  await page.getByRole("button", { name: "Edit birthday", exact: true }).click();
  await expect(page.getByLabel("Birth month", { exact: true })).toHaveValue("02");
  await expect(page.getByLabel("Birth day", { exact: true })).toHaveValue("29");
  await expect(page.getByLabel("Birth year", { exact: true })).toHaveValue("2000");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("checkbox")).toBeChecked();
});

test("returning-user birthday form survives contact and still gates the app", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await page.route("**/rora/main/me", route => route.fulfill({ json: { user: { id: 1001, username: "visual_user", birthdayRequired: true } } }));
  await page.goto("/main/verses");
  await page.getByLabel("Birth year", { exact: true }).selectOption("2000");
  await footerLink(page, "Contact us").click();
  await expect(page.getByRole("heading", { name: "Contact us", exact: true })).toBeVisible();
  await expect(page.locator(".main-shell-root")).toHaveCount(0);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/main\/verses$/);
  await expect(page.getByLabel("Birth year", { exact: true })).toHaveValue("2000");
  await expect(page.locator(".main-shell-root")).toHaveCount(0);
});

test("direct policy links have a safe Back fallback, including after reload", async ({ page }) => {
  await mockUnauthenticatedApi(page);
  await page.goto("/terms");
  await page.reload();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/privacy?from=register");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/register$/);
});

test("settings returns to its legal section and preserves its mounted screen", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await page.goto("/settings?section=legal");
  const link = page.getByRole("link", { name: "Open Privacy", exact: true });
  await link.scrollIntoViewIfNeeded();
  await page.locator(".main-settings-shell").evaluate(node => node.setAttribute("data-return-sentinel", "preserved"));
  await link.click();
  await expect(page.getByRole("heading", { name: "Privacy Policy", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.locator(".main-settings-shell")).toHaveAttribute("data-return-sentinel", "preserved");
  await expect(link).toBeInViewport();
  await expect(link).toBeFocused();
});

test("consent errors remain in the reader; successful acceptance returns to the origin", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await page.route("**/rora/main/legal/consent-status", route => route.fulfill({ json: { acceptedAll: false } }));
  let fail = true;
  await page.route("**/rora/main/legal/accept", route => route.fulfill({ status: fail ? 503 : 200, json: fail ? { message: "Please try again." } : { acceptedAll: true, acceptedTerms: { isCurrent: true }, acceptedPrivacy: { isCurrent: true } } }));
  await page.goto("/main/feed");
  await page.getByRole("link", { name: "Read Terms of Service" }).click();
  await page.getByRole("button", { name: "Accept and Continue", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Please try again.");
  await expect(page.getByRole("heading", { name: "Terms of Service", exact: true })).toBeVisible();
  fail = false;
  await page.getByRole("button", { name: "Accept and Continue", exact: true }).click();
  await expect(page).toHaveURL(/\/main\/feed$/);
  await expect(page.locator(".main-shell-root")).toBeVisible();
});

test("mobile readers can return from the end of the document", async ({ page }) => {
  await mockUnauthenticatedApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/register?next=/main/verses");
  await page.getByLabel("Email", { exact: true }).fill("demo@example.test");
  await footerLink(page, "Privacy Policy").click();
  const back = page.getByRole("button", { name: "Return to previous page", exact: true });
  await back.scrollIntoViewIfNeeded();
  await expect(back).toBeInViewport();
  await back.click();
  await expect(page).toHaveURL(/\/register\?next=\/main\/verses$/);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("demo@example.test");
});

test("the originating URL survives reloading a policy", async ({ page }) => {
  await mockUnauthenticatedApi(page);
  await page.goto("/login?next=/main/messages");
  await footerLink(page, "Privacy Policy").click();
  await page.reload();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?next=\/main\/messages$/);
});

test("contact is accessible and fits phones, tablets, and desktops", async ({ page }) => {
  await mockUnauthenticatedApi(page);
  for (const viewport of [{ width: 320, height: 568 }, { width: 834, height: 1194 }, { width: 1280, height: 600 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/contact");
    await expect(page.getByRole("heading", { name: "Contact us", exact: true })).toBeVisible();
    const sections = page.locator(".legal-section");
    const pane = page.getByRole("article", { name: "Contact us content" });
    const rail = page.getByRole("navigation", { name: "Contact us sections", exact: true });
    await expect(sections).toHaveCount(5);
    if (viewport.width >= 1200) {
      await expect(rail).toBeVisible();
      await expect(rail.getByRole("button")).toHaveCount(5);
      for (let index = 0; index < 5; index++) {
        const button = rail.getByRole("button").nth(index);
        await button.focus();
        await button.press("Enter");
        await expect(button).toHaveAttribute("aria-current", "true");
        await expect(sections.locator("visible=true")).toHaveCount(1);
        await expect.poll(() => pane.evaluate(node => node.scrollTop)).toBe(0);
        const section = sections.nth(index);
        await expect(section.getByRole("heading")).toBeInViewport();
        const bounds = await section.evaluate(node => ({ top: node.getBoundingClientRect().top, paneTop: node.parentElement!.getBoundingClientRect().top }));
        expect(bounds.top).toBeGreaterThanOrEqual(bounds.paneTop);
        const last = section.locator(".legal-prose > :last-child");
        await last.scrollIntoViewIfNeeded();
        await expect(last).toBeInViewport({ ratio: 1 });
      }
      expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
      await rail.getByRole("button").nth(1).click();
    } else {
      await expect(rail).toBeHidden();
      await expect(sections.locator("visible=true")).toHaveCount(5);
      await expect(pane).toHaveCSS("overflow-y", "visible");
      await page.locator(".legal-contents-trigger").click();
      await page.getByRole("navigation", { name: "Contact us mobile contents" }).getByRole("link", { name: /Copyright and other safety reports/ }).click();
      await expect(page.getByRole("heading", { name: "Copyright and other safety reports" })).toBeFocused();
      await expect(page.getByRole("heading", { name: "Copyright and other safety reports" })).toBeInViewport();
      const back = page.getByRole("button", { name: "Return to previous page", exact: true });
      await back.scrollIntoViewIfNeeded();
      await expect(back).toBeInViewport();
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `/tmp/rora-contact-${viewport.width}.png`, fullPage: true });
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations).toEqual([]);
  }
  await page.goto("/contact#intimate-image-removal");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Remove an intimate image shared without consent" })).toBeInViewport();
  await expect(page.getByRole("link", { name: "rora-contact@rorasocial.com", exact: true })).toHaveAttribute("href", "mailto:rora-contact@rorasocial.com?subject=Intimate%20image%20removal%20request");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".legal-section").locator("visible=true")).toHaveCount(5);
});
