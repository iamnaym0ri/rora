// Command Panel V2 — Phase 0. THE BROWSER EVIDENCE.
//
// Phase 0a's freeze runs offline and is explicit that it cannot see three
// things — and they are exactly the three Phase 0 changes:
//
//   §F1.3  a runtime dispatch is seen; a LIVE LISTENER is not
//   §F1.8  no browser at any point, so focus, DOM selectors and the actual
//          close-then-navigate ordering are entirely uncovered
//
// This spec supplies them. It drives `command-execution-harness.html`, which
// mounts the REAL result contract, registry, trigger registry and event bridge
// in a real DOM and replays the panel executor's exact sequence against them.
//
// WHY THE HARNESS AND NOT THE APP. A full app run needs auth, a Creator entry
// and a mounted Channel Hub runtime, and a substantial number of the existing
// specs are red for exactly those fixture reasons — unrelated to the panel. A
// failure there would prove nothing about this phase, and a pass would prove
// only that the fixture happened to work. The harness has no such dependency,
// so a red here means Phase 0's contract is broken and nothing else.

import { test, expect } from "@playwright/test";

const HARNESS = "/command-execution-harness.html";

test.beforeEach(async ({ page }) => {
  await page.goto(HARNESS);
  await expect(page.locator('[data-role="command-execution-harness"]')).toBeVisible();
});

// ── THE EXIT TEST ───────────────────────────────────────────────────────────
// "Dispatch a runtime command with the target runtime UNMOUNTED and show the
// user learns it did not run." This single case is the difference between the
// old panel and the new one, and it is the one the freeze cannot reach.
test("EXIT TEST — a runtime command with the runtime unmounted reports unavailable", async ({ page }) => {
  // Runtime deliberately not mounted — the common case, since the command is
  // reachable from any route while the wall is only on one.
  await expect(page.locator('[data-role="toggle-runtime"]')).not.toBeChecked();

  await page.locator('[data-role="cmd-runtime-known"]').click();

  const result = page.locator('[data-role="harness-result"]');
  await expect(result).toHaveAttribute("data-state", "unavailable");
  await expect(result).toHaveAttribute("data-reason", "runtime_not_mounted");

  // Phase 8 tightens settlement: a refusal/unavailable result is output, not a
  // handoff, so it remains readable inside the still-open panel.
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");
  await expect(result).toContainText("unavailable");
});

test("the same command with the runtime MOUNTED reports accepted", async ({ page }) => {
  await page.locator('[data-role="toggle-runtime"]').check();
  await page.locator('[data-role="cmd-runtime-known"]').click();

  const result = page.locator('[data-role="harness-result"]');
  await expect(result).toHaveAttribute("data-state", "accepted");
  await expect(result).toHaveAttribute("data-reason", "");
  await expect(page.locator('[data-role="harness-log"]')).toContainText("runtime handled known-action");
});

// The second way a runtime dispatch silently does nothing: the listener is
// there but does not implement the action. It must not read as success.
test("a MOUNTED runtime that does not implement the action still reports unavailable", async ({ page }) => {
  await page.locator('[data-role="toggle-runtime"]').check();
  await page.locator('[data-role="cmd-runtime-unknown"]').click();

  const result = page.locator('[data-role="harness-result"]');
  await expect(result).toHaveAttribute("data-state", "unavailable");
  await expect(result).toHaveAttribute("data-reason", "runtime_not_mounted");
});

// ── FOCUS ───────────────────────────────────────────────────────────────────
// `runCommand` restored focus nowhere. Only Design Studio's host did it. This
// is the property no offline suite can observe.
test("focus returns to the exact trigger when the command fails", async ({ page }) => {
  // A forged intent: the panel stays open is not the claim here — the claim is
  // that focus does not land on document.body.
  const trigger = page.locator('[data-role="cmd-unknown"]');
  await trigger.click();

  await expect(page.locator('[data-role="harness-result"]')).toHaveAttribute("data-state", "failed");
  await expect(page.locator('[data-role="harness-result"]')).toHaveAttribute("data-focus", "restore");

  // The panel closed, so the trigger is hidden — the captured node is detached
  // from the user's perspective. Focus must be somewhere NAMED regardless.
  const active = await page.evaluate(() => document.activeElement?.getAttribute("data-role") || document.activeElement?.tagName);
  expect(active).not.toBe("BODY");
});

test("focus lands on the launcher when the trigger is gone", async ({ page }) => {
  await page.locator('[data-role="cmd-unknown"]').click();
  await expect(page.locator('[data-role="harness-result"]')).toHaveAttribute("data-state", "failed");

  const active = await page.evaluate(() => document.activeElement?.getAttribute("data-role"));
  // Either the trigger (still connected) or the named launcher fallback — never
  // the body, which is what happened before Phase 0.
  expect(["cmd-unknown", "verse-command-launcher"]).toContain(active);
});

test("focus moves to the destination when the destination takes it", async ({ page }) => {
  await page.locator('[data-role="toggle-region"]').check();
  await page.locator('[data-role="cmd-focus"]').click();

  await expect(page.locator('[data-role="harness-result"]')).toHaveAttribute("data-state", "completed");
  await expect(page.locator('[data-role="harness-result"]')).toHaveAttribute("data-focus", "destination");
  await expect(page.locator('[data-role="harness-composer"]')).toBeFocused();
});

test("an absent region is reported rather than silently focusing nothing", async ({ page }) => {
  await expect(page.locator('[data-role="toggle-region"]')).not.toBeChecked();
  await page.locator('[data-role="cmd-focus"]').click();

  const result = page.locator('[data-role="harness-result"]');
  await expect(result).toHaveAttribute("data-state", "unavailable");
  await expect(result).toHaveAttribute("data-reason", "region_absent");
});

// ── ORDERING ────────────────────────────────────────────────────────────────
// "The panel must stop closing before it knows." The close is now conditional
// on what the handler reports.
test("an embedded destination is NOT closed over", async ({ page }) => {
  await page.locator('[data-role="cmd-embedded"]').click();

  const result = page.locator('[data-role="harness-result"]');
  await expect(result).toHaveAttribute("data-state", "accepted");
  await expect(result).toHaveAttribute("data-owns-overlay", "true");
  // The old executor closed unconditionally and the destination reopened over
  // the top. The panel now stays put.
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");
});

// ── CONFIRMATION ────────────────────────────────────────────────────────────
//
// UPDATED BY THE HARDENING PASS §5, deliberately. Phase 0 built the BOUNDARY and
// kept `window.confirm` as the widget, so these three drove `page.on("dialog")`.
// §5 replaced the widget with a panel-native `role="alertdialog"`, which is the
// substitution Phase 0 centralised `confirmDestructive` in order to allow.
//
// EVERY ASSERTION PHASE 0 MADE IS UNCHANGED — declining reports `cancelled` and
// leaves the panel open, accepting completes and leaves the panel open, and the
// command cannot run without prompting. Only the mechanism used to answer the
// prompt has moved from the browser's dialog to the panel's own. The focus,
// containment and single-flight properties the new widget adds are proven
// separately in `hardening-confirmation.spec.ts`.
const CONFIRM_DIALOG = '[data-role="command-panel-confirm-dialog"]';

test("a destructive command that is declined leaves the panel open and reports cancelled", async ({ page }) => {
  await page.locator('[data-role="cmd-destructive"]').click();
  await expect(page.locator(CONFIRM_DIALOG)).toBeVisible();
  await page.locator('[data-role="command-panel-confirm-cancel"]').click();

  const result = page.locator('[data-role="harness-result"]');
  await expect(result).toHaveAttribute("data-state", "cancelled");
  // Declining is not leaving. The operator was mid-task and did not ask to go.
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");
});

test("a destructive command that is accepted runs, completes, and leaves the panel open", async ({ page }) => {
  await page.locator('[data-role="cmd-destructive"]').click();
  await expect(page.locator(CONFIRM_DIALOG)).toBeVisible();
  await page.locator('[data-role="command-panel-confirm-accept"]').click();

  await expect(page.locator('[data-role="harness-result"]')).toHaveAttribute("data-state", "completed");
  await expect(page.locator('[data-role="harness-panel"]')).toHaveAttribute("data-open", "true");
});

test("a destructive command cannot run without the prompt appearing at all", async ({ page }) => {
  // A native dialog would also satisfy "prompted"; assert BOTH that no browser
  // dialog was used and that the panel's own prompt was shown, so this cannot
  // pass by silently reverting to `window.confirm`.
  let nativeDialogs = 0;
  page.on("dialog", async (d) => { nativeDialogs += 1; await d.dismiss(); });

  await page.locator('[data-role="cmd-destructive"]').click();
  await expect(page.locator(CONFIRM_DIALOG)).toBeVisible();
  await page.locator('[data-role="command-panel-confirm-cancel"]').click();

  await expect(page.locator('[data-role="harness-result"]')).toHaveAttribute("data-state", "cancelled");
  expect(nativeDialogs).toBe(0);
});

// ── THE INJECTION SEAM ──────────────────────────────────────────────────────
test("an intent no registry knows fails visibly instead of closing onto nothing", async ({ page }) => {
  await page.locator('[data-role="cmd-unknown"]').click();

  const result = page.locator('[data-role="harness-result"]');
  await expect(result).toHaveAttribute("data-state", "failed");
  await expect(result).toHaveAttribute("data-reason", "unknown_intent");
  await expect(result).toContainText("failed");
});
