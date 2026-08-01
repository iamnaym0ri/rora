import { test, expect, Page } from "@playwright/test";

const HARNESS = "/designStudioHarness.html";

async function openRuntime(page: Page, persistence: string) {
  const query = new URLSearchParams({
    persistence,
    section: "channel_node",
  });
  await page.goto(`${HARNESS}?${query.toString()}`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-studio-root]")).toBeVisible();
}

async function makeChange(page: Page) {
  await page.locator(
    '.st-prop[data-property="nodeRadius"] input[type="range"]',
  ).fill("15");
}

async function log(page: Page) {
  return page.evaluate(() => (window as any).__designStudioR3Log());
}

test.describe("Design Studio DS-R4 Apply states", () => {
  test("dry-run review requires explicit confirmation and one Apply", async ({ page }) => {
    await openRuntime(page, "success");
    await makeChange(page);
    const action = page.locator(".st-barbtn.future");
    await expect(action).toHaveText("REVIEW CHANGES");
    await action.click();
    await expect(page.locator("#st-apply-title")).toHaveText("Apply these design changes?");
    await expect(page.locator("#st-apply-body")).toContainText("1 change");
    await page.getByRole("button", { name: "Apply to Verse" }).click();
    await expect(page.locator(".st-bar .st-mono")).toContainText(
      "Design changes applied to this Verse.",
    );
    await expect(action).toBeDisabled();
    const calls = (await log(page)).persistenceCalls as string[];
    expect(calls[0]).toBe("dry-run");
    expect(calls.filter((entry) => entry.startsWith("apply:"))).toHaveLength(1);
    expect(calls.at(-1)).toBe("applied:accepted");
  });

  test("review confirmation traps focus and Escape returns to the unchanged draft", async ({ page }) => {
    await openRuntime(page, "success");
    await makeChange(page);
    await page.locator(".st-barbtn.future").click();
    const cancel = page.getByRole("button", { name: "Keep editing" });
    const confirm = page.getByRole("button", { name: "Apply to Verse" });
    await expect(confirm).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(confirm).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("#st-apply-title")).toHaveCount(0);
    await expect(page.locator("[data-studio-root]")).toBeVisible();
    await expect(page.locator('.st-prop[data-property="nodeRadius"] .st-src'))
      .toContainText("EDITED · PREVIEW");
    expect((await log(page)).persistenceCalls).toEqual(["dry-run"]);
  });

  test("idempotent replay is a truthful success and clears the draft", async ({ page }) => {
    await openRuntime(page, "replay");
    await makeChange(page);
    await page.locator(".st-barbtn.future").click();
    await page.getByRole("button", { name: "Apply to Verse" }).click();
    await expect(page.locator(".st-bar .st-mono")).toContainText(
      "already applied safely",
    );
    await expect(page.locator(".st-barbtn.future")).toBeDisabled();
    expect((await log(page)).persistenceCalls.at(-1)).toBe("applied:replayed");
  });

  test("revision conflict preserves the local preview and offers reload", async ({ page }) => {
    await openRuntime(page, "conflict");
    await makeChange(page);
    await page.locator(".st-barbtn.future").click();
    await expect(page.locator(".st-bar .st-mono")).toContainText(
      "changed elsewhere",
    );
    await expect(page.locator(".st-barbtn.future")).toHaveText("RELOAD REQUIRED");
    await expect(page.locator('.st-prop[data-property="nodeRadius"] .st-src'))
      .toContainText("EDITED · PREVIEW");
    await page.locator(".st-barbtn.future").click();
    expect((await log(page)).persistenceCalls).toEqual(["dry-run", "reload"]);
  });

  test("rate limit preserves the draft and reports a calm retry state", async ({ page }) => {
    await openRuntime(page, "rate");
    await makeChange(page);
    await page.locator(".st-barbtn.future").click();
    await expect(page.locator(".st-bar .st-mono")).toContainText(
      "Too many review requests",
    );
    await expect(page.locator(".st-barbtn.future")).toHaveText("TRY AGAIN LATER");
    await expect(page.locator('.st-prop[data-property="nodeRadius"] .st-src'))
      .toContainText("EDITED · PREVIEW");
  });

  test("offline disables review and performs no persistence call", async ({ page }) => {
    await openRuntime(page, "offline");
    await makeChange(page);
    await expect(page.locator(".st-barbtn.future")).toHaveText("OFFLINE");
    await expect(page.locator(".st-barbtn.future")).toBeDisabled();
    await expect(page.locator(".st-bar .st-mono")).toContainText("offline");
    expect((await log(page)).persistenceCalls).toEqual([]);
  });
});
