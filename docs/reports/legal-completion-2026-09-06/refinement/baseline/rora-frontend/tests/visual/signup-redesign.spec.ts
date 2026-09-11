import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const user = { id: 1001, username: "new_roran", name: "New Roran", birthdayRequired: false };

async function mockSignup(page: Page, { returning = false, failBirthday = false } = {}) {
  let signedIn = returning;
  let birthdayRequired = returning;
  const submissions: Record<string, unknown>[] = [];
  await page.route("**/rora/main/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const respond = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path.endsWith("/csrf")) return respond({ token: "signup-test-csrf" });
    if (path.endsWith("/me")) return signedIn ? respond({ user: { ...user, birthdayRequired } }) : respond({}, 401);
    if (path.endsWith("/signup/mode")) return respond({ mode: "public" });
    if (path.endsWith("/signup/start")) return respond({ signupToken: "signup-demo-token" });
    if (path.endsWith("/signup/verify-email")) return respond({ verified: true });
    if (path.endsWith("/complete-profile")) {
      submissions.push(route.request().postDataJSON());
      signedIn = true;
      return respond({ user }, 201);
    }
    if (path.endsWith("/complete-birthday")) {
      submissions.push(route.request().postDataJSON());
      if (failBirthday) return respond({ message: "Please try saving again." }, 503);
      birthdayRequired = false;
      return respond({ birthdayRequired: false });
    }
    if (path.endsWith("/legal/consent-status")) return respond({ acceptedAll: true });
    return respond({});
  });
  return submissions;
}

async function birthday(page: Page, year = "2000", month = "02", day = "29") {
  await page.getByLabel("Birth month", { exact: true }).selectOption(month);
  await page.getByLabel("Birth day", { exact: true }).selectOption(day);
  await page.getByLabel("Birth year", { exact: true }).selectOption(year);
}

async function expectFits(page: Page) {
  expect(await page.locator(".signup-card").evaluate(node => {
    const nodes = [node, ...node.querySelectorAll("input, select, button")];
    return nodes.every(element => {
      const rect = element.getBoundingClientRect();
      return rect.width === 0 || (rect.left >= 0 && rect.right <= window.innerWidth + 1 && rect.top >= 0 && rect.bottom <= window.innerHeight + 1);
    });
  })).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
  expect(await page.locator(".signup-card").evaluate(node => getComputedStyle(node).backgroundColor)).toBe("rgb(0, 0, 0)");
  await expect(page.locator(".login-footer-pill").getByText(/© \d{4} rorasocial/)).toBeVisible();
  expect(await page.locator(".login-footer-pill").evaluate(node => node.getBoundingClientRect().bottom <= innerHeight + 1)).toBe(true);
  await expect(page.getByRole("navigation", { name: "Legal and contact" })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000);
  await page.emulateMedia({ reducedMotion: "reduce" });
});

for (const viewport of [{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 390, height: 844 }, { width: 834, height: 1194 }, { width: 1024, height: 768 }, { width: 1440, height: 1000 }]) {
  test(`email signup from start to automatic login at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const submissions = await mockSignup(page);
    await page.goto("/register?next=/main/verses");
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await expect(page.getByText("Step 1 of 3", { exact: true })).toBeVisible();
    await expect(page.getByRole("list", { name: "Account setup progress" }).locator("li")).toHaveCount(3);
    await expectFits(page);
    const google = page.getByRole("button", { name: "Sign up with Google", exact: true });
    const discord = page.getByRole("button", { name: "Sign up with Discord", exact: true });
    await expect(google).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(discord).toHaveCSS("background-color", "rgb(88, 101, 242)");
    expect((await discord.boundingBox())!.y).toBeGreaterThanOrEqual((await google.boundingBox())!.y + (await google.boundingBox())!.height);
    await page.screenshot({ path: `/tmp/rora-signup-${viewport.width}-account.png`, fullPage: true });
    await page.getByLabel("Email", { exact: true }).fill("demo@example.test");
    await page.getByLabel("Password", { exact: true }).fill("test-password-123");
    await page.getByLabel("Confirm password", { exact: true }).fill("test-password-123");
    await birthday(page);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    await expectFits(page);
    await page.screenshot({ path: `/tmp/rora-signup-${viewport.width}-verify.png`, fullPage: true });
    await page.getByLabel("Verification Code", { exact: true }).fill("123456");
    await page.getByRole("button", { name: "Verify", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Make it yours" })).toBeVisible();
    await expectFits(page);
    await page.getByLabel("Username", { exact: true }).fill("new_roran");
    await page.getByLabel("Display Name (optional)").fill("New Roran");
    await page.screenshot({ path: `/tmp/rora-signup-${viewport.width}-profile.png`, fullPage: true });
    await expect(page.getByText("Step 3 of 3", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Birth month", { exact: true })).toHaveCount(0);
    await expectFits(page);
    await page.screenshot({ path: `/tmp/rora-signup-${viewport.width}-consent.png`, fullPage: true });
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account and join Rora" }).click();
    await expect(page).toHaveURL(/\/main\/verses$/);
    await expect(page.locator(".signup-page")).toHaveCount(0);
    expect(submissions[0]).toMatchObject({ birthDate: "2000-02-29", username: "new_roran", acceptedTerms: true, acceptedPrivacy: true });
    expect(await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }))).not.toContain("2000-02-29");
  });

  test(`social signup completion and birthday at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const submissions = await mockSignup(page);
    await page.goto("/register/complete?token=oauth-demo-token&via=google&next=/main/messages");
    await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
    await expect(page.getByText("Google connected", { exact: false })).toBeVisible();
    await expectFits(page);
    await birthday(page);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Make it yours" })).toBeVisible();
    await page.getByLabel("Username", { exact: true }).fill("new_roran");
    await expectFits(page);
    await page.getByRole("checkbox").check();
    await page.screenshot({ path: `/tmp/rora-signup-${viewport.width}-social.png`, fullPage: true });
    await page.getByRole("button", { name: "Create account and join Rora" }).click();
    await expect(page).toHaveURL(/\/main\/messages$/);
    expect(submissions[0]).toMatchObject({ signupToken: "oauth-demo-token", birthDate: "2000-02-29" });
  });

  test(`returning users complete birthday before entering at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const submissions = await mockSignup(page, { returning: true });
    await page.goto("/main/verses");
    await expect(page.getByRole("heading", { name: "When’s your birthday?" })).toBeVisible();
    await expect(page.locator(".main-shell-root")).toHaveCount(0);
    await expectFits(page);
    await page.screenshot({ path: `/tmp/rora-signup-${viewport.width}-birthday.png`, fullPage: true });
    await birthday(page);
    await page.getByRole("button", { name: "Save and continue" }).click();
    await expect(page.locator(".signup-page")).toHaveCount(0);
    expect(submissions).toEqual([{ birthDate: "2000-02-29" }]);
    await page.reload();
    await expect(page.locator(".main-shell-root")).toBeVisible();
    await expect(page.getByRole("heading", { name: "When’s your birthday?" })).toHaveCount(0);
  });
}

test("invalid birthday and failed save keep returning users on the completion screen", async ({ page }) => {
  const submissions = await mockSignup(page, { returning: true, failBirthday: true });
  await page.goto("/main/feed");
  await birthday(page, "2001", "02", "29");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("alert")).toContainText("valid birthday");
  expect(submissions).toEqual([]);
  await birthday(page, "2020", "01", "01");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("alert")).toContainText("at least 16");
  expect(submissions).toEqual([]);
  await birthday(page);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("alert")).toContainText("Please try saving again.");
  await expect(page.getByRole("heading", { name: "When’s your birthday?" })).toBeVisible();
});

test("birthday completion permits reading policies without dismissing the requirement", async ({ page }) => {
  await mockSignup(page, { returning: true });
  await page.goto("/main/feed");
  await page.getByRole("link", { name: "Privacy Policy", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Privacy Policy", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "When’s your birthday?" })).toBeVisible();
});

test("signup fits a narrow phone and passes accessibility checks", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockSignup(page);
  await page.goto("/register/complete?token=demo&via=discord");
  await birthday(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Make it yours" })).toBeVisible();
  await expectFits(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("backer-key errors leave the optional field open for correction", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockSignup(page);
  await page.route("**/rora/main/auth/oauth/complete-profile", route => route.fulfill({
    status: 400, json: { code: "invalid_backer_key", message: "That backer key is not valid." },
  }));
  await page.goto("/register/complete?token=demo&via=discord");
  await birthday(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Username", { exact: true }).fill("new_roran");
  await page.getByText("Have a backer key?", { exact: true }).click();
  const backer = page.getByLabel("Backer key (optional)");
  await backer.fill("old-key");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account and join Rora" }).click();
  await expect(page.getByText("That backer key is not valid.")).toBeVisible();
  await expectFits(page);
  await backer.fill("corrected-key");
  await expect(backer).toBeVisible();
  await expect(backer).toHaveValue("corrected-key");
});

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
  test(`account errors are inline, correctable, and fit at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockSignup(page);
    const attempts: unknown[] = [];
    page.on("request", request => {
      if (request.url().endsWith("/signup/start")) attempts.push(request.postDataJSON());
    });
    await page.goto("/register");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.locator(".signup-account-form [aria-invalid=true]")).toHaveCount(6);
    await expect(page.getByLabel("Email", { exact: true })).toBeFocused();
    for (const field of ["signup-email", "signup-password", "signup-confirm-password"]) {
      await expect(page.locator(`#${field}`)).toHaveCSS("border-color", "rgb(255, 107, 107)");
      await expect(page.locator(`#${field}`)).toHaveCSS("box-shadow", "none");
      await expect(page.locator(`#${field}-error`)).toHaveCSS("color", "rgb(255, 107, 107)");
      expect((await page.locator(`#${field}-error`).boundingBox())!.y).toBeGreaterThan((await page.locator(`#${field}`).boundingBox())!.y);
    }
    await expectFits(page);
    await page.screenshot({ path: `/tmp/rora-signup-${viewport.width}-errors.png`, fullPage: true });
    expect(attempts).toEqual([]);
    await page.getByLabel("Email", { exact: true }).fill("invalid-email");
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page.getByLabel("Confirm password", { exact: true }).fill("different");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.locator("#signup-email-error")).toHaveText("Enter a valid email.");
    await expect(page.locator("#signup-password-error")).toHaveText("Use 8+ characters.");
    await expect(page.locator("#signup-confirm-password-error")).toHaveText("Passwords don't match.");
    await expectFits(page);
    expect(attempts).toEqual([]);
    const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(accessibility.violations).toEqual([]);
    await page.getByLabel("Email", { exact: true }).fill("demo@example.test");
    await page.getByLabel("Password", { exact: true }).fill("Copper!lake-92-cloud");
    await page.getByLabel("Confirm password", { exact: true }).fill("Copper!lake-92-cloud");
    await birthday(page);
    await expect(page.locator(".signup-account-form [aria-invalid=true]")).toHaveCount(0);
    await expectFits(page);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    expect(attempts).toEqual([{ email: "demo@example.test", password: "Copper!lake-92-cloud" }]);
  });
}

for (const viewport of [{ width: 320, height: 568 }, { width: 1440, height: 1000 }]) {
  test(`password confirmation validates on blur and stays current at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockSignup(page);
    const posts: string[] = [];
    page.on("request", request => { if (request.method() === "POST") posts.push(request.url()); });
    await page.goto("/register");
    const password = page.getByLabel("Password", { exact: true });
    const confirmation = page.getByLabel("Confirm password", { exact: true });
    const error = page.locator("#signup-confirm-password-error");

    await confirmation.focus();
    await page.getByLabel("Email", { exact: true }).focus();
    await expect(error).toHaveCount(0);
    await password.fill("Comet!river-92");
    await confirmation.fill("Different!river-92");
    await expect(error).toHaveCount(0);
    await confirmation.press("Tab");
    await expect(error).toHaveText("Passwords don't match.");
    await expect(confirmation).toHaveAttribute("aria-invalid", "true");
    await expect(confirmation).toHaveCSS("border-color", "rgb(255, 107, 107)");
    await expect(error).toHaveCSS("color", "rgb(255, 107, 107)");
    await expectFits(page);

    await confirmation.fill("Still!different-92");
    await expect(error).toHaveText("Passwords don't match.");
    await confirmation.press("Tab");
    await expect(error).toHaveText("Passwords don't match.");
    await confirmation.fill("Comet!river-92");
    await expect(error).toHaveCount(0);
    await expect(confirmation).toHaveAttribute("aria-invalid", "false");

    // Changing the original password must invalidate an already checked pair.
    await password.fill("Orbit!river-92");
    await password.press("Tab");
    await expect(error).toHaveText("Passwords don't match.");
    await password.fill("Comet!river-92");
    await expect(error).toHaveCount(0);
    await confirmation.fill("comet!river-92");
    await expect(error).toHaveText("Passwords don't match.");
    await confirmation.fill("Comet!river-92 ");
    await expect(error).toHaveText("Passwords don't match.");
    await confirmation.fill("");
    await confirmation.press("Tab");
    await expect(error).toHaveText("Confirm password.");
    await confirmation.fill("Comet!river-92");
    await expect(error).toHaveCount(0);
    await expectFits(page);
    expect(posts).toEqual([]);
  });
}

test("signup link matches homepage pink, focus has one border, and strength updates locally", async ({ page }) => {
  await mockSignup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  const pink = await page.getByRole("link", { name: "Create an account", exact: true }).evaluate(node => getComputedStyle(node).color);
  await page.getByRole("link", { name: "Create an account", exact: true }).click();
  await expect(page.locator(".auth-entry-footer-copy a")).toHaveCSS("color", pink);
  const password = page.getByLabel("Password", { exact: true });
  await password.focus();
  await expect(password).toHaveCSS("border-color", "rgb(255, 255, 255)");
  await expect(password).toHaveCSS("outline-style", "none");
  await expect(password).toHaveCSS("box-shadow", "none");
  const postRequests: string[] = [];
  page.on("request", request => { if (request.method() === "POST") postRequests.push(request.url()); });
  const meter = page.getByRole("meter", { name: "Password strength" });
  await expect(meter).toHaveCount(0);
  for (const [value, label] of [["a", "Weak"], ["P@ssw0rd!123456", "Weak"], ["cedarlakeoak", "Fair"], ["H7$jkLm9", "Fair"], ["H7$jkLm9q", "Strong"], ["Cedar-lake!88", "Strong"], ["Copper!lake-92-cloud", "Strong"]]) {
    await password.fill(value);
    await expect(meter).toHaveAttribute("aria-valuetext", label);
    await expectFits(page);
  }
  expect(postRequests).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }))).not.toContain("Copper!lake-92-cloud");
  await page.screenshot({ path: "/tmp/rora-signup-strength.png", fullPage: true });
  const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(accessibility.violations).toEqual([]);
  await password.fill("");
  await expect(meter).toHaveCount(0);
  await expect(page.getByText("At least 8 characters.")).toBeVisible();
});

for (const social of [false, true]) {
  test(`missing values show inline errors through ${social ? "social" : "email"} setup`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const submissions = await mockSignup(page);
    await page.goto(social ? "/register/complete?token=demo&via=google" : "/register");
    await expect(page.locator(".signup-birthday-note")).toHaveText("Not public");
    await expect(page.locator(".signup-intro-copy")).not.toContainText("16+");
    await expect(page.locator(".signup-birthday [id$='-hint']")).not.toContainText("16");
    if (!social) {
      await page.getByLabel("Email", { exact: true }).fill("demo@example.test");
      await page.getByLabel("Password", { exact: true }).fill("Copper!lake-92-cloud");
      await page.getByLabel("Confirm password", { exact: true }).fill("Copper!lake-92-cloud");
    }
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.locator(".signup-birthday [aria-invalid=true]")).toHaveCount(3);
    await expect(page.getByText("Enter your full birthday.", { exact: true })).toBeVisible();
    await expectFits(page);
    await birthday(page);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    if (!social) {
      for (const value of ["", "123"]) {
        await page.getByLabel("Verification Code", { exact: true }).fill(value);
        await page.getByRole("button", { name: "Verify", exact: true }).click();
        await expect(page.locator("#signup-code-error")).toHaveText("Enter the 6-digit code from your email.");
        await expect(page.locator("#signup-code")).toHaveAttribute("aria-invalid", "true");
        await expectFits(page);
      }
      await page.getByLabel("Verification Code", { exact: true }).fill("123456");
      await page.getByRole("button", { name: "Verify", exact: true }).click();
    }
    await page.getByRole("button", { name: "Create account and join Rora" }).click();
    await expect(page.getByLabel("Username", { exact: true })).toHaveAttribute("aria-invalid", "true");
    await expectFits(page);
    await page.getByLabel("Username", { exact: true }).fill("new_roran");
    await page.getByRole("button", { name: "Create account and join Rora" }).click();
    await expect(page.getByRole("checkbox")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator(".auth-entry-field-error")).toHaveCount(1);
    await expectFits(page);
    expect(submissions).toEqual([]);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Create account and join Rora" }).click();
    await expect(page.locator(".signup-page")).toHaveCount(0);
    expect(submissions).toHaveLength(1);
  });
}

test("Account rejects invalid or underage birthdays before requesting an email code", async ({ page }) => {
  const submissions = await mockSignup(page);
  const starts: unknown[] = [];
  page.on("request", request => { if (request.url().endsWith("/signup/start")) starts.push(request.postDataJSON()); });
  await page.goto("/register");
  await page.getByLabel("Email", { exact: true }).fill("demo@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Copper!lake-92-cloud");
  await page.getByLabel("Confirm password", { exact: true }).fill("Copper!lake-92-cloud");
  for (const [year, month, day, error] of [
    ["2001", "02", "29", "Enter a valid birthday."],
    [String(new Date().getUTCFullYear() - 8), "01", "01", "You must be at least 16 to use Rora."],
  ]) {
    await birthday(page, year, month, day);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText(error);
    await expect(page.getByText("Step 1 of 3", { exact: true })).toBeVisible();
    expect(starts).toEqual([]);
    expect(submissions).toEqual([]);
  }
  await birthday(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Step 2 of 3", { exact: true })).toBeVisible();
  expect(starts).toEqual([{ email: "demo@example.test", password: "Copper!lake-92-cloud" }]);
  expect(await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }))).not.toContain("2000-02-29");
});

for (const resumeStep of [2, 3]) {
  test(`refresh recollects birthday in Account and resumes step ${resumeStep} without restarting signup`, async ({ page }) => {
    await mockSignup(page);
    const starts: string[] = [];
    const verifications: string[] = [];
    page.on("request", request => {
      if (request.url().endsWith("/signup/start")) starts.push(request.url());
      if (request.url().endsWith("/signup/verify-email")) verifications.push(request.url());
    });
    await page.goto("/register");
    await page.getByLabel("Email", { exact: true }).fill("demo@example.test");
    await page.getByLabel("Password", { exact: true }).fill("Copper!lake-92-cloud");
    await page.getByLabel("Confirm password", { exact: true }).fill("Copper!lake-92-cloud");
    await birthday(page);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    if (resumeStep === 3) {
      await page.getByLabel("Verification Code", { exact: true }).fill("123456");
      await page.getByRole("button", { name: "Verify", exact: true }).click();
      await page.getByLabel("Username", { exact: true }).fill("retained_roran");
      await page.getByRole("checkbox").check();
    }
    await expect(page.getByText(`Step ${resumeStep} of 3`, { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
    await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
    await expect(page.getByLabel("Birth year", { exact: true })).toHaveValue("");
    await birthday(page);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByText(`Step ${resumeStep} of 3`, { exact: true })).toBeVisible();
    expect(starts).toHaveLength(1);
    expect(verifications).toHaveLength(resumeStep === 3 ? 1 : 0);
    if (resumeStep === 3) {
      await expect(page.getByLabel("Username", { exact: true })).toHaveValue("retained_roran");
      await expect(page.getByRole("checkbox")).toBeChecked();
      await page.getByRole("button", { name: "Edit birthday", exact: true }).click();
      await expect(page.getByLabel("Birth year", { exact: true })).toHaveValue("2000");
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(page.getByLabel("Username", { exact: true })).toHaveValue("retained_roran");
    }
  });
}

test("old fourth-step drafts resume in the three-step flow and save the birthday", async ({ page }) => {
  const submissions = await mockSignup(page);
  await page.addInitScript(() => {
    sessionStorage.setItem("rora:signup:register:draft:v1", JSON.stringify({
      step: 4, signupToken: "legacy-signup-token", email: "demo@example.test", username: "legacy_roran",
      legalAccepted: true, updatedAt: Date.now(),
    }));
  });
  await page.goto("/register");
  await expect(page.getByText("Step 1 of 3", { exact: true })).toBeVisible();
  await birthday(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Step 3 of 3", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Username", { exact: true })).toHaveValue("legacy_roran");
  await page.getByRole("button", { name: "Create account and join Rora" }).click();
  await expect(page.locator(".signup-page")).toHaveCount(0);
  expect(submissions[0]).toMatchObject({ signupToken: "legacy-signup-token", username: "legacy_roran", birthDate: "2000-02-29" });
});

test("a server birthday error returns social signup to Account without losing the profile", async ({ page }) => {
  const submissions = await mockSignup(page);
  let first = true;
  await page.route("**/rora/main/auth/oauth/complete-profile", route => {
    if (!first) return route.fallback();
    first = false;
    return route.fulfill({ status: 400, json: { code: "invalid_birth_date", message: "Please check your birthday." } });
  });
  await page.goto("/register/complete?token=demo&via=google&next=/main/messages");
  await birthday(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Username", { exact: true }).fill("new_roran");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account and join Rora" }).click();
  await expect(page.getByText("Please check your birthday.", { exact: true })).toBeVisible();
  await expect(page.getByText("Google connected · Step 1 of 3", { exact: true })).toBeVisible();
  await birthday(page, "2001", "03", "01");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByLabel("Username", { exact: true })).toHaveValue("new_roran");
  await expect(page.getByRole("checkbox")).toBeChecked();
  await page.getByRole("button", { name: "Create account and join Rora" }).click();
  await expect(page).toHaveURL(/\/main\/messages$/);
  expect(submissions[0]).toMatchObject({ username: "new_roran", birthDate: "2001-03-01" });
});

test("refresh preserves the social profile and consent while recollecting birthday in Account", async ({ page }) => {
  await mockSignup(page);
  await page.goto("/register/complete?token=demo&via=discord");
  await birthday(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Username", { exact: true }).fill("social_roran");
  await page.getByLabel("Display Name (optional)").fill("Social Roran");
  await page.getByRole("checkbox").check();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your account", exact: true })).toBeVisible();
  await expect(page.getByLabel("Birth year", { exact: true })).toHaveValue("");
  await birthday(page);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByLabel("Username", { exact: true })).toHaveValue("social_roran");
  await expect(page.getByLabel("Display Name (optional)")).toHaveValue("Social Roran");
  await expect(page.getByRole("checkbox")).toBeChecked();
});
