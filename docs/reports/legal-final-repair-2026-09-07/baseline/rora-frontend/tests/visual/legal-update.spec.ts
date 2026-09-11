import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mockAuthenticatedApi, mockUnauthenticatedApi } from "./helpers";

for (const [key, title, count, anchor] of [["privacy", "Privacy Policy", 14, "p7"], ["terms", "Terms of Service", 21, "t9"]] as const) {
  test(`proposed ${key} is readable, linked and has no acceptance or API activity`, async ({ page }) => {
    const requests: string[] = [];
    page.on("request", request => { if (/\/(rora|api)\//.test(new URL(request.url()).pathname)) requests.push(request.url()); });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/legal-review.html?document=${key}#${anchor}`);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.locator(".info-document-notice")).toContainText("not in force");
    const rail = page.getByRole("navigation", { name: `${title} sections`, exact: true });
    await expect(rail.getByRole("button")).toHaveCount(count);
    await expect(page.locator(`#${anchor}`)).toBeVisible();
    for (let index = 0; index < count; index++) {
      await rail.getByRole("button").nth(index).click();
      await expect(page.locator(".legal-section.is-active")).toHaveCount(1);
      await expect(page.locator(".legal-section.is-active h2")).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "Accept and Continue" })).toHaveCount(0);
    await page.goto(`/legal-review.html?document=${key}#${anchor}`);
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
    await page.screenshot({ path: `/tmp/rora-legal-update-${key}-desktop.png`, fullPage: true });
    await page.setViewportSize({ width: 320, height: 720 });
    await page.locator(".legal-contents-trigger").click();
    const last = page.getByRole("navigation", { name: `${title} mobile contents` }).getByRole("link").last();
    await last.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`#${key === "privacy" ? "p14" : "t21"}$`));
    await expect(page.locator(".legal-section h2").last()).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `/tmp/rora-legal-update-${key}-mobile.png`, fullPage: true });
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".legal-section:visible")).toHaveCount(count);
    expect(requests).toEqual([]);
  });
}

test("history and help remain public and do not record assent or bypass a gate", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await page.route("**/rora/main/legal/consent-status", route => route.fulfill({ json: { acceptedAll: false } }));
  let accepts = 0;
  await page.route("**/rora/main/legal/accept", route => { accepts++; return route.fulfill({ status: 500, json: {} }); });
  await page.goto("/main/feed");
  await page.getByRole("link", { name: "Legal history", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Legal history", exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Legal history sections", exact: true }).getByRole("button", { name: /Captured notices/ }).click();
  await page.getByRole("link", { name: "Privacy — observed notice dated 2026-03-12", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Privacy Policy", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept and Continue" })).toHaveCount(0);
  await expect(page.locator(".main-shell-root")).toHaveCount(0);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Acceptance Required" })).toBeVisible();
  await page.getByRole("link", { name: "Help, reports and privacy requests" }).click();
  await expect(page.getByRole("heading", { name: "Contact us", exact: true })).toBeVisible();
  expect(accepts).toBe(0);
});

test("anonymous history works after reload; an unknown capture falls back safely", async ({ page }) => {
  await mockUnauthenticatedApi(page);
  await page.goto("/legal/history?document=terms-2026-03-12-source#user-content");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Terms of Service", exact: true })).toBeVisible();
  await expect(page.locator(".info-document-notice")).toContainText("does not establish publication");
  await page.goto("/legal/history?document=unrecognized");
  await expect(page.getByRole("heading", { name: "Legal history", exact: true })).toBeVisible();
});

test("declining users can log out; failed logout preserves the gate and a retry", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await page.route("**/rora/main/legal/consent-status", route => route.fulfill({ json: { acceptedAll: false } }));
  let fail = true;
  await page.route("**/rora/main/logout", route => route.fulfill({ status: fail ? 503 : 200, json: {} }));
  await page.goto("/main/feed");
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("couldn’t log you out");
  await expect(page.locator(".main-shell-root")).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Acceptance Required" })).toHaveCount(0);
});
