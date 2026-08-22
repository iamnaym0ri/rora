// HARDENING PASS §5 — THE BROWSER EVIDENCE for the panel-native confirmation.
//
// The offline contract (`confirmationBoundary.contract.mjs`) proves the boundary
// itself: every call site awaits, an unregistered action is refused, a decline
// resolves false, single flight refuses a second request. None of that needs a
// browser.
//
// These five properties DO, and no offline suite can observe any of them:
//
//   1. focus is CONTAINED — Tab cannot leave the dialog;
//   2. focus is RESTORED TO THE EXACT TRIGGER, on accept AND on decline;
//   3. Escape resolves `cancelled` and the PANEL STAYS OPEN;
//   4. a second command cannot be issued while a confirmation is open;
//   5. the panel behind the dialog is genuinely `inert`, not merely covered.
//
// It drives `command-execution-harness.html`, which mounts the REAL
// `ConfirmDestructiveDialog` as a direct child of the real panel element and
// calls the REAL `confirmDestructive`. Nothing here is a stand-in.

import { test, expect } from "@playwright/test";

const HARNESS = "/command-execution-harness.html";
// The scrim carries `command-panel-confirm`; the alertdialog itself is the
// element inside it. Targeting the scrim was this spec's first bug — the scrim
// has no `role`, so the TRAP 1 assertion read "" against a correct component.
const DIALOG = '[data-role="command-panel-confirm-dialog"]';
const ACCEPT = '[data-role="command-panel-confirm-accept"]';
const CANCEL = '[data-role="command-panel-confirm-cancel"]';
const TRIGGER = '[data-role="cmd-destructive"]';
const SECOND = '[data-role="cmd-destructive-second"]';
const PANEL = '[data-role="harness-panel"]';
const RESULT = '[data-role="harness-result"]';

const activeRole = (page) => page.evaluate(
  () => document.activeElement?.getAttribute("data-role") || document.activeElement?.tagName || null,
);

test.beforeEach(async ({ page }) => {
  await page.goto(HARNESS);
  await expect(page.locator('[data-role="command-execution-harness"]')).toBeVisible();
});

test("the confirmation is panel-native, not a browser dialog", async ({ page }) => {
  // If `window.confirm` were still the widget this would hang the page, because
  // Playwright auto-dismisses dialogs and nothing would render.
  let nativeDialogs = 0;
  page.on("dialog", async (d) => { nativeDialogs += 1; await d.dismiss(); });

  await page.locator(TRIGGER).click();
  await expect(page.locator(DIALOG)).toBeVisible();
  expect(nativeDialogs).toBe(0);

  // TRAP 1: it must NOT declare a second aria-modal inside a surface that
  // already owns one.
  await expect(page.locator(DIALOG)).toHaveAttribute("role", "alertdialog");
  expect(await page.locator(DIALOG).getAttribute("aria-modal")).toBeNull();

  // The copy still states the consequence, and it is the catalogue's copy.
  await expect(page.locator(DIALOG)).toContainText("Reset this Verse's design");
  await expect(page.locator(DIALOG)).toContainText("cannot be undone");
});

test("focus opens on the confirming button and is CONTAINED by Tab", async ({ page }) => {
  await page.locator(TRIGGER).click();
  await expect(page.locator(DIALOG)).toBeVisible();
  expect(await activeRole(page)).toBe("command-panel-confirm-accept");

  // Tab forward past the last control wraps to the first, and never reaches the
  // panel behind. Ten presses is well past the dialog's two controls.
  for (let i = 0; i < 10; i += 1) await page.keyboard.press("Tab");
  expect(await page.evaluate(
    () => !!document.querySelector('[data-role="command-panel-confirm-dialog"]')?.contains(document.activeElement),
  )).toBe(true);

  for (let i = 0; i < 10; i += 1) await page.keyboard.press("Shift+Tab");
  expect(await page.evaluate(
    () => !!document.querySelector('[data-role="command-panel-confirm-dialog"]')?.contains(document.activeElement),
  )).toBe(true);
});

test("the panel behind is genuinely inert, not merely covered", async ({ page }) => {
  await page.locator(TRIGGER).click();
  await expect(page.locator(DIALOG)).toBeVisible();

  // `inert` removes the siblings from the tab order AND the accessibility tree,
  // which is what produces modality without a second aria-modal claim.
  const inertSiblings = await page.evaluate(() => {
    // The scrim IS the element carrying this data-role; the panel is its
    // parent. Going one level too far up was this assertion's first bug.
    const scrim = document.querySelector('[data-role="command-panel-confirm"]');
    const panel = scrim?.parentElement;
    if (!panel) return null;
    return Array.from(panel.children)
      .filter((n) => n !== scrim)
      .map((n) => n.hasAttribute("inert"));
  });
  expect(inertSiblings).not.toBeNull();
  expect(inertSiblings!.length).toBeGreaterThan(0);
  expect(inertSiblings!.every(Boolean)).toBe(true);

  // And it is released afterwards.
  await page.locator(CANCEL).click();
  await expect(page.locator(DIALOG)).toBeHidden();
  const afterwards = await page.evaluate(() => {
    const panel = document.querySelector('[data-role="harness-panel"]');
    return Array.from(panel?.children || []).some((n) => n.hasAttribute("inert"));
  });
  expect(afterwards).toBe(false);
});

test("ACCEPT restores focus to the exact trigger and runs the command", async ({ page }) => {
  await page.locator(TRIGGER).click();
  await expect(page.locator(DIALOG)).toBeVisible();
  await page.locator(ACCEPT).click();

  await expect(page.locator(DIALOG)).toBeHidden();
  await expect.poll(() => activeRole(page)).toBe("cmd-destructive");
  // It ran: the settled result is not `cancelled`.
  await expect(page.locator(RESULT)).not.toHaveAttribute("data-state", "cancelled");
});

test("DECLINE restores focus to the exact trigger, reports cancelled, and the panel stays open", async ({ page }) => {
  await page.locator(TRIGGER).click();
  await expect(page.locator(DIALOG)).toBeVisible();
  await page.locator(CANCEL).click();

  await expect(page.locator(DIALOG)).toBeHidden();
  await expect.poll(() => activeRole(page)).toBe("cmd-destructive");
  await expect(page.locator(RESULT)).toHaveAttribute("data-state", "cancelled");
  await expect(page.locator(PANEL)).toHaveAttribute("data-open", "true");
});

test("ESCAPE resolves cancelled, restores focus, and does NOT close the panel", async ({ page }) => {
  await page.locator(TRIGGER).click();
  await expect(page.locator(DIALOG)).toBeVisible();

  // TRAP 2: three separate handlers would otherwise act on this keystroke —
  // the panel's React onKeyDown, the Design Studio's native listener on `.dsx`,
  // and Verse.jsx's native window listener. The dialog's document-CAPTURE
  // listener with stopImmediatePropagation is what beats all three.
  await page.keyboard.press("Escape");

  await expect(page.locator(DIALOG)).toBeHidden();
  await expect(page.locator(RESULT)).toHaveAttribute("data-state", "cancelled");
  await expect(page.locator(PANEL)).toHaveAttribute("data-open", "true");
  await expect.poll(() => activeRole(page)).toBe("cmd-destructive");
});

test("a SECOND command cannot be issued while a confirmation is open", async ({ page }) => {
  await page.locator(TRIGGER).click();
  await expect(page.locator(DIALOG)).toBeVisible();

  // The second trigger is inert, so it cannot even be clicked normally. Force
  // the click to prove the guard holds even if something reached the handler by
  // another route (the terminal, a hotkey, a programmatic dispatch).
  await page.locator(SECOND).dispatchEvent("click");

  // Exactly ONE dialog. Not two stacked, and not a queued second question.
  await expect(page.locator(DIALOG)).toHaveCount(1);
  // The first question is still the one on screen and still answerable.
  await page.locator(ACCEPT).click();
  await expect(page.locator(DIALOG)).toBeHidden();
});

test("Cmd/Ctrl+K cannot re-enter the panel while a confirmation is open", async ({ page }) => {
  // Verse.jsx registers a NATIVE window keydown that opens the command panel on
  // this chord from anywhere in the Verse. It is the concrete way a second
  // command could be issued mid-question, so the dialog swallows it.
  await page.locator(TRIGGER).click();
  await expect(page.locator(DIALOG)).toBeVisible();

  const reached = await page.evaluate(() => new Promise<boolean>((resolve) => {
    const onKey = () => resolve(true);
    window.addEventListener("keydown", onKey);
    setTimeout(() => { window.removeEventListener("keydown", onKey); resolve(false); }, 300);
  }).then((v) => v));
  await page.keyboard.press("Control+k");
  expect(await reached).toBe(false);

  await expect(page.locator(DIALOG)).toBeVisible();
});
