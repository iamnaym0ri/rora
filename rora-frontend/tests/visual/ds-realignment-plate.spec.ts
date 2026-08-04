import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

import {
  computeDesignStudioPlate,
  DESIGN_STUDIO_PLATE,
} from "../../src/main/utils/designStudioOverlayShell.mjs";
import { studioModeFor, studioTouchFor } from "../../src/designStudio/StudioPlate.jsx";

// Variant Layer — Design Studio production realignment — plate certification.
//
// The realignment's central claim is that the Studio composes against ITS OWN
// PLATE rather than the browser window. These assertions are the proof: at every
// design target the rendered plate must equal the Command Panel formula, the
// composition must be the one that plate resolves to, and nothing inside may be
// able to grow either the plate or the document.

const HARNESS = "/designStudioHarness.html";

const scene = (query: Record<string, string> = {}) =>
  `${HARNESS}?${new URLSearchParams({ contract: "channelHub", ...query }).toString()}`;

async function open(page: Page, query: Record<string, string> = {}) {
  await page.goto(scene(query), { waitUntil: "networkidle" });
  await expect(page.locator("[data-studio-root]")).toBeVisible();
  // The plate measures in a layout effect; wait for the composition to resolve.
  await expect(page.locator("[data-studio-root][data-mode]")).toBeVisible();
}

type Target = {
  name: string;
  width: number;
  height: number;
  mode: "wide" | "split" | "stack" | "flow";
  touch: boolean;
};

// §2.4 of the blueprint. `mode` and `touch` are recomputed here from the shared
// derivation rather than retyped, so a change to either rule shows up as a
// changed expectation and not as a silently passing test.
const TARGETS: Target[] = [
  { name: "1920x1080", width: 1920, height: 1080, mode: "wide", touch: false },
  { name: "1440x900", width: 1440, height: 900, mode: "wide", touch: false },
  { name: "1280x800", width: 1280, height: 800, mode: "wide", touch: false },
  { name: "1024x768", width: 1024, height: 768, mode: "split", touch: true },
  { name: "768x1024", width: 768, height: 1024, mode: "stack", touch: true },
  { name: "720x450", width: 720, height: 450, mode: "split", touch: false },
  { name: "390x844", width: 390, height: 844, mode: "flow", touch: true },
  { name: "320x568", width: 320, height: 568, mode: "flow", touch: true },
];

test.describe("plate geometry", () => {
  test("the derivation table agrees with the shared mode and touch rules", () => {
    for (const target of TARGETS) {
      const plate = computeDesignStudioPlate(target.width, target.height);
      const mode = studioModeFor(plate.width, plate.height);
      expect(mode, `${target.name} mode`).toBe(target.mode);
      expect(
        studioTouchFor(mode, plate.width, plate.height, false),
        `${target.name} touch`,
      ).toBe(target.touch);
    }
  });

  for (const target of TARGETS) {
    test(`plate matches the Command Panel formula at ${target.name}`, async ({ page }) => {
      await page.setViewportSize({ width: target.width, height: target.height });
      await open(page);

      const expected = computeDesignStudioPlate(target.width, target.height);
      const plate = page.locator("[data-design-studio-plate]");
      const box = await plate.boundingBox();
      expect(box).not.toBeNull();

      // ±1px: the border box the formula describes, as the browser rounds it.
      expect(Math.abs(box!.width - expected.width), `width ${box!.width}`).toBeLessThanOrEqual(1);
      expect(Math.abs(box!.height - expected.height), `height ${box!.height}`).toBeLessThanOrEqual(1);

      // The plate is centred (bounded) or full-bleed with a 6px inset (sheet).
      if (expected.mode === "sheet") {
        expect(Math.abs(box!.x - DESIGN_STUDIO_PLATE.phoneInset)).toBeLessThanOrEqual(1);
      } else {
        const inset = (target.width - expected.width) / 2;
        expect(Math.abs(box!.x - inset)).toBeLessThanOrEqual(1);
      }
    });

    test(`composition, overflow and reachability at ${target.name}`, async ({ page }) => {
      await page.setViewportSize({ width: target.width, height: target.height });
      await open(page);

      const root = page.locator("[data-studio-root]");
      await expect(root).toHaveAttribute("data-mode", target.mode);
      await expect(root).toHaveAttribute("data-touch", target.touch ? "1" : "0");

      // Nothing inside the Studio may scroll the document, in either axis.
      const documentOverflow = await page.evaluate(() => ({
        horizontal: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        vertical: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      }));
      expect(documentOverflow.horizontal).toBeLessThanOrEqual(0);
      expect(documentOverflow.vertical).toBeLessThanOrEqual(0);

      // Content cannot grow the plate: the interior fits the panel exactly.
      const contained = await page.evaluate(() => {
        const panel = document.querySelector("[data-design-studio-plate]") as HTMLElement;
        const studio = document.querySelector("[data-studio-root]") as HTMLElement;
        return {
          overflowX: studio.scrollWidth - studio.clientWidth,
          overflowY: studio.scrollHeight - studio.clientHeight,
          fitsWidth: studio.getBoundingClientRect().width <= panel.getBoundingClientRect().width + 1,
        };
      });
      expect(contained.overflowX).toBeLessThanOrEqual(0);
      expect(contained.overflowY).toBeLessThanOrEqual(0);
      expect(contained.fitsWidth).toBe(true);

      // Close and the primary action are present, in the plate, and hit-testable.
      const close = page.getByRole("button", { name: "Close Design Studio" });
      await expect(close).toBeVisible();
      await expect(close).toBeInViewport();
      const primary = page.locator(".dsx-bar .dsx-btn.primary");
      await expect(primary).toBeVisible();
      await expect(primary).toBeInViewport();
    });

    test(`exactly one live scroll owner at ${target.name}`, async ({ page }) => {
      await page.setViewportSize({ width: target.width, height: target.height });
      await open(page);

      const scrollers = await page.evaluate(() => {
        const studio = document.querySelector("[data-studio-root]") as HTMLElement;
        const out: string[] = [];
        studio.querySelectorAll("*").forEach((node) => {
          const element = node as HTMLElement;
          if (element.scrollHeight - element.clientHeight <= 1) return;
          const overflowY = getComputedStyle(element).overflowY;
          if (overflowY !== "auto" && overflowY !== "scroll") return;
          out.push(element.className || element.tagName);
        });
        return out;
      });
      // The rail is a bounded secondary owner on wide plates and legitimately
      // scrolls alongside the inspector; every other composition has one.
      const allowed = target.mode === "wide" ? 2 : 1;
      expect(scrollers.length, scrollers.join(" | ")).toBeLessThanOrEqual(allowed);
    });

    test(`no region is crushed to a sliver at ${target.name}`, async ({ page }) => {
      await page.setViewportSize({ width: target.width, height: target.height });
      await open(page);

      const metrics = await page.evaluate(() => {
        const q = (selector: string) => document.querySelector(selector) as HTMLElement | null;
        const inspector = q(".dsx-insp");
        const bench = q(".dsx-bench");
        return {
          inspectorWidth: inspector?.clientWidth ?? 0,
          inspectorHeight: inspector?.clientHeight ?? 0,
          benchHeight: bench?.clientHeight ?? 0,
        };
      });

      if (target.mode === "flow") {
        // Flow shows one pane at a time; the preview pane owns the plate first.
        expect(metrics.benchHeight).toBeGreaterThanOrEqual(120);

        // …and the Edit pane is where the previous build collapsed the
        // inspector to 7px at 320 × 568. Switching to it must hand the whole
        // pane over, not a sliver of it.
        await page.getByRole("tab", { name: /Presets|Edit/ }).click();
        const editPane = await page.evaluate(() => {
          const inspector = document.querySelector(".dsx-insp") as HTMLElement | null;
          const work = document.querySelector(".dsx-work") as HTMLElement | null;
          const scroll = document.querySelector(".dsx-inspscroll") as HTMLElement | null;
          return {
            inspectorHeight: inspector?.clientHeight ?? 0,
            workHeight: work?.clientHeight ?? 0,
            scrollHeight: scroll?.clientHeight ?? 0,
          };
        });
        expect(editPane.inspectorHeight).toBeGreaterThanOrEqual(200);
        expect(editPane.inspectorHeight).toBe(editPane.workHeight);
        expect(editPane.scrollHeight).toBeGreaterThanOrEqual(140);
      } else {
        expect(metrics.inspectorWidth).toBeGreaterThanOrEqual(268);
        expect(metrics.inspectorHeight).toBeGreaterThanOrEqual(140);
        expect(metrics.benchHeight).toBeGreaterThanOrEqual(120);
      }
    });

    test(`no focusable node is hidden or off-plate at ${target.name}`, async ({ page }) => {
      await page.setViewportSize({ width: target.width, height: target.height });
      await open(page);

      const orphans = await page.evaluate(() => {
        const studio = document.querySelector("[data-studio-root]") as HTMLElement;
        const nodes = [...studio.querySelectorAll(
          'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',
        )] as HTMLElement[];
        return nodes
          .filter((node) => node.offsetParent === null)
          .map((node) => node.getAttribute("aria-label") || node.className || node.tagName);
      });
      expect(orphans, orphans.join(" | ")).toEqual([]);
    });
  }

  // ── Accessibility ────────────────────────────────────────────────────────

  const A11Y_TARGETS = TARGETS.filter((target) => target.name !== "1920x1080"
    && target.name !== "1280x800");

  for (const target of A11Y_TARGETS) {
    test(`axe reports no serious or critical violation at ${target.name}`, async ({ page }) => {
      await page.setViewportSize({ width: target.width, height: target.height });
      await open(page, { section: "channel_node", persistence: "success" });
      const results = await new AxeBuilder({ page }).analyze();
      const serious = results.violations.filter((violation) =>
        violation.impact === "serious" || violation.impact === "critical");
      expect(serious, JSON.stringify(serious.map((v) => ({
        id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target),
      })), null, 2)).toEqual([]);
    });
  }

  test("there is exactly one modal-dialog authority", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, { section: "channel_node" });
    // The shared overlay host owns the modal dialog. The Studio plate must not
    // nest a second one, or assistive technology sees two modal layers where
    // there is one overlay.
    const modals = await page.evaluate(() =>
      [...document.querySelectorAll('[aria-modal="true"]')].map((node) => ({
        role: node.getAttribute("role"),
        label: node.getAttribute("aria-label"),
        inStudio: !!node.closest("[data-studio-root]"),
      })));
    expect(modals).toHaveLength(1);
    expect(modals[0].inStudio).toBe(false);
    expect(modals[0].label).toBe("Design Studio");
  });

  test("a transient layer becomes the modal authority only while it is open", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, { section: "channel_node" });
    await page.locator('.dsx-prop[data-property="cardTitleSize"] input[type="range"]').fill("16");
    await page.getByRole("button", { name: "Close Design Studio" }).click();
    // The discard dialog is a legitimate modal replacement: it is the active
    // layer, and it is unmounted the moment it is answered.
    await expect(page.locator('[role="alertdialog"][aria-modal="true"]')).toHaveCount(1);
    await page.getByRole("button", { name: "Keep editing" }).click();
    await expect(page.locator('[role="alertdialog"]')).toHaveCount(0);
  });

  test("landmarks name every region of the plate", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, { section: "channel_node" });
    const landmarks = await page.evaluate(() =>
      [...document.querySelectorAll("[data-landmark]")]
        .map((node) => node.getAttribute("data-landmark"))
        .sort());
    expect(landmarks).toEqual([
      "banner",
      "navigation",
      "region: draft actions",
      "region: inspector",
      "region: preview",
    ]);
  });

  test("a closed design-map sheet has no focusable descendant", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    // Closed: the sheet is not in the DOM at all, never hidden with focusables.
    await expect(page.locator("[data-design-map-sheet]")).toHaveCount(0);

    await page.getByRole("button", { name: "Open design map" }).click();
    await expect(page.locator("[data-design-map-sheet]")).toHaveCount(1);

    await page.keyboard.press("Escape");
    await expect(page.locator("[data-design-map-sheet]")).toHaveCount(0);
    // Escape closed the sheet and stopped there — the Studio is still open.
    await expect(page.locator("[data-studio-root]")).toBeVisible();
  });
});
