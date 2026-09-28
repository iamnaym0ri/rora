import { expect, test } from "@playwright/test";
import { ACTIONS, buildSession, gotoPortal, installPortalMock } from "./helpers";

// A root operator creating an Admin passes through the inline step-up panel,
// which is rendered inside the create form. Its confirm button must issue the
// step-up, the execution intent and the create request — and never submit the
// surrounding form natively (a GET would put the typed password in the URL).
test("root creates an admin account through the step-up panel", async ({ page }) => {
  const posts: string[] = [];
  const navigations: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() === "POST") posts.push(path.replace(/^\/p\/[^/]+/, ""));
    if (request.isNavigationRequest()) navigations.push(new URL(request.url()).search);
  });
  await installPortalMock(page, {
    session: buildSession("root", ACTIONS.root),
    customHandlers: [({ path, request }) => (path === "/auth/execution-intent/issue" && request.method() === "POST"
      ? { status: 200, body: { intentToken: "intent-token" } } : undefined)],
  });
  await gotoPortal(page, "/accounts");
  await page.getByLabel("Username").first().fill("safety-attribution");
  await page.locator("form").first().getByLabel("Password", { exact: true }).fill("Long-Random-Password-1234567890");
  await page.getByRole("button", { name: "Create account" }).click();

  const panel = page.locator(".step-up-panel");
  await expect(panel).toBeVisible();
  await panel.getByLabel("Reason *").fill("dedicated safety-case attribution identity");
  await panel.getByLabel("Type CREATE ADMIN ACCOUNT").fill("CREATE ADMIN ACCOUNT");
  await panel.getByLabel("Password", { exact: true }).fill("Root-Password-For-Step-Up");
  await panel.getByLabel("TOTP Code").fill("123456");
  const navigationsBefore = navigations.length;
  await panel.getByRole("button", { name: "Verify and create" }).click();

  await expect(page.getByText("Account safety-attribution created.")).toBeVisible();
  expect(posts).toEqual(expect.arrayContaining(["/auth/step-up", "/auth/execution-intent/issue", "/accounts/create"]));
  expect(navigations.slice(navigationsBefore), "the confirm must not navigate or submit a form natively").toEqual([]);
});
