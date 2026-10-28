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

// The password policy is checked before the step-up: a weak password must
// never cost the operator a password + TOTP proof and an execution intent.
test("a password that misses the policy is refused before the step-up", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(new URL(request.url()).pathname.replace(/^\/p\/[^/]+/, ""));
  });
  await installPortalMock(page, { session: buildSession("root", ACTIONS.root) });
  await gotoPortal(page, "/accounts");
  await expect(page.getByText("At least 16 characters, with an uppercase letter").first()).toBeVisible();
  await page.getByLabel("Username").first().fill("sweep-account");
  await page.locator("form").first().getByLabel("Password", { exact: true }).fill("OnlyLettersLongEnough");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByRole("alert")).toHaveText("Password must contain a number; Password must contain a symbol");
  await expect(page.locator(".step-up-panel")).toHaveCount(0);
  expect(posts.filter((path) => path !== "/csrf")).toEqual([]);
});

// A refusal after the step-up is shown inside the panel, which keeps the
// operator's reason and acknowledgement instead of clearing as if it worked.
test("a create refused by the server stays visible in the step-up panel", async ({ page }) => {
  await installPortalMock(page, {
    session: buildSession("root", ACTIONS.root),
    customHandlers: [({ path, request }) => {
      if (path === "/auth/execution-intent/issue" && request.method() === "POST") return { status: 200, body: { intentToken: "intent-token" } };
      if (path === "/accounts/create" && request.method() === "POST") return { status: 400, body: { error: "Username already exists" } };
      return undefined;
    }],
  });
  await gotoPortal(page, "/accounts");
  await page.getByLabel("Username").first().fill("sweep-account");
  await page.locator("form").first().getByLabel("Password", { exact: true }).fill("Long-Random-Password-1234567890");
  await page.getByRole("button", { name: "Create account" }).click();

  const panel = page.locator(".step-up-panel");
  await panel.getByLabel("Reason *").fill("security sweep");
  await panel.getByLabel("Type CREATE ADMIN ACCOUNT").fill("CREATE ADMIN ACCOUNT");
  await panel.getByLabel("Password", { exact: true }).fill("Root-Password-For-Step-Up");
  await panel.getByLabel("TOTP Code").fill("123456");
  await panel.getByRole("button", { name: "Verify and create" }).click();

  await expect(panel.getByRole("alert")).toHaveText("Username already exists");
  await expect(panel.getByLabel("Reason *")).toHaveValue("security sweep");
  await expect(page.getByText("Account sweep-account created.")).toHaveCount(0);
});
