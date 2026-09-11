// Channel Hub Profile Overlay V1 — Pass 2 browser certification (editing).
//
// FIXTURE-DRIVEN, but the editor, the draft module, the paint gate and the
// contrast authority are all the REAL production code — only the transport is
// absent. A frame here therefore measures production editing behaviour.
//
// Evidence index: docs/reports/self-verse-variant-layer/
//                 phase-04a-channel-hub-profile-overlay-v1-evidence/

import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const EVIDENCE = "./test-results/recipe-era/self-verse-variant-layer/phase-04a-channel-hub-profile-overlay-v1-evidence";

const VIEWPORTS = {
  desktop1440: { width: 1440, height: 960 },
  desktop1280: { width: 1280, height: 900 },
  tablet1024: { width: 1024, height: 900 },
  tablet768: { width: 768, height: 900 },
  phone390: { width: 390, height: 844 },
  phone320: { width: 320, height: 720 },
  zoom200: { width: 720, height: 760 },
};

async function openScene(page: Page, scene: string) {
  await page.goto(`/profile-harness.html?scene=${scene}`);
  await page.waitForSelector(".chp-panel");
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(140);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${EVIDENCE}/${name}.png`, fullPage: false });
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const panel = document.querySelector(".chp-panel") as HTMLElement | null;
    return {
      document: doc.scrollWidth - doc.clientWidth,
      panel: panel ? panel.scrollWidth - panel.clientWidth : 0,
    };
  });
  expect(overflow.document, "document must not scroll horizontally").toBeLessThanOrEqual(1);
  expect(overflow.panel, "the profile plate must not scroll horizontally").toBeLessThanOrEqual(1);
}

test.describe("Profile editing — responsive composition", () => {
  for (const [name, size] of Object.entries(VIEWPORTS)) {
    test(`edit mode composes at ${name}`, async ({ page }) => {
      await page.setViewportSize(size);
      await openScene(page, "editClean");
      await expectNoHorizontalOverflow(page);
      await shot(page, `edit-${name}`);
    });
  }

  test("desktop widens the plate and shows preview + inspector", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    // Content box, not border box — the plate carries a 1px hairline each side.
    const width = await page.locator(".chp-panel").evaluate((el) => getComputedStyle(el).width);
    expect(width, "the plate widens 880 → 1040 in edit").toBe("1040px");
    await expect(page.locator('[data-model="inspector"]')).toHaveCount(1);
    await expect(page.locator(".chpe-preview")).toHaveCount(1);
    await expect(page.locator('[role="tablist"]')).toHaveCount(1);
  });

  test("below 1024 the stacked model replaces the inspector entirely", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.tablet768);
    await openScene(page, "editClean");
    await expect(page.locator('[data-model="stacked"]')).toHaveCount(1);
    await expect(page.locator('[role="tablist"]')).toHaveCount(0);
    // Accordions, one open at a time.
    const expanded = await page.locator('.chpe-accordion-btn[aria-expanded="true"]').count();
    expect(expanded, "exactly one accordion may be open").toBe(1);
    await shot(page, "edit-stacked-accordions-768");
  });

  // Nothing in the editor may sit underneath the close button or the save bar.
  // Both are pinned, and a control hidden beneath either is simply unusable.
  test("no editor control is covered by the close button or the save bar", async ({ page }) => {
    for (const [name, size] of Object.entries(VIEWPORTS)) {
      await page.setViewportSize(size);
      await openScene(page, "editClean");
      const covered = await page.evaluate(() => {
        const hits: string[] = [];
        const scroller = document.querySelector(".chpe-split, .chpe-accordions") as HTMLElement | null;
        const bounds = scroller?.getBoundingClientRect();
        const controls = Array.from(document.querySelectorAll(
          ".chpe-root button, .chpe-root input, .chpe-root textarea",
        )) as HTMLElement[];
        for (const control of controls) {
          if (control.getAttribute("aria-hidden") === "true") continue;
          const r = control.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const cx = r.x + (r.width / 2);
          const cy = r.y + (r.height / 2);
          // Only controls currently INSIDE the scroll viewport can be judged;
          // one scrolled out of the region is not covered, merely off-screen.
          if (bounds && scroller!.contains(control)
            && (cy < bounds.top || cy > bounds.bottom)) continue;
          const top = document.elementFromPoint(cx, cy);
          if (!top) continue;
          if (top === control || control.contains(top) || top.contains(control)) continue;
          hits.push(`${control.textContent?.trim().slice(0, 24) || control.tagName} covered by ${top.className}`);
        }
        return hits;
      });
      expect(covered, `controls were unreachable at ${name}`).toEqual([]);
    }
  });

  test("the phone save bar stays reachable at the bottom of the sheet", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phone390);
    await openScene(page, "editClean");
    const bar = page.locator(".chpe-savebar");
    await expect(bar).toBeVisible();
    const box = await bar.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(VIEWPORTS.phone390.height + 2);
    await shot(page, "edit-savebar-390");
  });

  test("only granted groups appear — a single-field actor sees one section", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editNarrowFields");
    const tabs = await page.locator('[role="tab"]').allInnerTexts();
    expect(tabs.length, "one granted field ⇒ one group").toBe(1);
    expect(tabs[0]).toContain("About");
    await shot(page, "edit-single-granted-group-1440");
  });
});

test.describe("Profile editing — the draft", () => {
  test("typing marks the field dirty; undoing it makes the draft clean again", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator('[role="tab"]').filter({ hasText: "About" }).click();
    const bio = page.locator(".chpe-textarea");
    const original = await bio.inputValue();

    await bio.fill("Something new.");
    await expect(page.locator(".chpe-savebar-word")).toHaveText("EDITED");
    await expect(page.locator(".chpe-dot")).toHaveCount(1);

    await bio.fill(original);
    await expect(page.locator(".chpe-savebar-word")).toHaveText("NO CHANGES");
    await expect(page.locator(".chpe-dot")).toHaveCount(0);
  });

  test("the live preview reflects the draft as another member would see it", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator('[role="tab"]').filter({ hasText: "Identity" }).click();
    await page.locator(".chpe-input").first().fill("Renamed In Preview");
    await expect(page.locator('[data-testid="profile-preview"] .chp-name')).toHaveText("Renamed In Preview");
    await shot(page, "edit-live-preview-1440");
  });

  test("an over-cap biography blocks the save and names the field", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator('[role="tab"]').filter({ hasText: "About" }).click();
    await page.locator(".chpe-textarea").fill("x".repeat(420));

    const save = page.locator(".chpe-savebar .chp-btn[data-severity='primary']");
    await expect(save).toBeDisabled();
    const error = page.locator(".chpe-error");
    await expect(error.first()).toBeVisible();
    await expect(error.first()).toContainText("Trim to 400");
    // Programmatically associated with its input, not merely adjacent.
    const describedBy = await page.locator(".chpe-textarea").getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    await expect(page.locator(".chpe-textarea")).toHaveAttribute("aria-invalid", "true");
    await shot(page, "edit-validation-blocked-1440");
  });

  test("reset all returns every field to its committed value", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator('[role="tab"]').filter({ hasText: "About" }).click();
    await page.locator(".chpe-textarea").fill("scratch");
    await expect(page.locator(".chpe-savebar-word")).toHaveText("EDITED");
    await page.locator(".chpe-savebar .chp-btn", { hasText: "Reset all" }).click();
    await expect(page.locator(".chpe-savebar-word")).toHaveText("NO CHANGES");
  });

  test("the identifier is shown LOCKED and has no input", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator('[role="tab"]').filter({ hasText: "Identity" }).click();
    await expect(page.locator(".chpe-locked")).toBeVisible();
    await expect(page.locator(".chpe-tag", { hasText: "LOCKED" })).toBeVisible();
    const editable = await page.locator('.chpe-field input[value*="ch-41"]').count();
    expect(editable, "the identifier must never be an input").toBe(0);
  });
});

test.describe("Profile editing — the canvas studio", () => {
  test("a sanctioned paint reports READABLE with a real ratio", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editCanvas");
    await page.locator('[role="tab"]').filter({ hasText: "canvas" }).click();
    const verdict = page.locator(".chpe-verdict");
    await expect(verdict).toHaveAttribute("data-ok", "true");
    await expect(verdict).toContainText("READABLE");
    await expect(verdict).toContainText(":1 across the whole background");
    await shot(page, "edit-canvas-readable-1440");
  });

  test("a too-light paint is REFUSED and never applied to the preview", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editCanvas");
    await page.locator('[role="tab"]').filter({ hasText: "canvas" }).click();

    const before = await page.locator(".chpe-preview .chp-canvas-paint").getAttribute("style");
    // Drive the first stop to white through the exact-value field.
    await page.locator(".chpe-hex").first().fill("#FFFFFF");
    await page.locator(".chpe-hex").first().blur();

    const verdict = page.locator(".chpe-verdict");
    await expect(verdict).toHaveAttribute("data-ok", "false");
    await expect(verdict).toContainText("TOO LIGHT");

    const after = await page.locator(".chpe-preview .chp-canvas-paint").getAttribute("style");
    expect(after, "a failing paint must NOT reach the preview").toBe(before);
    await shot(page, "edit-canvas-rejected-1440");
  });

  test("the failing verdict offers no way through", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editCanvas");
    await page.locator('[role="tab"]').filter({ hasText: "canvas" }).click();
    await page.locator(".chpe-hex").first().fill("#FFFFFF");
    await page.locator(".chpe-hex").first().blur();
    const text = (await page.locator(".chpe-root").innerText()).toLowerCase();
    for (const bypass of ["apply anyway", "override", "ignore", "use it anyway", "force"]) {
      expect(text, `"${bypass}" must not be offered`).not.toContain(bypass);
    }
  });

  test("the angle control cannot author an out-of-range value", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editCanvas");
    await page.locator('[role="tab"]').filter({ hasText: "canvas" }).click();
    const angle = page.locator('input[aria-label="Angle in degrees"]');
    await expect(angle).toHaveAttribute("min", "0");
    await expect(angle).toHaveAttribute("max", "360");
    // 360 canonicalises to 0 — the only angle canonicalization.
    await angle.fill("360");
    await angle.blur();
    await expect(angle).toHaveValue("0");
  });

  test("every paint control is keyboard-operable — nothing is drag-only", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editCanvas");
    await page.locator('[role="tab"]').filter({ hasText: "canvas" }).click();
    // Each pointer affordance is paired with a real field or a labelled button.
    await expect(page.locator('input[aria-label="Angle in degrees"]')).toHaveCount(1);
    await expect(page.locator('input[aria-label="Stop 1 position value"]')).toHaveCount(1);
    await expect(page.locator('input[aria-label="Colour hex value"], input[aria-label*="hex value"]').first()).toBeVisible();
    const unlabelled = await page.locator(".chpe-swatch:not([disabled])").evaluateAll((nodes) =>
      nodes.filter((n) => !n.textContent?.trim() && !n.getAttribute("aria-label")).length);
    expect(unlabelled, "every swatch needs an accessible name").toBe(0);
  });

  test("stop removal is disabled at two", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editCanvas");
    await page.locator('[role="tab"]').filter({ hasText: "canvas" }).click();
    const removes = page.locator('.chpe-stop-pos .chp-btn');
    await expect(removes).toHaveCount(2);
    await expect(removes.first()).toBeDisabled();
  });

  test("reset to inherited clears the override", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editCanvas");
    await page.locator('[role="tab"]').filter({ hasText: "canvas" }).click();
    await page.locator(".chp-btn", { hasText: "Reset to inherited" }).click();
    await expect(page.locator(".chpe-preview .chp-canvas-paint")).toHaveCount(0);
  });
});

test.describe("Profile editing — failure states keep the draft", () => {
  const STATES: Array<[string, string, string]> = [
    ["editSaving", "SAVING", "edit-save-pending-1440"],
    ["editConflict", "CONFLICT", "edit-save-conflict-1440"],
    ["editFailed", "NOT SAVED", "edit-save-failed-1440"],
    ["editOffline", "OFFLINE", "edit-offline-with-draft-1440"],
    ["editAuthorityLost", "NOT PERMITTED", "edit-authority-lost-1440"],
  ];

  for (const [scene, word, frame] of STATES) {
    test(`${scene} states itself in a word`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS.desktop1440);
      await openScene(page, scene);
      if (word !== "SAVING") {
        await expect(page.getByText(word, { exact: false }).first()).toBeVisible();
      }
      await expectNoHorizontalOverflow(page);
      await shot(page, frame);
    });
  }

  test("a conflict keeps the draft on screen and offers both choices", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editConflict");
    await expect(page.locator(".chpe-banner", { hasText: "CONFLICT" })).toBeVisible();
    await expect(page.locator(".chp-btn", { hasText: "Keep editing" })).toBeVisible();
    await expect(page.locator(".chp-btn", { hasText: "Reload the newer version" })).toBeVisible();
    // The editor is still there, with its fields.
    await expect(page.locator(".chpe-root")).toBeVisible();
  });

  test("authority loss makes every write control inert but keeps text copyable", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editAuthorityLost");
    await page.locator('[role="tab"]').filter({ hasText: "About" }).click();
    const bio = page.locator(".chpe-textarea");
    await expect(bio).toBeDisabled();
    // Disabled, not removed: the member can still read and copy what they wrote.
    await expect(bio).toBeVisible();
    expect((await bio.inputValue()).length).toBeGreaterThan(0);
    await expect(page.locator(".chpe-savebar .chp-btn[data-severity='primary']")).toBeDisabled();
  });

  test("a save in flight locks the inputs and ignores duplicate submits", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editSaving");
    const save = page.locator(".chpe-savebar .chp-btn[data-severity='primary']");
    await expect(save).toBeDisabled();
    await expect(save).toHaveText("Saving…");
    await expect(page.locator(".chp-panel")).toHaveAttribute("aria-busy", "true");
  });
});

test.describe("Profile editing — discard protection", () => {
  test("closing with a dirty draft ALWAYS confirms and names what is at stake", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator('[role="tab"]').filter({ hasText: "About" }).click();
    await page.locator(".chpe-textarea").fill("unsaved words");

    await page.locator(".chp-close").click();
    const confirm = page.locator(".chp-confirm");
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText("About");
    await shot(page, "edit-discard-confirm-1440");
  });

  test("Escape with a dirty draft opens the discard confirmation, not the exit", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator('[role="tab"]').filter({ hasText: "About" }).click();
    await page.locator(".chpe-textarea").fill("unsaved words");

    await page.keyboard.press("Escape");
    await expect(page.locator(".chp-confirm")).toBeVisible();

    // A second Escape dismisses the confirmation and returns to editing —
    // the ladder never skips a rung.
    await page.keyboard.press("Escape");
    await expect(page.locator(".chp-confirm")).toHaveCount(0);
    await expect(page.locator(".chpe-root")).toBeVisible();
  });

  test("the backdrop gets the same protection as every other exit", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator('[role="tab"]').filter({ hasText: "About" }).click();
    await page.locator(".chpe-textarea").fill("unsaved words");
    await page.locator(".chp-backdrop").dispatchEvent("mousedown");
    await expect(page.locator(".chp-confirm")).toBeVisible();
  });

  test("Cancel with a CLEAN draft leaves immediately, with no confirmation", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator(".chpe-savebar .chp-btn", { hasText: "Cancel" }).click();
    await expect(page.locator(".chp-confirm")).toHaveCount(0);
    await expect(page.locator(".chpe-root")).toHaveCount(0);
  });

  test("keeping the edits returns to the editor with the draft intact", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator('[role="tab"]').filter({ hasText: "About" }).click();
    await page.locator(".chpe-textarea").fill("precious");
    await page.keyboard.press("Escape");
    await page.locator(".chp-btn", { hasText: "Keep editing" }).click();
    await expect(page.locator(".chpe-textarea")).toHaveValue("precious");
  });
});

test.describe("Profile editing — accessibility", () => {
  const SCAN = ["editClean", "editCanvas", "editConflict", "editFailed", "editOffline", "editAuthorityLost", "editNarrowFields"];

  for (const scene of SCAN) {
    test(`accessibility scan — ${scene} has zero serious or critical violations`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS.desktop1440);
      await openScene(page, scene);
      const results = await new AxeBuilder({ page }).include(".chp-root").analyze();
      const serious = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(
        serious.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s)`),
        `axe found violations in "${scene}"`,
      ).toEqual([]);
    });
  }

  test("accessibility scan — stacked editing at 390 is clean", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phone390);
    await openScene(page, "editClean");
    const results = await new AxeBuilder({ page }).include(".chp-root").analyze();
    const serious = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    expect(serious.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
  });

  test("focus stays contained while editing", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator(".chp-panel").focus();
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const panel = document.querySelector(".chp-panel");
        return !!panel && panel.contains(document.activeElement);
      });
      expect(inside, `focus escaped after ${i + 1} tabs in edit mode`).toBe(true);
    }
  });

  test("the whole editor is reachable and operable by keyboard alone", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    await page.locator(".chp-panel").focus();

    let reachedTab = false;
    for (let i = 0; i < 30 && !reachedTab; i += 1) {
      await page.keyboard.press("Tab");
      reachedTab = await page.evaluate(() => document.activeElement?.getAttribute("role") === "tab");
    }
    expect(reachedTab, "the inspector tabs must be keyboard reachable").toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.locator(".chpe-panel:not([hidden])")).toBeVisible();
    await shot(page, "edit-keyboard-journey-1440");
  });

  test("touch targets clear the floor in the stacked editor", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phone390);
    await openScene(page, "editClean");
    // Only real touch targets: the visually-hidden file input is `aria-hidden`
    // and out of the tab order — it is driven by its own labelled button, which
    // IS measured here.
    const sizes = await page.locator(".chpe-root button:visible, .chpe-root input:visible").evaluateAll((nodes) =>
      nodes
        .filter((n) => n.getAttribute("aria-hidden") !== "true" && !n.closest('[aria-hidden="true"]'))
        .map((n) => ({ tag: n.tagName, height: Math.round(n.getBoundingClientRect().height) })));
    expect(sizes.length, "there must be controls to measure").toBeGreaterThan(0);
    for (const control of sizes) {
      expect(control.height, `a phone ${control.tag} was ${control.height}px tall`).toBeGreaterThanOrEqual(44);
    }
  });

  test("reduced motion removes the widen transition", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "editClean");
    const transition = await page.locator(".chp-panel").evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(transition === "0s" || transition === "0s, 0s").toBeTruthy();
  });
});
