import { expect, test } from "@playwright/test";

test.describe("Rora waitlist landing page", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test("renders mobile-first without horizontal overflow and keeps email above the fold", async ({ page }) => {
    await page.goto("./");

    await expect(page.getByRole("heading", { name: "Can’t join Rora yet?" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "https://rorasocial.com/login");
    await expect(page.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "https://rorasocial.com/privacy");
    await expect(page.getByLabel("Email")).toBeVisible();

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);

    expect(scrollWidth).toBe(clientWidth);
  });

  test("keeps optional details collapsed by default and reveals them on demand", async ({ page }) => {
    await page.goto("./");

    await expect(page.getByLabel("Name")).toBeHidden();
    await page.getByTestId("optional-toggle").click();
    await expect(page.getByLabel("Name")).toBeVisible();
    await expect(page.getByLabel("Instagram handle")).toBeVisible();
    await expect(page.getByLabel("What would you most like to do on Rora?")).toBeVisible();
  });

  test("shows success state after a 201 submission", async ({ page }) => {
    await page.route("**/waitlist", async (route) => {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true }),
      });
    });

    await page.goto("./");
    await page.getByLabel("Email").fill("person@example.com");
    await page.getByTestId("submit-button").click();

    await expect(page.getByTestId("success-state")).toBeVisible();
    await expect(page.getByText("You’re on the list.")).toBeVisible();
  });

  test("treats already registered as the same success state", async ({ page }) => {
    await page.route("**/waitlist", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ already_registered: true }),
      });
    });

    await page.goto("./");
    await page.getByLabel("Email").fill("person@example.com");
    await page.getByTestId("submit-button").click();

    await expect(page.getByTestId("success-state")).toBeVisible();
  });

  test("shows backend validation errors and preserves input values", async ({ page }) => {
    await page.route("**/waitlist", async (route) => {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ error: "Please use a permanent email address" }),
      });
    });

    await page.goto("./");
    await page.getByLabel("Email").fill("person@mailinator.com");
    await page.getByTestId("submit-button").click();

    await expect(page.getByTestId("status-message")).toHaveText("Please use a permanent email address");
    await expect(page.getByLabel("Email")).toHaveValue("person@mailinator.com");
  });

  test("shows a calm retry message for server or network failures", async ({ page }) => {
    await page.route("**/waitlist", async (route) => {
      await route.abort("failed");
    });

    await page.goto("./");
    await page.getByLabel("Email").fill("person@example.com");
    await page.getByTestId("submit-button").click();

    await expect(page.getByTestId("status-message")).toHaveText(
      "Something went wrong on our side. Please try again in a moment."
    );
    await expect(page.getByLabel("Email")).toHaveValue("person@example.com");
  });

  test("strips a leading at-sign from instagram_handle before submission", async ({ page }) => {
    let capturedBody = "";

    await page.route("**/waitlist", async (route) => {
      capturedBody = route.request().postData() || "";
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true }),
      });
    });

    await page.goto("./");
    await page.getByLabel("Email").fill("person@example.com");
    await page.getByTestId("optional-toggle").click();
    await page.getByLabel("Instagram handle").fill("@roraofficial");
    await expect(page.getByLabel("Instagram handle")).toHaveValue("@roraofficial");
    await page.getByTestId("submit-button").click();

    expect(JSON.parse(capturedBody).instagram_handle).toBe("roraofficial");
  });

  test("supports keyboard submission and visible status updates", async ({ page }) => {
    await page.route("**/waitlist", async (route) => {
      await route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({ error: "Too many requests. Please try again later." }),
      });
    });

    await page.goto("./");
    await page.getByLabel("Email").fill("person@example.com");
    await page.getByLabel("Email").press("Enter");

    await expect(page.getByTestId("status-message")).toHaveText(
      "A few too many attempts hit at once. Give it a little time, then try again."
    );
  });
});
