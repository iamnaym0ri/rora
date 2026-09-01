import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function mount(page, { component = "overlay", ...options } = {}) {
  await page.goto("/");
  await page.evaluate(async ({ component: target, options: mountOptions }) => {
    document.body.innerHTML = '<main id="tracker-test-root"></main>';
    const harness = await import(
      "/src/blocks/features/overlays/__tests__/AestheticTrackerHarness.jsx"
    );
    const mountHarness = target === "card"
      ? harness.mountAestheticTrackerCardHarness
      : harness.mountAestheticTrackerOverlayHarness;
    window.__unmountTrackerHarness = mountHarness(
      document.querySelector("#tracker-test-root"),
      mountOptions
    );
  }, { component, options });
}

async function enqueue(page, entry) {
  await page.evaluate((nextEntry) => {
    window.__aestheticTrackerHarness.enqueue(nextEntry);
  }, entry);
}

test("card keeps its cached snapshot visible when refresh fails", async ({ page }) => {
  await mount(page, {
    component: "card",
    cached: true,
    responses: [{ kind: "error", delay: 40 }],
  });

  await expect(page.getByText("Warm Minimal + Soft Vintage")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "last saved snapshot" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();

  await enqueue(page, { kind: "success", label: "Quiet Luxury" });
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Quiet Luxury + Soft Vintage")).toBeVisible();
  await expect(page.getByText(/last saved snapshot/)).toHaveCount(0);
});

test("overlay distinguishes initial error and empty states with Retry", async ({ page }) => {
  await mount(page, { responses: [{ kind: "error", delay: 30 }] });

  const dialog = page.getByRole("dialog", { name: "Ada's aesthetic tracker" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("alert")).toContainText("could not load");
  await expect(dialog.getByRole("tab")).toHaveCount(0);

  await enqueue(page, { kind: "empty" });
  await dialog.getByRole("button", { name: "Retry" }).click();
  await expect(dialog.getByRole("status")).toContainText("ready to learn");
  await expect(dialog.getByRole("button", { name: "Retry" })).toBeVisible();
});

test("refresh failure preserves the rendered overlay snapshot", async ({ page }) => {
  await mount(page, {
    responses: [
      { kind: "success" },
      { kind: "error", delay: 180 },
    ],
  });

  const dialog = page.getByRole("dialog", { name: "Ada's aesthetic tracker" });
  await expect(dialog.getByText(/Warm Minimal/).first()).toBeVisible();
  await dialog.getByRole("button", { name: "Refresh" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Refreshing tracker signals" })).toBeVisible();
  await expect(dialog.getByText(/Warm Minimal/).first()).toBeVisible();
  await expect(dialog.getByRole("status").filter({ hasText: "last saved tracker" })).toBeVisible();
  await expect(dialog.getByText(/Warm Minimal/).first()).toBeVisible();

  await enqueue(page, { kind: "success", label: "Quiet Luxury" });
  await dialog.getByRole("button", { name: "Retry" }).click();
  await expect(dialog.getByText(/Quiet Luxury/).first()).toBeVisible();
});

test("locked tabs are disabled and roving keyboard navigation skips them", async ({ page }) => {
  await mount(page, { responses: [{ kind: "success" }] });

  const dialog = page.getByRole("dialog", { name: "Ada's aesthetic tracker" });
  const aesthetic = dialog.getByRole("tab", { name: "Your Aesthetic", exact: true });
  const timeline = dialog.getByRole("tab", { name: /Evolution \/ Timeline, locked/ });
  const people = dialog.getByRole("tab", { name: "Meet Like-Minded People", exact: true });
  const recommendations = dialog.getByRole("tab", { name: "Stuff You Might Be Into", exact: true });

  await expect(timeline).toBeDisabled();
  await expect(timeline).toHaveAttribute("tabindex", "-1");
  await aesthetic.focus();
  await page.keyboard.press("ArrowRight");
  await expect(people).toBeFocused();
  await expect(people).toHaveAttribute("aria-selected", "true");
  await expect(dialog.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", await people.getAttribute("id"));

  await page.keyboard.press("End");
  await expect(recommendations).toBeFocused();
  await page.keyboard.press("Home");
  await expect(aesthetic).toBeFocused();

  await timeline.evaluate((node) => node.click());
  await expect(aesthetic).toHaveAttribute("aria-selected", "true");
});

test("meters and insight controls expose equivalent semantics", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mount(page, { responses: [{ kind: "success" }] });

  const dialog = page.getByRole("dialog", { name: "Ada's aesthetic tracker" });
  await expect(dialog.getByRole("meter", { name: "Core trust" })).toHaveAttribute("aria-valuenow");
  await expect(dialog.getByRole("meter", { name: "Core and lately alignment" })).toHaveAttribute("aria-valuenow", "72");
  await expect(dialog.getByRole("meter", { name: "Lately trust" })).toHaveAttribute("aria-valuenow");

  await dialog.getByRole("button", { name: "Expand" }).click();
  const firstDot = dialog.getByRole("button", { name: "Show insight 1" });
  const secondDot = dialog.getByRole("button", { name: "Show insight 2" });
  await expect(firstDot).toHaveAttribute("aria-current", "true");
  await secondDot.click();
  await expect(secondDot).toHaveAttribute("aria-current", "true");
  await expect(dialog.getByRole("group", { name: "Insight 1 of 2", includeHidden: true })).toHaveAttribute("aria-hidden", "true");
  await expect.poll(() => dialog.locator(".atrkV3ov__heroAura").evaluate((node) => (
    Number.parseFloat(getComputedStyle(node).animationDuration)
  ))).toBeLessThanOrEqual(0.00001);

  const results = await new AxeBuilder({ page })
    .include(".tracker-test-dialog")
    .disableRules(["color-contrast"])
    .analyze();
  expect(results.violations.filter((violation) => ["critical", "serious"].includes(violation.impact))).toEqual([]);

  await dialog.getByRole("button", { name: "Close aesthetic tracker" }).click();
  await expect.poll(() => page.evaluate(() => (
    window.__aestheticTrackerHarness.intents.at(-1)?.type
  ))).toBe("CLOSE_OVERLAY");
});
