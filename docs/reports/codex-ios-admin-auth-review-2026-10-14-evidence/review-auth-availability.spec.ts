import { expect, test } from "./review-fixtures";
import { ACTIONS, buildSession, gotoPortal, installPortalMock, TEST_PORTAL_TOKEN } from "./helpers";

async function submit(page) {
  await page.getByLabel("Username").fill("fixture-operator");
  await page.getByLabel("Password", { exact: true }).fill("Fixture-only-password!");
  await page.getByLabel("TOTP Code").fill("123456");
  await page.getByRole("button", { name: "Enter", exact: true }).click();
  await expect(page.getByRole("button", { name: /^(Enter|Check session again)$/ })).toBeVisible();
}

test("five dependency failures do not accuse credentials or locally lock sign-in", async ({ page }) => {
  await installPortalMock(page, {
    session: null,
    customHandlers: [({ path }) => path === "/auth/login"
      ? { status: 503, body: { code: "privilege_auth_unavailable", error: "private details must not render" } }
      : null],
  });
  await gotoPortal(page, "/");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await submit(page);
    await expect(page.getByRole("button", { name: "Enter", exact: true })).toBeEnabled();
    await expect(page.getByText("Sign-in is temporarily unavailable. Please try again shortly.", { exact: true })).toBeVisible();
  }
  await expect(page.getByText("Invalid credentials.", { exact: true })).toHaveCount(0);
  await expect(page.getByText("private details must not render", { exact: true })).toHaveCount(0);
});

test("network failure does not claim wrong credentials or resend the login", async ({ page }) => {
  await installPortalMock(page, { session: null });
  let attempts = 0;
  await page.route(`**/p/${TEST_PORTAL_TOKEN}/auth/login`, (route) => {
    attempts += 1;
    return route.abort("connectionfailed");
  });
  await gotoPortal(page, "/");
  await submit(page);
  await expect(page.getByText("Unable to reach the sign-in service. Please try again shortly.", { exact: true })).toBeVisible();
  expect(attempts).toBe(1);
  await expect(page.getByRole("button", { name: "Enter", exact: true })).toBeEnabled();
});

test("CSRF refusal is retryable without a credential-failure budget", async ({ page }) => {
  await installPortalMock(page, {
    session: null,
    customHandlers: [({ path }) => path === "/auth/login"
      ? { status: 403, body: { code: "csrf_invalid", error: "CSRF token invalid" } }
      : null],
  });
  await gotoPortal(page, "/");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await submit(page);
    await expect(page.getByText("Sign-in verification expired. Please try again.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enter", exact: true })).toBeEnabled();
  }
});

for (const status of [401, 503]) {
  test(`accepted login followed by session confirmation ${status} is not a credential denial`, async ({ page }) => {
    let accepted = false;
    let attempts = 0;
    let hydrationStatus = status;
    await installPortalMock(page, {
      session: null,
      customHandlers: [({ path }) => {
        if (path === "/auth/login") {
          accepted = true;
          attempts += 1;
          return { status: 200, body: { account: { id: "fixture", tier: "mod" }, tier: "mod" } };
        }
        if (path === "/auth/me" && accepted) {
          if (hydrationStatus === 200) {
            const session = buildSession("mod", ACTIONS.mod);
            return { status: 200, body: { account: session.account, availableActions: session.availableActions } };
          }
          return { status: hydrationStatus, body: { error: "Unconfirmed" } };
        }
        return null;
      }],
    });
    await gotoPortal(page, "/");
    await submit(page);
    const message = status === 401
      ? "Sign-in was accepted, but the session could not be confirmed."
      : "Sign-in was accepted, but session verification is temporarily unavailable.";
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    expect(attempts).toBe(1);
    if (status === 401) {
      await expect(page.getByRole("button", { name: "Enter", exact: true })).toBeEnabled();
    } else {
      await expect(page.getByRole("button", { name: "Enter", exact: true })).toHaveCount(0);
      hydrationStatus = 200;
      await page.getByRole("button", { name: "Check session again", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
      expect(attempts).toBe(1);
    }
  });
}

test("five actual credential denials retain the local attempt guard without claiming account suspension", async ({ page }) => {
  await installPortalMock(page, { session: null, loginSucceeds: false });
  await gotoPortal(page, "/");
  for (let attempt = 0; attempt < 5; attempt += 1) await submit(page);
  await expect(page.getByText("Sign-in attempts paused after repeated credential failures.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter", exact: true })).toBeDisabled();
});

test("a login database failure names the database without consuming credential attempts", async ({ page }) => {
  await installPortalMock(page, {
    session: null,
    customHandlers: [({ path }) => path === "/auth/login"
      ? { status: 503, body: { code: "database_unavailable", error: "private database details must not render" } }
      : null],
  });
  await gotoPortal(page, "/");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await submit(page);
    await expect(page.getByText("Rora's database is temporarily unavailable. Please try again shortly.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enter", exact: true })).toBeEnabled();
  }
  await expect(page.getByText("private database details must not render", { exact: true })).toHaveCount(0);
});

test("actual rate limiting is distinct from invalid credentials", async ({ page }) => {
  await installPortalMock(page, {
    session: null,
    customHandlers: [({ path }) => path === "/auth/login"
      ? { status: 429, body: { code: "privilege_auth_rate_limited", retryAfterSeconds: 60 } }
      : null],
  });
  await gotoPortal(page, "/");
  await submit(page);
  await expect(page.getByText("Too many sign-in attempts. Please wait before trying again.", { exact: true })).toBeVisible();
  await expect(page.getByText("Invalid credentials.", { exact: true })).toHaveCount(0);
});

test("accepted login followed by a database failure names unavailable session verification", async ({ page }) => {
  let accepted = false;
  let attempts = 0;
  await installPortalMock(page, {
    session: null,
    customHandlers: [({ path }) => {
      if (path === "/auth/login") {
        accepted = true;
        attempts += 1;
        return { status: 200, body: { account: { id: "fixture", tier: "mod" } } };
      }
      if (path === "/auth/me" && accepted) return { status: 503, body: { code: "database_unavailable" } };
      return null;
    }],
  });
  await gotoPortal(page, "/");
  await submit(page);
  await expect(page.getByText("Sign-in was accepted, but database trouble is preventing session verification. Please try again shortly.", { exact: true })).toBeVisible();
  expect(attempts).toBe(1);
  await expect(page.getByRole("button", { name: "Enter", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Check session again", exact: true })).toBeVisible();
});

test("accepted login followed by transport failure retries session GET without another credential POST", async ({ page }) => {
  let accepted = false;
  let available = false;
  let attempts = 0;
  const session = buildSession("mod", ACTIONS.mod);
  await installPortalMock(page, {
    session: null,
    customHandlers: [({ path }) => {
      if (path !== "/auth/login") return null;
      accepted = true;
      attempts += 1;
      return { status: 200, body: { account: session.account, tier: "mod" } };
    }],
  });
  await page.route(`**/p/${TEST_PORTAL_TOKEN}/auth/me`, (route) => {
    if (!accepted) return route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Unauthorized" }) });
    if (!available) return route.abort("connectionfailed");
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ account: session.account, availableActions: session.availableActions }) });
  });
  await gotoPortal(page, "/");
  await submit(page);
  await expect(page.getByRole("alert")).toHaveText("Sign-in was accepted, but the connection failed while verifying the session.");
  await expect(page.getByRole("button", { name: "Enter", exact: true })).toHaveCount(0);
  available = true;
  await page.getByRole("button", { name: "Check session again", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(attempts).toBe(1);
});

for (const recoveredStatus of [200, 401]) {
  test(`initial database failure retries the existing session through GET only (${recoveredStatus})`, async ({ page, baseURL }) => {
    let available = false;
    let loginAttempts = 0;
    const cookies = [];
    const session = buildSession("mod", ACTIONS.mod);
    await page.context().addCookies([{ name: "priv_session", value: "existing-session-fixture", url: baseURL }]);
    await installPortalMock(page, {
      session: null,
      customHandlers: [async ({ path, request }) => {
        if (path === "/auth/login") loginAttempts += 1;
        if (path !== "/auth/me") return null;
        cookies.push((await request.allHeaders()).cookie || "");
        if (!available) return { status: 503, body: { code: "database_unavailable", error: "private diagnostic" } };
        return recoveredStatus === 200
          ? { status: 200, body: { account: session.account, availableActions: session.availableActions } }
          : { status: 401, body: { error: "Unauthorized" } };
      }],
    });
    await gotoPortal(page, "/");
    await expect(page.getByRole("alert")).toHaveText("Rora's database is temporarily unavailable. Please try again shortly.");
    await expect(page.getByLabel("Username")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Dashboard", exact: true })).toHaveCount(0);
    available = true;
    await page.getByRole("button", { name: "Check session again", exact: true }).click();
    if (recoveredStatus === 200) {
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible();
      await expect(page.getByText("private diagnostic", { exact: true })).toHaveCount(0);
    } else {
      await expect(page.getByLabel("Username")).toBeVisible();
      await expect(page.getByRole("button", { name: "Check session again", exact: true })).toHaveCount(0);
    }
    expect(loginAttempts).toBe(0);
    expect(cookies.length).toBeGreaterThanOrEqual(2);
    expect(cookies.every((cookie) => cookie.includes("priv_session=existing-session-fixture"))).toBe(true);
  });
}
