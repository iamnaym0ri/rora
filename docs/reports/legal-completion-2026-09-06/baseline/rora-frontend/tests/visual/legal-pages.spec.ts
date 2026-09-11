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
        scrolls: document.documentElement.scrollHeight > innerHeight,
        horizontal: document.documentElement.scrollWidth > innerWidth + 1,
        nestedScroll: getComputedStyle(document.querySelector(".legal-reading-pane")!).overflowY,
      }))).toEqual({ scrolls: true, horizontal: false, nestedScroll: "visible" });
      await page.locator(".legal-reading-end").scrollIntoViewIfNeeded();
      await expect(page.locator(".legal-reading-end")).toBeInViewport();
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
  await expect(page.getByRole("link", { name: "rora-contact@rorasocial.com" })).toHaveAttribute("href", "mailto:rora-contact@rorasocial.com");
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
  for (const viewport of [{ width: 320, height: 568 }, { width: 834, height: 1194 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/contact");
    await expect(page.getByRole("heading", { name: "Contact us", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `/tmp/rora-contact-${viewport.width}.png`, fullPage: true });
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations).toEqual([]);
  }
});
