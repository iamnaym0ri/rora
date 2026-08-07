import { test, expect, Page } from "@playwright/test";

// Variant Layer — Design Studio DS-R4 — Apply, review and recovery.
//
// PORTED for the production realignment. Every behavioural assertion is
// unchanged: one dry run, one Apply, a trapped confirmation, and a draft that
// survives every recoverable failure. What moved is where the recovery
// affordance lives — the action bar now names the safe next step in a dedicated
// button ("Reload latest design", "Retry connection") instead of overloading the
// primary action's label with the failure state. The primary action stays the
// primary action, which is the point of the change.

const HARNESS = "/designStudioHarness.html";

async function openRuntime(page: Page, persistence: string) {
  const query = new URLSearchParams({
    persistence,
    section: "channel_node",
  });
  await page.goto(`${HARNESS}?${query.toString()}`, { waitUntil: "networkidle" });
  await expect(page.locator("[data-studio-root][data-mode]")).toBeVisible();
}

async function makeChange(page: Page) {
  await page.locator(
    '.dsx-prop[data-property="nodeRadius"] input[type="range"]',
  ).fill("15");
}

async function log(page: Page) {
  return page.evaluate(() => (window as any).__designStudioR3Log());
}

const review = (page: Page) => page.locator(".dsx-bar .dsx-btn.primary");
const barMessage = (page: Page) => page.locator(".dsx-barmsg");
const radiusSource = (page: Page) => page.locator('.dsx-prop[data-property="nodeRadius"]');

test.describe("Design Studio DS-R4 Apply states", () => {
  test("dry-run review requires explicit confirmation and one Apply", async ({ page }) => {
    await openRuntime(page, "success");
    await makeChange(page);
    await expect(review(page)).toHaveText("Review & apply");
    await review(page).click();
    await expect(page.locator("#dsx-apply-title")).toContainText("Apply 1 change to this Verse");
    await expect(page.locator("#dsx-apply-body")).toContainText("one");
    await page.getByRole("button", { name: "Confirm and apply" }).click();
    await expect(barMessage(page)).toContainText("Design changes applied to this Verse");
    await expect(review(page)).toBeDisabled();
    const calls = (await log(page)).persistenceCalls as string[];
    expect(calls[0]).toBe("dry-run");
    expect(calls.filter((entry) => entry.startsWith("apply:"))).toHaveLength(1);
    expect(calls.at(-1)).toBe("applied:accepted");
  });

  test("review confirmation traps focus and Escape returns to the unchanged draft", async ({ page }) => {
    await openRuntime(page, "success");
    await makeChange(page);
    await review(page).click();
    const cancel = page.getByRole("button", { name: "Keep editing" });
    const confirm = page.getByRole("button", { name: "Confirm and apply" });
    await expect(confirm).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(confirm).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator("#dsx-apply-title")).toHaveCount(0);
    await expect(page.locator("[data-studio-root]")).toBeVisible();
    await expect(radiusSource(page)).toHaveAttribute("data-source", "edited");
    expect((await log(page)).persistenceCalls).toEqual(["dry-run"]);
  });

  test("idempotent replay is a truthful success and clears the draft", async ({ page }) => {
    await openRuntime(page, "replay");
    await makeChange(page);
    await review(page).click();
    await page.getByRole("button", { name: "Confirm and apply" }).click();
    await expect(barMessage(page)).toContainText("already applied safely");
    await expect(review(page)).toBeDisabled();
    expect((await log(page)).persistenceCalls.at(-1)).toBe("applied:replayed");
  });

  test("revision conflict preserves the local preview and offers reload", async ({ page }) => {
    await openRuntime(page, "conflict");
    await makeChange(page);
    await review(page).click();
    await expect(barMessage(page)).toContainText("changed elsewhere");
    await expect(radiusSource(page)).toHaveAttribute("data-source", "edited");
    // The recovery step is its own named button rather than a relabelled
    // primary, so "the safe next step" is never confused with "apply".
    const reload = page.getByRole("button", { name: "Reload latest design" });
    await expect(reload).toBeVisible();
    await reload.click();
    expect((await log(page)).persistenceCalls).toEqual(["dry-run", "reload"]);
  });

  test("rate limit preserves the draft and reports a calm retry state", async ({ page }) => {
    await openRuntime(page, "rate");
    await makeChange(page);
    await review(page).click();
    await expect(barMessage(page)).toContainText("Too many review requests");
    await expect(barMessage(page)).toContainText("Wait a moment");
    // Waiting and reviewing again is the stated step, so review stays available.
    await expect(review(page)).toBeEnabled();
    await expect(radiusSource(page)).toHaveAttribute("data-source", "edited");
  });

  test("offline disables review and performs no persistence call", async ({ page }) => {
    await openRuntime(page, "offline");
    await makeChange(page);
    await expect(barMessage(page)).toContainText("You are offline");
    await expect(review(page)).toBeDisabled();
    await expect(page.getByRole("button", { name: "Retry connection" })).toBeVisible();
    expect((await log(page)).persistenceCalls).toEqual([]);
  });

  test("a server failure after review preserves the draft and never reports success", async ({ page }) => {
    await openRuntime(page, "applyNetwork");
    await makeChange(page);
    await review(page).click();
    await page.getByRole("button", { name: "Confirm and apply" }).click();
    await expect(barMessage(page)).toContainText("temporarily unavailable");
    await expect(radiusSource(page)).toHaveAttribute("data-source", "edited");
    await expect(page.locator("[data-studio-root]")).toBeVisible();
    const calls = (await log(page)).persistenceCalls as string[];
    expect(calls[0]).toBe("dry-run");
    expect(calls.filter((entry) => entry.startsWith("apply:"))).toHaveLength(1);
    expect(calls.some((entry) => entry.startsWith("applied:"))).toBe(false);
  });
});
