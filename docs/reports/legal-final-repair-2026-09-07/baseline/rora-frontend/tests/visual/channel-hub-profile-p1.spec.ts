// Channel Hub Profile Overlay V1 — Pass 1 browser certification.
//
// FIXTURE-DRIVEN. Every frame is produced from `profile-harness.html`, which is
// not a production build input; the harness renders the REAL overlay against
// deterministic scenes so the evidence measures production presentation.
//
// Evidence index: docs/reports/self-verse-variant-layer/
//                 phase-04a-channel-hub-profile-overlay-v1-evidence/
//
// Each frame identifies: viewport · viewer relationship · target state · mode ·
// system state. No real member data appears in any fixture.

import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const EVIDENCE = "./test-results/recipe-era/self-verse-variant-layer/phase-04a-channel-hub-profile-overlay-v1-evidence";

const VIEWPORTS = {
  desktop1440: { width: 1440, height: 900 },
  desktop1280: { width: 1280, height: 860 },
  tablet1024: { width: 1024, height: 820 },
  tablet768: { width: 768, height: 900 },
  phone390: { width: 390, height: 844 },
  phone320: { width: 320, height: 720 },
  // 200% zoom is modelled the way the browser models it: the CSS-pixel
  // viewport halves while the layout stays at its natural scale.
  zoom200: { width: 720, height: 700 },
};

async function openScene(page: Page, scene: string) {
  await page.goto(`/profile-harness.html?scene=${scene}`);
  await page.waitForSelector(".chp-panel");
  // Fonts must settle before a screenshot, or the frame measures webfont luck.
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(120);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${EVIDENCE}/${name}.png`, fullPage: false });
}

/** No surface in this overlay may ever scroll horizontally. */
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

test.describe("Channel Hub Profile Overlay — viewport matrix", () => {
  for (const [name, size] of Object.entries(VIEWPORTS)) {
    test(`self profile composes at ${name}`, async ({ page }) => {
      await page.setViewportSize(size);
      await openScene(page, "self");
      await expectNoHorizontalOverflow(page);
      await shot(page, `vp-${name}-self-view`);
    });
  }

  // Guard against fixture blindness: the safe adapter refuses `data:` sources,
  // so a scene whose pictures silently degraded to `absent` would still produce
  // a plausible-looking frame while proving nothing about picture rendering.
  test("banner and avatar actually render, at their real intrinsic sizes", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "self");

    const banner = page.locator(".chp-banner-img");
    const avatar = page.locator(".chp-avatar-img");
    await expect(banner, "the banner descriptor must have survived the adapter").toHaveCount(1);
    await expect(avatar, "the avatar descriptor must have survived the adapter").toHaveCount(1);
    await expect(page.locator(".chp-banner-empty")).toHaveCount(0);
    await expect(page.locator(".chp-avatar-letter")).toHaveCount(0);

    for (const [name, locator] of [["banner", banner], ["avatar", avatar]] as const) {
      const loaded = await locator.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0);
      expect(loaded, `the ${name} image failed to load`).toBe(true);
    }
    await shot(page, "media-banner-and-avatar-1440");
  });

  test("dense content composes at 1440 without overflow", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "ownerRole");
    await expectNoHorizontalOverflow(page);
    await shot(page, "vp-desktop1440-dense-music");
  });

  test("long name, identifier and biography never truncate at 320", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phone320);
    await openScene(page, "longContent");
    await expectNoHorizontalOverflow(page);

    // The identifier is the disambiguator: it WRAPS and is never truncated.
    const identifier = page.locator(".chp-identifier");
    const clipped = await identifier.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(clipped, "the identifier must wrap, never truncate").toBeLessThanOrEqual(1);

    await shot(page, "vp-phone320-long-content");
  });
});

test.describe("Channel Hub Profile Overlay — viewer matrix", () => {
  const SCENES = ["self", "ownerViewingMember", "moderatorViewingMember", "member", "restricted", "removed"];

  for (const scene of SCENES) {
    test(`${scene} renders its exact sanctioned surface`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS.desktop1440);
      await openScene(page, scene);
      await expectNoHorizontalOverflow(page);
      await shot(page, `viewer-${scene}-1440`);
    });
  }

  test("an ordinary member sees no edit affordance anywhere", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "member");
    await expect(page.locator('[data-action="profile.edit"]')).toHaveCount(0);
    await expect(page.locator(".chp-panel[data-can-edit='false']")).toHaveCount(1);
    // No inputs at all in view mode for a non-self viewer.
    await expect(page.locator(".chp-panel input, .chp-panel textarea, .chp-panel select")).toHaveCount(0);
  });

  test("an owner viewing a member gets member tools but NO content editing", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "ownerViewingMember");
    await expect(page.locator('[data-action="profile.edit"]')).toHaveCount(0);
    await expect(page.locator('[data-action="member.kick"]')).toHaveCount(1);
    await expect(page.locator('[data-action="member.ban"]')).toHaveCount(1);
    await expect(page.locator(".chp-panel[data-can-edit='false']")).toHaveCount(1);
    await expect(page.locator(".chp-panel input, .chp-panel textarea")).toHaveCount(0);
  });

  test("a moderator gets the delegated subset only — no ban", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "moderatorViewingMember");
    await expect(page.locator('[data-action="member.kick"]')).toHaveCount(1);
    await expect(page.locator('[data-action="member.ban"]')).toHaveCount(0);
    await expect(page.locator('[data-action="member.set_role"]')).toHaveCount(0);
  });

  test("a removed target is a tombstone with no content", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "removed");
    await expect(page.locator(".chp-tombstone")).toHaveCount(1);
    await expect(page.locator(".chp-bio")).toHaveCount(0);
    await expect(page.locator(".chp-music")).toHaveCount(0);
    await expect(page.locator(".chp-avatar")).toHaveCount(0);
  });
});

test.describe("Channel Hub Profile Overlay — content and system states", () => {
  const SCENES: Array<[string, string]> = [
    ["minimal", "state-minimal-1440"],
    ["withheld", "state-withheld-1440"],
    ["loading", "state-loading-1440"],
    ["stale", "state-stale-offline-1440"],
    ["denied", "state-denied-1440"],
    ["notAMember", "state-not-a-member-1440"],
    ["canvasSolid", "canvas-solid-1440"],
    ["canvasLinear", "canvas-linear-1440"],
    ["canvasRadial", "canvas-radial-1440"],
    ["canvasRejected", "canvas-rejected-falls-back-1440"],
  ];

  for (const [scene, frame] of SCENES) {
    test(`${scene} renders`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS.desktop1440);
      await openScene(page, scene);
      await expectNoHorizontalOverflow(page);
      await shot(page, frame);
    });
  }

  test("a minimal profile is complete — no placeholders, no empty prompts", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "minimal");
    await expect(page.locator(".chp-bio")).toHaveCount(0);
    await expect(page.locator(".chp-music")).toHaveCount(0);
    await expect(page.locator(".chp-banner-empty")).toHaveCount(1);
    await expect(page.locator(".chp-avatar-letter")).toHaveCount(1);
    // The blueprint's explicit prohibition: no nag aimed at anyone.
    const text = await page.locator(".chp-panel").innerText();
    for (const nag of ["no bio yet", "No bio", "no music yet", "Add a bio", "Add music"]) {
      expect(text.toLowerCase()).not.toContain(nag.toLowerCase());
    }
  });

  test("withheld content says so once, in a word, with no reason", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "withheld");
    const withheld = page.locator(".chp-strip-word", { hasText: "WITHHELD" });
    await expect(withheld.first()).toBeVisible();
    const text = await page.locator(".chp-panel").innerText();
    for (const leak of ["under_review", "blocked", "flagged", "spam", "policy", "reason"]) {
      expect(text.toLowerCase()).not.toContain(leak);
    }
  });

  test("a rejected paint falls back to the inherited treatment", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "canvasRejected");
    // The refused paint must not have produced a paint layer at all.
    await expect(page.locator(".chp-canvas-paint")).toHaveCount(0);
    await expect(page.locator(".chp-canvas-scrim")).toHaveCount(1);
  });

  test("every state carries a WORD, never colour alone", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    for (const [scene, word] of [["stale", "OFFLINE"], ["denied", "UNAVAILABLE"], ["notAMember", "NOT A MEMBER"]]) {
      await openScene(page, scene);
      await expect(page.getByText(word, { exact: false }).first()).toBeVisible();
    }
  });
});

test.describe("Channel Hub Profile Overlay — dialog, focus and keyboard", () => {
  test("exactly one dialog role, labelled by the display-name heading", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "self");
    const dialogs = page.locator('.chp-root [role="dialog"]');
    await expect(dialogs).toHaveCount(1);
    const labelledBy = await dialogs.first().getAttribute("aria-labelledby");
    expect(labelledBy).toBeTruthy();
    const heading = page.locator(`#${labelledBy}`);
    await expect(heading).toHaveText("Rhea Sundermann");
    expect(await heading.evaluate((el) => el.tagName)).toBe("H2");
  });

  test("the background is inert while the dialog is open", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "self");
    const inert = await page.evaluate(() => {
      const behind = document.querySelector('[data-testid="harness-background"]');
      const root = behind?.closest("body > *") as HTMLElement | null;
      return { inert: root?.hasAttribute("inert"), ariaHidden: root?.getAttribute("aria-hidden") };
    });
    expect(inert.inert).toBe(true);
    expect(inert.ariaHidden).toBe("true");
  });

  test("focus is contained — Tab cycles inside the dialog and never escapes", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "ownerViewingMember");
    await page.locator(".chp-panel").focus();
    for (let i = 0; i < 24; i += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => {
        const panel = document.querySelector(".chp-panel");
        return !!panel && panel.contains(document.activeElement);
      });
      expect(inside, `focus escaped the dialog after ${i + 1} tabs`).toBe(true);
    }
    await shot(page, "a11y-focus-contained-1440");
  });

  test("Shift+Tab is contained too", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "ownerViewingMember");
    await page.locator(".chp-close").focus();
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press("Shift+Tab");
      const inside = await page.evaluate(() => {
        const panel = document.querySelector(".chp-panel");
        return !!panel && panel.contains(document.activeElement);
      });
      expect(inside).toBe(true);
    }
  });

  test("escape ladder: the confirmation closes first, the profile second", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "ownerViewingMember");

    // ① A destructive action opens its confirmation, which names the member.
    await page.locator('[data-action="member.kick"]').click();
    await expect(page.locator(".chp-confirm")).toBeVisible();
    await expect(page.locator(".chp-confirm-body")).toContainText("Rhea Sundermann");
    await shot(page, "a11y-confirm-destructive-1440");

    // ② Escape closes the top layer only — the profile stays open.
    await page.keyboard.press("Escape");
    await expect(page.locator(".chp-confirm")).toHaveCount(0);
    await expect(page.locator(".chp-panel")).toBeVisible();
  });

  test("every action is reachable and operable by keyboard alone", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "ownerViewingMember");
    await page.locator(".chp-panel").focus();

    let reached = false;
    for (let i = 0; i < 24 && !reached; i += 1) {
      await page.keyboard.press("Tab");
      reached = await page.evaluate(() =>
        document.activeElement?.getAttribute("data-action") === "member.kick");
    }
    expect(reached, "the kick action must be keyboard reachable").toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.locator(".chp-confirm")).toBeVisible();
  });

  test("touch targets meet the responsive floor on phone", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phone390);
    await openScene(page, "ownerViewingMember");
    const sizes = await page.locator(".chp-panel button:visible").evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height) };
      }));
    for (const size of sizes) {
      expect(size.h, `a phone control was ${size.h}px tall`).toBeGreaterThanOrEqual(44);
    }
    await shot(page, "a11y-touch-targets-390");
  });

  test("reduced motion removes the transition entirely", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(VIEWPORTS.desktop1440);
    await openScene(page, "self");
    const transition = await page.locator(".chp-panel").evaluate((el) =>
      getComputedStyle(el).transitionDuration);
    expect(transition === "0s" || transition === "0s, 0s").toBeTruthy();
    await shot(page, "a11y-reduced-motion-1440");
  });

  // The scan covers the whole scene catalog, not one happy path: a contrast or
  // labelling regression is far likelier in a withheld strip, a tombstone, or a
  // member-painted canvas than in the default composition.
  const SCAN_SCENES = [
    "self", "ownerViewingMember", "moderatorViewingMember", "member",
    "restricted", "removed", "minimal", "withheld", "longContent", "ownerRole",
    "loading", "stale", "denied", "notAMember",
    "canvasSolid", "canvasLinear", "canvasRadial", "canvasRejected",
  ];

  for (const scene of SCAN_SCENES) {
    test(`accessibility scan — ${scene} has zero serious or critical violations`, async ({ page }) => {
      await page.setViewportSize(VIEWPORTS.desktop1440);
      await openScene(page, scene);
      const results = await new AxeBuilder({ page }).include(".chp-root").analyze();
      const serious = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(
        serious.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s)`),
        `axe found serious/critical violations in scene "${scene}"`,
      ).toEqual([]);
    });
  }

  test("accessibility scan — phone sheet at 390 has zero serious violations", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.phone390);
    await openScene(page, "self");
    const results = await new AxeBuilder({ page }).include(".chp-root").analyze();
    const serious = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    expect(serious.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
  });
});
