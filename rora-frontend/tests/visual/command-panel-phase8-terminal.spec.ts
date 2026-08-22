// Command Panel V2 — Phase 8 browser evidence.
//
// Uses the Phase 0 FIXTURE_ONLY page, extended with the real terminal parser,
// handler registry, result contract, settlement policy, and inline result
// component. No auth or production fixture can make these outcomes smaller or
// silently substitute a different command inventory.

import { test, expect } from "@playwright/test";

const HARNESS = "/command-execution-harness.html";

test.beforeEach(async ({ page }) => {
  await page.goto(HARNESS);
  await expect(page.locator('[data-role="command-execution-harness"]')).toBeVisible();
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");
});

test("ambiguous command text is output instead of silently running the first suggestion", async ({ page }) => {
  const input = page.locator('[data-role="terminal-input"]');
  await input.fill("res");
  await expect(page.locator('[data-role="terminal-suggestion"]')).toHaveCount(3);
  await input.press("Enter");

  const result = page.locator('[data-role="command-panel-terminal-result"]');
  await expect(result).toHaveAttribute("data-state", "failed");
  await expect(result).toHaveAttribute("data-reason", "ambiguous_command");
  await expect(result).toContainText("3 commands match");
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");
});

test("an explicit suggestion executes its registered embedded handler and pushes a receipt above the body", async ({ page }) => {
  await page.locator('[data-role="terminal-input"]').fill("res");
  await page.locator('[data-role="terminal-suggestion"][data-command-id="resources:add"]').click();

  const result = page.locator('[data-role="command-panel-terminal-result"]');
  await expect(result).toHaveAttribute("data-state", "accepted");
  await expect(result).toHaveAttribute("data-command-id", "resources:add");
  await expect(result).toContainText("Panel section ready");
  await expect(page.locator('[data-role="harness-embedded-surface"]')).toBeVisible();
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");

  await result.locator('[data-role="command-panel-terminal-clear"]').click();
  await expect(result).toHaveCount(0);
  await expect(page.locator('[data-role="harness-embedded-surface"]')).toBeVisible();
});

test("unknown text is a complete named refusal and keeps the panel open", async ({ page }) => {
  const input = page.locator('[data-role="terminal-input"]');
  await input.fill("no such command");
  await input.press("Enter");

  const result = page.locator('[data-role="command-panel-terminal-result"]');
  await expect(result).toHaveAttribute("data-state", "failed");
  await expect(result).toHaveAttribute("data-reason", "unknown_command");
  await expect(result).toContainText("No command matches");
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");
});

test("@member suggestions require disambiguation and a unique member preserves the directory command", async ({ page }) => {
  const input = page.locator('[data-role="terminal-input"]');
  await input.fill("@wr");
  await expect(page.locator('[data-role="terminal-suggestion"]')).toHaveCount(2);
  await input.press("Enter");
  await expect(page.locator('[data-role="command-panel-terminal-result"]')).toHaveAttribute("data-reason", "argument_ambiguous");

  await input.fill("@mora");
  await expect(page.locator('[data-role="terminal-suggestion"]')).toHaveCount(1);
  await expect(page.locator('[data-role="terminal-suggestion"]')).toContainText("@mora");
  await input.press("Enter");

  const result = page.locator('[data-role="command-panel-terminal-result"]');
  await expect(result).toHaveAttribute("data-state", "accepted");
  await expect(result).toHaveAttribute("data-command-id", "members:open-directory");
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");
});

test("#channel resolves through the existing dynamic row and successful handoff closes", async ({ page }) => {
  const input = page.locator('[data-role="terminal-input"]');
  await input.fill("#general");
  await expect(page.locator('[data-role="terminal-suggestion"]')).toHaveCount(1);
  await input.press("Enter");

  const result = page.locator('[data-role="harness-result"]');
  await expect(result).toHaveAttribute("data-state", "completed");
  await expect(result).toHaveAttribute("data-command-id", "nav:channel:31");
  await expect(result).toContainText("Channel selected");
  const handoff = page.locator('[data-role="command-result"]');
  await expect(handoff).toHaveAttribute("data-state", "completed");
  await expect(handoff).toHaveAttribute("data-command-id", "nav:channel:31");
  await expect(handoff).toContainText("Channel selected");
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "false");
});

test("a disabled row is suggested but execution reports the row's authority denial", async ({ page }) => {
  const input = page.locator('[data-role="terminal-input"]');
  await input.fill("members:moderate");
  const suggestion = page.locator('[data-role="terminal-suggestion"]');
  await expect(suggestion).toHaveCount(1);
  await expect(suggestion).toHaveAttribute("data-enabled", "false");
  await input.press("Enter");

  const result = page.locator('[data-role="command-panel-terminal-result"]');
  await expect(result).toHaveAttribute("data-state", "failed");
  await expect(result).toHaveAttribute("data-reason", "permission_denied");
  await expect(result).toContainText("not available for this access level");
});

test("a destructive terminal command confirms, completes, and reports without closing", async ({ page }) => {
  const input = page.locator('[data-role="terminal-input"]');
  await input.fill("design:reset");
  page.once("dialog", (dialog) => dialog.accept());
  await input.press("Enter");

  const result = page.locator('[data-role="command-panel-terminal-result"]');
  await expect(result).toHaveAttribute("data-state", "completed");
  await expect(result).toContainText("Design reset");
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");
});

test("declining a destructive terminal command produces a readable cancellation", async ({ page }) => {
  const input = page.locator('[data-role="terminal-input"]');
  await input.fill("design:reset");
  page.once("dialog", (dialog) => dialog.dismiss());
  await input.press("Enter");

  const result = page.locator('[data-role="command-panel-terminal-result"]');
  await expect(result).toHaveAttribute("data-state", "cancelled");
  await expect(result).toContainText("cancelled");
  await expect(result).toContainText("Nothing was changed");
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");
});
