import { expect, test, Page } from "@playwright/test";

// Release 2.2.17, iMac items 1, 2, 24 and 26 on the real screens (tests/fixtures/imac-2217-auth.jsx).
// Every API request is answered here; nothing leaves the browser. Set IMAC_2217_SHOTS to a folder to keep screenshots.

type Api = {
  providers: { delayMs: number; apple: boolean };
  link: null | { token: string; provider: string; identifier: string };
  birthdayNeeded: boolean;
  eligibility: "ok" | "under_age";
  requests: string[];
  completePayload: Record<string, unknown> | null;
};

async function mockApi(page: Page, overrides: Partial<Api> = {}) {
  const api: Api = {
    providers: { delayMs: 0, apple: true },
    link: null,
    birthdayNeeded: true,
    eligibility: "ok",
    requests: [],
    completePayload: null,
    ...overrides,
  };
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (!["127.0.0.1", "localhost"].includes(url.hostname)) return route.abort();
    if (!url.pathname.startsWith("/rora/")) return route.continue();
    api.requests.push(`${request.method()} ${url.pathname}`);
    switch (`${request.method()} ${url.pathname}`) {
      case "GET /rora/main/auth/providers":
        if (api.providers.delayMs) await new Promise((resolve) => setTimeout(resolve, api.providers.delayMs));
        return json({ providers: { apple: { available: api.providers.apple }, google: { available: true }, discord: { available: true } } });
      case "GET /rora/main/auth/signup/mode": return json({ mode: "public" });
      case "GET /rora/main/auth/oauth/link-context": return json(api.link ? { link: api.link } : {});
      case "DELETE /rora/main/auth/oauth/link-context": api.link = null; return json({ successful: true });
      case "GET /rora/main/csrf": return json({ token: "fixture-csrf" });
      case "POST /rora/main/auth/oauth/pending-signup": return json({ birthdayNeeded: api.birthdayNeeded });
      case "POST /rora/main/auth/signup/eligibility":
        return api.eligibility === "ok" ? json({ eligible: true })
          : json({ code: "eligibility_review_required", message: "We cannot continue this registration." }, 403);
      case "POST /rora/main/auth/oauth/complete-profile":
        api.completePayload = JSON.parse(request.postData() || "{}");
        return json({ user: { id: 41, username: "fixture" }, next: "/app" });
      case "POST /rora/main/auth/password/forgot": return json({ message: "If that email has an account, a reset code is on its way." });
      case "POST /rora/main/auth/password/reset": return json({ successful: true });
      default: return json({}, 200);
    }
  });
  return api;
}

async function shot(page: Page, name: string, project: string) {
  const dir = process.env.IMAC_2217_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${project}-${name}.png`, fullPage: false });
}

const cardHeight = (page: Page) => page.locator(".auth-entry-card").evaluate((card) => Math.round(card.getBoundingClientRect().height));

test.describe("item 26: every provider button appears at once", () => {
  for (const view of ["login", "signup"] as const) {
    test(`${view}: first-ever load holds the space, then shows all three together`, async ({ page }, info) => {
      // Long enough that a slower machine still checks the reserved state before the answer lands.
      await mockApi(page, { providers: { delayMs: 4000, apple: true } });
      await page.goto(`/tests/fixtures/imac-2217-auth.html?view=${view}`);
      const grid = page.locator(".auth-entry-oauth-grid");
      await expect(grid).toHaveCount(1);
      // Before the answer: reserved, invisible, not focusable, and no button is visible.
      await expect(grid).toHaveAttribute("aria-hidden", "true");
      await expect(grid.locator(".auth-entry-oauth-btn")).toHaveCount(3);
      for (const button of await grid.locator(".auth-entry-oauth-btn").all()) await expect(button).toBeHidden();
      const before = await cardHeight(page);
      await shot(page, `item26-${view}-reserved`, info.project.name);
      await expect(grid.locator(".auth-entry-oauth-btn.is-apple")).toBeVisible({ timeout: 5000 });
      await expect(grid).not.toHaveAttribute("aria-hidden", "true");
      // All three at once, in Rora's order, and the card did not move.
      const visible = await grid.locator(".auth-entry-oauth-btn").evaluateAll((buttons) => buttons.map((b) => b.className.match(/is-(apple|google|discord)/)?.[1]));
      expect(visible).toEqual(["apple", "google", "discord"]);
      expect(await cardHeight(page)).toBe(before);
      await shot(page, `item26-${view}-shown`, info.project.name);
    });
  }

  test("a reload starts from the remembered answer: all three visible before the server answers", async ({ page }) => {
    await mockApi(page, { providers: { delayMs: 0, apple: true } });
    await page.goto("/tests/fixtures/imac-2217-auth.html?view=login");
    await expect(page.locator(".auth-entry-oauth-btn.is-apple")).toBeVisible();
    await page.unroute("**/*");
    const api = await mockApi(page, { providers: { delayMs: 4000, apple: true } });
    await page.reload();
    // Well before the 4 s answer.
    await expect(page.locator(".auth-entry-oauth-btn")).toHaveCount(3, { timeout: 1500 });
    for (const button of await page.locator(".auth-entry-oauth-btn").all()) await expect(button).toBeVisible({ timeout: 1500 });
    expect(api.requests).toContain("GET /rora/main/auth/providers");
  });
});

test.describe("item 24: Return to login on the confirm-link step", () => {
  test("cancels the connection and shows the ordinary login with every provider", async ({ page }, info) => {
    const api = await mockApi(page, { link: { token: "fixture-link", provider: "google", identifier: "person@example.com" } });
    await page.goto("/tests/fixtures/imac-2217-auth.html?view=login");
    await expect(page.getByText("Connect Google to your Rora account")).toBeVisible();
    await expect(page.locator("#login-identifier")).toHaveValue("person@example.com");
    await expect(page.locator(".auth-entry-oauth-btn")).toHaveCount(0);
    const back = page.getByRole("button", { name: "Return to login", exact: true });
    await expect(back).toBeVisible();
    await expect(back).toHaveClass(/auth-entry-secondary-btn/);
    await shot(page, "item24-confirm-link", info.project.name);
    // Closing the notice keeps both ways out.
    await page.locator(".auth-entry-card [aria-label='Dismiss'], .auth-entry-card button[aria-label*='ismiss']").first().click();
    await expect(back).toBeVisible();
    await page.locator("#login-password").fill("typed-something");
    await back.click();
    await expect(page.locator(".auth-entry-oauth-btn")).toHaveCount(3);
    await expect(page.locator("#login-identifier")).toHaveValue("");
    await expect(page.locator("#login-password")).toHaveValue("");
    await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
    await expect(back).toHaveCount(0);
    expect(api.requests.filter((r) => r === "DELETE /rora/main/auth/oauth/link-context")).toHaveLength(1);
    await shot(page, "item24-after-return", info.project.name);
  });

  test("Continue without connecting still keeps the email", async ({ page }) => {
    await mockApi(page, { link: { token: "fixture-link", provider: "google", identifier: "person@example.com" } });
    await page.goto("/tests/fixtures/imac-2217-auth.html?view=login");
    await page.getByRole("button", { name: "Continue without connecting", exact: true }).click();
    await expect(page.locator("#login-identifier")).toHaveValue("person@example.com");
    await expect(page.locator(".auth-entry-oauth-btn")).toHaveCount(3);
  });
});

test.describe("item 2: the birthday is on the profile step", () => {
  const open = async (page: Page) => {
    await page.goto("/tests/fixtures/imac-2217-auth.html?view=complete&token=fixture-signup&via=apple");
    await expect(page.getByRole("heading", { name: "Make it yours" })).toBeVisible();
  };
  const fillProfile = async (page: Page, { birthday = true } = {}) => {
    await page.locator("#oauth-complete-username").fill("fixture_user");
    if (birthday) {
      await page.getByLabel("Birth month", { exact: true }).selectOption("01");
      await page.getByLabel("Birth day", { exact: true }).selectOption("01");
      await page.getByLabel("Birth year", { exact: true }).selectOption("1995");
    }
    await page.locator("#oauth-legal-check").check();
  };

  test("starts at the profile step with the birthday inside the profile form", async ({ page }, info) => {
    const api = await mockApi(page, { birthdayNeeded: true });
    await open(page);
    await expect(page.getByText("Apple connected · Step 2 of 2")).toBeVisible();
    await expect(page.locator("form.signup-profile-form fieldset.signup-birthday")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your account" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Edit birthday" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toHaveCount(0);
    await shot(page, "item2-profile-step", info.project.name);
    await fillProfile(page);
    await page.getByRole("button", { name: "Create account and join Rora" }).click();
    await expect.poll(() => api.completePayload).not.toBeNull();
    // The eligibility answer is in the session before completion.
    const order = api.requests.filter((r) => /eligibility|complete-profile/.test(r));
    expect(order).toEqual(["POST /rora/main/auth/signup/eligibility", "POST /rora/main/auth/oauth/complete-profile"]);
    expect(api.completePayload?.birthDate).toBe("1995-01-01");
  });

  test("a missing birthday is an error in place, and nothing is sent", async ({ page }, info) => {
    const api = await mockApi(page, { birthdayNeeded: true });
    await open(page);
    await fillProfile(page, { birthday: false });
    await page.getByRole("button", { name: "Create account and join Rora" }).click();
    await expect(page.locator("fieldset.signup-birthday .auth-entry-field-error")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Make it yours" })).toBeVisible();
    expect(api.requests.filter((r) => /eligibility|complete-profile/.test(r))).toEqual([]);
    await shot(page, "item2-missing-birthday", info.project.name);
  });

  test("an under-age answer shows the existing refusal in place and stops", async ({ page }, info) => {
    const api = await mockApi(page, { birthdayNeeded: true, eligibility: "under_age" });
    await open(page);
    await fillProfile(page);
    await page.getByRole("button", { name: "Create account and join Rora" }).click();
    await expect(page.locator("fieldset.signup-birthday").getByText("We cannot continue this registration.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create account and join Rora" })).toBeDisabled();
    expect(api.requests).not.toContain("POST /rora/main/auth/oauth/complete-profile");
    await shot(page, "item2-under-age", info.project.name);
  });

  test("a provider birthday skips the birthday entirely", async ({ page }) => {
    const api = await mockApi(page, { birthdayNeeded: false });
    await open(page);
    await expect(page.locator("fieldset.signup-birthday")).toHaveCount(0);
    await fillProfile(page, { birthday: false });
    await page.getByRole("button", { name: "Create account and join Rora" }).click();
    await expect.poll(() => api.completePayload).not.toBeNull();
    expect(api.requests).not.toContain("POST /rora/main/auth/signup/eligibility");
    expect(api.completePayload && "birthDate" in api.completePayload).toBe(false);
  });

  test("email sign-up keeps its three steps", async ({ page }) => {
    await mockApi(page);
    await page.goto("/tests/fixtures/imac-2217-auth.html?view=signup");
    await expect(page.getByText("Step 1 of 3")).toBeVisible();
  });
});

test.describe("item 1: a password reset signs you in", () => {
  const reset = async (page: Page) => {
    await page.goto("/tests/fixtures/imac-2217-auth.html?view=forgot");
    await page.locator("#forgot-email").fill("Person@Example.com");
    await page.getByRole("button", { name: "Send reset code" }).click();
    await page.locator("#forgot-code").fill("123456");
    await page.locator("#forgot-password").fill("new-password-1");
    await page.locator("#forgot-confirm").fill("new-password-1");
    await page.getByRole("button", { name: "Reset password" }).click();
  };

  for (const [mode, path] of [["ok", "/app"], ["two_factor", "/login"], ["region", "/login"], ["fail", "/login"]] as const) {
    test(`login ${mode} → ${path}`, async ({ page }) => {
      const api = await mockApi(page);
      await page.addInitScript((value) => { (window as unknown as { fixtureLoginMode: string }).fixtureLoginMode = value; }, mode);
      await reset(page);
      await expect.poll(() => page.evaluate(() => location.pathname)).toBe(path);
      if (mode === "region") expect(await page.evaluate(() => location.search)).toContain("error=region_required");
      const calls = await page.evaluate(() => (window as unknown as { fixtureCalls: unknown[] }).fixtureCalls);
      expect(calls).toEqual([{ login: ["person@example.com", "new-password-1", "login"] }]);
      expect(api.requests.indexOf("POST /rora/main/auth/password/reset")).toBeGreaterThanOrEqual(0);
    });
  }
});
