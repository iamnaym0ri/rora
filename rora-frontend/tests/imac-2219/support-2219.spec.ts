import { expect, test } from "@playwright/test";

// Release 2.2.19, iMac item 20 in the browser: Send feedback in Rora's accent like Report a bug, confetti only after a
// confirmed send, the thank-you with Reduce Motion, nothing on a failure, and the field limits.
const SHOTS = process.env.IMAC_2219_SHOTS || "";

async function fillFeedback(page) {
  await page.getByRole("button", { name: "Open Send feedback" }).click();
  const form = page.locator(".main-support-sheet");
  await expect(form).toBeVisible();
  await form.locator(".main-support-chip").first().click();
  await form.locator("textarea").fill("The new profile glass looks right.");
  await form.getByRole("button", { name: "Rate Rora 4 stars" }).click();
  return form;
}

test("item 20: both forms use Rora's accent on a phone, with the server's limits on their fields", async ({ page }, info) => {
  await page.goto("/tests/fixtures/imac-2219.html?view=support");
  const accent = async () => page.locator(".main-support-sheet").evaluate((node) => ({
    segment: getComputedStyle(node.querySelector(".main-support-segment__option.is-active")!).backgroundColor,
    button: getComputedStyle(node.querySelector(".main-support-primary-btn")!).borderTopColor,
    limits: [...node.querySelectorAll("textarea, input[type=text]")].map((field) => (field as HTMLInputElement).maxLength),
  }));
  await page.getByRole("button", { name: "Open Send feedback" }).click();
  const feedback = await accent();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/item20-feedback-${info.project.name}.png` });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Open Report a bug" }).click();
  const bug = await accent();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/item20-bug-${info.project.name}.png` });
  expect(feedback.segment).toBe(bug.segment);
  expect(feedback.button).toBe(bug.button);
  expect(feedback.segment.replace(/\s/g, "")).toMatch(/^(color\(srgb10\.3098\d*0\.45098\d*\/0\.16\)|rgba\(255,79,115,0\.16\))$/);
  expect(feedback.limits).toEqual([4800]);
  expect(bug.limits).toEqual([2400, 100, 1500]);
});

test("item 20: a confirmed feedback send closes the form under confetti", async ({ page }) => {
  let sends = 0;
  await page.route("**/rora/main/moderation/feedback", (route) => { sends += 1; return route.fulfill({ status: 201, json: { ok: true } }); });
  await page.goto("/tests/fixtures/imac-2219.html?view=support");
  const form = await fillFeedback(page);
  await form.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.locator("canvas[data-role=rora-confetti]")).toHaveCount(1);
  await expect(page.locator(".main-support-sheet")).toHaveCount(0);
  await expect(page.locator(".main-support-success")).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Feedback sent. Thank you." })).toHaveCount(1);
  expect(sends).toBe(1);
  // The confetti never takes a tap.
  expect(await page.locator("canvas[data-role=rora-confetti]").evaluate((c) => getComputedStyle(c).pointerEvents)).toBe("none");
});

test("item 20: with Reduce Motion the thank-you stays and no confetti falls", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/rora/main/moderation/feedback", (route) => route.fulfill({ status: 201, json: { ok: true } }));
  await page.goto("/tests/fixtures/imac-2219.html?view=support");
  const form = await fillFeedback(page);
  await form.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.locator(".main-support-success")).toContainText("Thank you.");
  await expect(page.locator("canvas[data-role=rora-confetti]")).toHaveCount(0);
});

test("item 20: a refused send keeps the form, says what to fix, and throws no confetti", async ({ page }) => {
  await page.route("**/rora/main/moderation/feedback", (route) => route.fulfill({ status: 400, json: { error: "Invalid request body" } }));
  await page.goto("/tests/fixtures/imac-2219.html?view=support");
  const form = await fillFeedback(page);
  await form.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.getByText(/too long or incomplete/)).toBeVisible();
  await expect(page.getByText("Invalid request body")).toHaveCount(0);
  await expect(page.locator(".main-support-sheet")).toBeVisible();
  await expect(page.locator("canvas[data-role=rora-confetti]")).toHaveCount(0);
});
