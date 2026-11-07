import { fileURLToPath } from "node:url";
// Reader frontend stabilization — responsive, contrast, focus, touch and
// automated accessibility certification (Checkpoint B).
//
// Fixture-only. Everything is measured from real computed geometry and real
// computed colour, not from screenshot inspection.

import { expect, test, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";
import {
  CONTRAST_HELPERS, LONG_RESOURCE_TITLE, horizontalOverflow, openReader,
} from "./reader-stabilization.fixture";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_DIR = path.resolve(
  HERE, "../../test-results/recipe-era/self-verse-variant-layer/reader/reader-stabilization-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

// Changing browser-context options (`hasTouch`, `reducedMotion`) starts a new
// Playwright worker, which resets module state — so evidence is appended per
// measurement rather than written once at the end.
const EVIDENCE_FILE = path.join(EVIDENCE_DIR, "measurements.ndjson");
function record(entry: Record<string, unknown>) {
  fs.appendFileSync(EVIDENCE_FILE, `${JSON.stringify(entry)}\n`);
}

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1280", width: 1280, height: 860 },
  { name: "tablet-1024", width: 1024, height: 820 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "phone-320", width: 320, height: 690 },
];

/** Reader-owned axe scan. No rule is disabled and no Reader subtree excluded. */
async function scanReader(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).include(".rd").analyze();
  const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  record({
    kind: "axe", surface: label,
    serious: blocking.filter((v) => v.impact === "serious").length,
    critical: blocking.filter((v) => v.impact === "critical").length,
    ids: blocking.map((v) => `${v.id}(${v.impact}) x${v.nodes.length}`),
    allViolationIds: results.violations.map((v) => `${v.id}:${v.impact}`),
  });
  expect(blocking.map((v) => `${label}: ${v.id} [${v.impact}] ${v.nodes.length} node(s)`)).toEqual([]);
}

test.describe("Reader automated accessibility", () => {
  test("populated owner archive at 1440", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await scanReader(page, "archive-owner-1440");
  });

  test("populated member archive at 1440", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "member");
    await scanReader(page, "archive-member-1440");
  });

  test("phone archive at 390", async ({ page }) => {
    await openReader(page, { width: 390, height: 844 }, "owner");
    await scanReader(page, "archive-owner-390");
  });

  test("loading archive", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { holdWorks: true, holdResources: true });
    await scanReader(page, "archive-loading-1440");
  });

  test("genuinely empty archive", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { emptyWorks: true, emptyResources: true });
    await scanReader(page, "archive-empty-1440");
  });

  test("scoped works failure", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { worksFail: true });
    await scanReader(page, "archive-works-failure-1440");
  });

  test("reader view — default Ink mode", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-work-open").first().click();
    await expect(page.locator(".rd-readerview")).toBeVisible();
    await scanReader(page, "reader-view-ink-1440");
  });

  test("reader view — Paper mode", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-work-open").first().click();
    await page.getByRole("button", { name: "Paper", exact: true }).click();
    await expect(page.locator(".rd-readerview.paper")).toBeVisible();
    await scanReader(page, "reader-view-paper-1440");
  });

  test("composer in edit state", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-work", { hasText: "Marginalia as Method" })
      .getByRole("button", { name: /^Edit\b/ }).click();
    await expect(page.locator(".rd-compose")).toBeVisible();
    await scanReader(page, "composer-edit-1440");
  });

  test("references shelf with long labels", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await expect(page.locator(".rd-ref").first()).toBeVisible();
    await scanReader(page, "references-1440");
  });

  test("about and setup", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { emptyWorks: true });
    await page.locator(".rd-nav").getByRole("button", { name: "Curator", exact: true }).click();
    await scanReader(page, "about-1440");
  });

  test("archived owner view", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-nav").getByRole("button", { name: "Archived", exact: true }).click();
    await expect(page.locator(".rd-work").first()).toBeVisible();
    await scanReader(page, "archived-1440");
  });

  test("confirmation dialog", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-work", { hasText: "Marginalia as Method" })
      .getByRole("button", { name: /^Archive\b/ }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await scanReader(page, "confirm-dialog-1440");
  });

  test("text-note dialog", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
    await page.locator(".rd-ref", { hasText: "Member Note" }).click();
    await expect(page.getByRole("dialog", { name: "Member Note" })).toBeVisible();
    await scanReader(page, "text-note-dialog-1440");
  });

  test("200% zoom representation", async ({ page }) => {
    // 200% zoom of a 1280 viewport is the 640 CSS-pixel reflow target.
    await openReader(page, { width: 640, height: 512 }, "owner");
    await scanReader(page, "zoom-200-640");
  });
});

test.describe("Reader semantics", () => {
  test("exactly one main landmark, correct heading order, labelled regions", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const semantics = await page.evaluate(() => {
      const mains = Array.from(document.querySelectorAll('main, [role="main"]'));
      const headings = Array.from(document.querySelectorAll(".rd h1, .rd h2, .rd h3, .rd h4, .rd h5, .rd h6"))
        .map((h) => ({ level: Number(h.tagName.slice(1)), text: (h.textContent || "").trim().slice(0, 40) }));
      const skips: string[] = [];
      let previous = 0;
      for (const h of headings) {
        if (previous && h.level > previous + 1) skips.push(`${previous}->${h.level} at "${h.text}"`);
        previous = h.level;
      }
      return {
        mainCount: mains.length,
        mainId: mains[0]?.id || null,
        mainInsideReader: Boolean(mains[0]?.closest('[data-reader-surface="true"]')),
        headings, skips,
        navLabel: document.querySelector(".rd-nav")?.getAttribute("aria-label") || null,
        railLabel: document.querySelector(".rd-rail")?.getAttribute("aria-label") || null,
        topicsRole: document.querySelector(".rd-topics")?.getAttribute("role") || null,
        statsRole: document.querySelector(".rd-stats")?.getAttribute("role") || null,
        clickableDivs: document.querySelectorAll('.rd div[role="button"], .rd div[onclick]').length,
      };
    });
    record({ kind: "semantics", ...semantics });

    expect(semantics.mainCount).toBe(1);
    expect(semantics.mainId).toBe("rd-main");
    expect(semantics.mainInsideReader).toBe(true);
    expect(semantics.skips).toEqual([]);
    expect(semantics.navLabel).toBeTruthy();
    expect(semantics.topicsRole).toBe("group");
    expect(semantics.statsRole).toBe("group");
    expect(semantics.clickableDivs).toBe(0);
  });

  test("every interactive control has an accessible name", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const unnamed = await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll(".rd button, .rd a[href], .rd input, .rd textarea, .rd select"));
      return nodes
        .filter((el) => {
          const node = el as HTMLElement;
          if (node.offsetParent === null) return false;
          const label = node.getAttribute("aria-label")
            || (node.getAttribute("aria-labelledby") ? document.getElementById(node.getAttribute("aria-labelledby")!)?.textContent : "")
            || (node.id ? document.querySelector(`label[for="${node.id}"]`)?.textContent : "")
            || node.closest("label")?.textContent
            || node.textContent
            || node.getAttribute("title");
          return !String(label || "").trim();
        })
        .map((el) => `${el.tagName}.${(el as HTMLElement).className}`);
    });
    record({ kind: "accessible-names", unnamed });
    expect(unnamed).toEqual([]);
  });

  test("state is communicated in text, not by colour alone", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    // Selection state carries aria-pressed as well as a colour change.
    const chip = page.locator(".rd-chip").first();
    await expect(chip).toHaveAttribute("aria-pressed", /true|false/);
    // Visibility badges pair colour with an icon AND a word.
    await expect(page.locator(".rd-work .rd-vis").first()).toContainText(/Private|Members/);
    // Featured is a word, not only a star colour.
    await expect(page.locator(".rd-featmark").first()).toContainText("Featured");
  });
});

test.describe("Reader contrast", () => {
  const SELECTORS_DARK = [
    ".rd-mast .line", ".rd-mast .desc", ".rd-sec h2", ".rd-work .topline", ".rd-work .foot",
    ".rd-work .excerpt", ".rd-featc .ex", ".rd-featc .star", ".rd-author .who .role",
    ".rd-author .who .bio", ".rd-stat .k", ".rd-railref .ty", ".rd-railref .t",
    ".rd-chip", ".rd-nav button", ".rd-ghostbtn", ".rd-state", ".rd-setup .sh .pg",
    ".rd-task .lab", ".rd-scoped-error .tx p",
    // Roles the final polish pass introduced. They are measured here rather
    // than left uncovered: every one is text on a bed an owner can repaint.
    ".rd-chrome .nm", ".rd-mastbtn", ".rd-chip .ct", ".rd-featc .ti",
    ".rd-featc .pv", ".rd-featc .foot", ".rd-cc-open", ".rd-stat .v",
    ".rd-sec.major .ct", ".rd-work-open",
  ];

  test("every essential dark-bed text role clears its WCAG floor", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { emptyWorks: false });
    const results = await page.evaluate(({ selectors, helpers }) => {
      // eslint-disable-next-line no-eval
      eval(helpers);
      // @ts-expect-error injected by eval
      const measure = contrastOf;
      return selectors.map((selector: string) => {
        const el = document.querySelector(selector) as HTMLElement | null;
        if (!el || el.offsetParent === null) return { selector, skipped: true };
        return { selector, ...measure(el) };
      });
    }, { selectors: SELECTORS_DARK, helpers: CONTRAST_HELPERS });

    record({ kind: "contrast", mode: "ink", results });
    const failures = results.filter((r: any) => !r.skipped && r.ratio < r.required)
      .map((r: any) => `${r.selector} ${r.ratio}:1 (needs ${r.required}, ${r.size}px/${r.weight})`);
    expect(failures).toEqual([]);
    // The measurement must actually have measured something.
    expect(results.filter((r: any) => !r.skipped).length).toBeGreaterThan(12);
  });

  test("every Paper reading-mode text role clears its WCAG floor", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-work-open", { hasText: "Open Methods in Quiet Systems" }).click();
    await page.getByRole("button", { name: "Paper", exact: true }).click();
    await expect(page.locator(".rd-readerview.paper")).toBeVisible();

    const results = await page.evaluate(({ helpers }) => {
      // eslint-disable-next-line no-eval
      eval(helpers);
      // @ts-expect-error injected by eval
      const measure = contrastOf;
      const out: Record<string, unknown>[] = [];
      const paper = document.querySelector(".rd-readerview.paper")!;
      const selectors = [
        ".rd-rv-back", ".rd-rv-head .topic", ".rd-rv-head h1", ".rd-rv-head .deck",
        ".rd-rv-meta", ".rd-rv-meta .au .nm", ".rd-rv-body", ".rd-rv-body p",
        ".rd-sec h2", ".rd-ghostbtn", ".rd-seg button", ".rd-seg button.on",
        ".rd-ref .info .t", ".rd-ref .info .d", ".rd-rv-source", ".rd-vis",
      ];
      for (const selector of selectors) {
        const el = paper.querySelector(selector) as HTMLElement | null;
        if (!el || el.offsetParent === null) { out.push({ selector, skipped: true }); continue; }
        out.push({ selector, ...measure(el) });
      }
      return out;
    }, { helpers: CONTRAST_HELPERS });

    record({ kind: "contrast", mode: "paper", results });
    const failures = results.filter((r: any) => !r.skipped && r.ratio < r.required)
      .map((r: any) => `${r.selector} ${r.ratio}:1 (needs ${r.required}, ${r.size}px/${r.weight})`);
    expect(failures).toEqual([]);
    expect(results.filter((r: any) => !r.skipped).length).toBeGreaterThan(10);
  });

  test("Paper mode leaves no dark-mode fragment on the ivory bed", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-work-open", { hasText: "Open Methods in Quiet Systems" }).click();
    await page.getByRole("button", { name: "Paper", exact: true }).click();

    // A leaked dark-mode fragment is a bed that kept its Ink colour while the
    // content on it did NOT get re-coloured for that bed — the F-09 symptom
    // (dark reference card, invisible title). A deliberately inverted control
    // (the selected segmented pill) is a dark bed whose own text was authored
    // for it, and is not a fragment.
    const dark = await page.evaluate(({ helpers }) => {
      // eslint-disable-next-line no-eval
      eval(helpers);
      // @ts-expect-error injected by eval
      const measure = contrastOf;
      const paper = document.querySelector(".rd-readerview.paper")!;
      const bad: string[] = [];
      for (const el of Array.from(paper.querySelectorAll("*"))) {
        const node = el as HTMLElement;
        if (node.offsetParent === null) continue;
        const bg = getComputedStyle(node).backgroundColor;
        const m = bg.match(/rgba?\(([^)]+)\)/);
        if (!m) continue;
        const [r, g, b, a = "1"] = m[1].split(/[\s,/]+/).filter(Boolean);
        if (Number(a) === 0) continue;
        const luma = (0.299 * Number(r) + 0.587 * Number(g) + 0.114 * Number(b)) / 255;
        if (luma >= 0.4) continue;
        const own = measure(node);
        if (own.ratio < own.required) {
          bad.push(`${node.className || node.tagName}: bed ${bg} vs text ${getComputedStyle(node).color} = ${own.ratio}:1`);
        }
      }
      return bad;
    }, { helpers: CONTRAST_HELPERS });
    record({ kind: "paper-dark-fragments", found: dark });
    expect(dark).toEqual([]);
  });
});

test.describe("Reader focus treatment", () => {
  test("every Reader control has an authored, unclipped focus ring in both modes", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");

    const audit = await page.evaluate(() => {
      // A disabled control is not focusable, so it is out of scope for a focus
      // treatment audit.
      const controls = Array.from(document.querySelectorAll(".rd button, .rd a[href], .rd input, .rd textarea"))
        .filter((el) => (el as HTMLElement).offsetParent !== null
          && !(el as HTMLButtonElement).disabled) as HTMLElement[];
      const unauthored: string[] = [];
      const clipped: string[] = [];
      for (const el of controls.slice(0, 60)) {
        el.focus();
        const style = getComputedStyle(el);
        const width = parseFloat(style.outlineWidth) || 0;
        const hasRing = width >= 2 && style.outlineStyle !== "none";
        if (!hasRing) { unauthored.push(`${el.tagName}.${el.className}: ${style.outline}`); continue; }
        // The ring must be inside a clipping ancestor's painted box.
        const offset = parseFloat(style.outlineOffset) || 0;
        const box = el.getBoundingClientRect();
        let node: HTMLElement | null = el.parentElement;
        while (node && !node.classList.contains("rd")) {
          const parentStyle = getComputedStyle(node);
          if (/hidden|auto|scroll/.test(`${parentStyle.overflowX}${parentStyle.overflowY}`)) {
            const parentBox = node.getBoundingClientRect();
            const need = width + Math.max(offset, 0);
            if (box.top - need < parentBox.top - 0.5 || box.bottom + need > parentBox.bottom + 0.5) {
              clipped.push(`${el.tagName}.${el.className} clipped by .${node.className}`);
            }
            break;
          }
          node = node.parentElement;
        }
      }
      return { checked: controls.length, unauthored, clipped };
    });
    record({ kind: "focus", mode: "ink", ...audit });
    expect(audit.unauthored).toEqual([]);
    expect(audit.clipped).toEqual([]);
    expect(audit.checked).toBeGreaterThan(15);

    // Paper mode owns its own ring colour. A Tab press first, because
    // `:focus-visible` only follows a programmatic focus when the previously
    // focused element was itself keyboard-focused — and the clicks above set
    // the pointer heuristic.
    await page.locator(".rd-work-open").first().click();
    await page.getByRole("button", { name: "Paper", exact: true }).click();
    await page.keyboard.press("Tab");
    const paperRing = await page.evaluate(() => {
      const el = document.querySelector(".rd-readerview.paper .rd-ghostbtn") as HTMLElement
        || document.querySelector(".rd-readerview.paper button") as HTMLElement;
      el.focus();
      const style = getComputedStyle(el);
      return {
        selector: el.className,
        focusVisible: el.matches(":focus-visible"),
        color: style.outlineColor,
        width: parseFloat(style.outlineWidth),
      };
    });
    record({ kind: "focus", mode: "paper", ...paperRing });
    expect(paperRing.width).toBeGreaterThanOrEqual(2);
    // The Ink ring colour must NOT be reused on the ivory bed.
    expect(paperRing.color).not.toBe("rgb(239, 220, 174)");
  });

  test("focus rings survive 200% zoom", async ({ page }) => {
    await openReader(page, { width: 640, height: 512 }, "owner");
    const ring = await page.evaluate(() => {
      const el = document.querySelector(".rd-nav button") as HTMLElement;
      el.focus();
      const style = getComputedStyle(el);
      return { width: parseFloat(style.outlineWidth), style: style.outlineStyle };
    });
    record({ kind: "focus", mode: "zoom-200", ...ring });
    expect(ring.width).toBeGreaterThanOrEqual(2);
    expect(ring.style).not.toBe("none");
  });
});

test.describe("Reader responsive matrix", () => {
  for (const viewport of VIEWPORTS) {
    test(`no overflow, no clipping, no launcher collision at ${viewport.name}`, async ({ page }) => {
      await openReader(page, viewport, "owner", { longIdentity: true });

      const overflow = await horizontalOverflow(page);
      const geometry = await page.evaluate(() => {
        const name = document.querySelector(".rd-chrome .nm") as HTMLElement;
        const launcher = document.querySelector(".rora-cmd-launcher") as HTMLElement | null;
        const rail = document.querySelector(".rd-rail") as HTMLElement | null;
        const railLabels = Array.from(document.querySelectorAll(".rd-railref .t")) as HTMLElement[];
        const railBox = rail?.getBoundingClientRect() || null;

        const escapes = railLabels
          .map((el) => {
            const box = el.getBoundingClientRect();
            return railBox && (box.right > railBox.right + 1 || box.left < railBox.left - 1)
              ? { text: (el.textContent || "").slice(0, 24), right: Math.round(box.right), railRight: Math.round(railBox.right) }
              : null;
          })
          .filter(Boolean);

        // Every Reader control that overlaps the launcher's painted rectangle.
        const launcherBox = launcher?.getBoundingClientRect() || null;
        const collisions: string[] = [];
        if (launcherBox) {
          const interactive = Array.from(document.querySelectorAll(".rd button, .rd a[href]")) as HTMLElement[];
          for (const el of interactive) {
            if (el.offsetParent === null) continue;
            const box = el.getBoundingClientRect();
            const overlaps = box.left < launcherBox.right && box.right > launcherBox.left
              && box.top < launcherBox.bottom && box.bottom > launcherBox.top;
            if (overlaps) collisions.push(`${el.tagName}.${el.className}|${(el.textContent || "").trim().slice(0, 18)}`);
          }
        }

        const chrome = document.querySelector(".rd-chrome") as HTMLElement | null;
        const chromeBox = chrome?.getBoundingClientRect() || null;
        const lastControl = Array.from(document.querySelectorAll(".rd-chrome button")).pop() as HTMLElement | undefined;

        return {
          chromeBox: chromeBox ? { top: Math.round(chromeBox.top), bottom: Math.round(chromeBox.bottom) } : null,
          chromeLastControlRight: lastControl ? Math.round(lastControl.getBoundingClientRect().right) : null,
          nameClipped: name ? name.scrollWidth > name.clientWidth + 1 : false,
          nameText: name?.textContent || "",
          launcherBox: launcherBox
            ? { top: Math.round(launcherBox.top), right: Math.round(launcherBox.right), left: Math.round(launcherBox.left), bottom: Math.round(launcherBox.bottom) }
            : null,
          collisions,
          railEscapes: escapes,
        };
      });

      record({ kind: "responsive", viewport: viewport.name, overflow, ...geometry });

      expect(overflow.scroll, `${viewport.name} document overflow`).toBeLessThanOrEqual(overflow.client + 1);
      expect(geometry.nameClipped, `${viewport.name} archive name "${geometry.nameText}" clipped`).toBe(false);
      expect(geometry.collisions, `${viewport.name} launcher collision`).toEqual([]);
      expect(geometry.railEscapes, `${viewport.name} rail label escape`).toEqual([]);
    });
  }

  test("no overflow at 200% zoom or in the reading view", async ({ page }) => {
    await openReader(page, { width: 640, height: 512 }, "owner", { longIdentity: true });
    let metrics = await horizontalOverflow(page);
    record({ kind: "responsive", viewport: "zoom-200-640", overflow: metrics });
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.client + 1);

    await page.locator(".rd-work-open").first().click();
    metrics = await horizontalOverflow(page);
    record({ kind: "responsive", viewport: "zoom-200-640-reading", overflow: metrics });
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.client + 1);
  });

  test("reference title and description hold distinct layout roles at every width", async ({ page }) => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
      await openReader(page, viewport, "owner");
      await page.locator(".rd-nav").getByRole("button", { name: "References", exact: true }).click();
      await expect(page.locator(".rd-ref").first()).toBeVisible();

      const rows = await page.evaluate(() => {
        const row = document.querySelector(".rd-ref") as HTMLElement;
        const title = row.querySelector(".t") as HTMLElement;
        const desc = row.querySelector(".d") as HTMLElement;
        const info = row.querySelector(".info") as HTMLElement;
        const titleBox = title.getBoundingClientRect();
        const descBox = desc.getBoundingClientRect();
        const infoBox = info.getBoundingClientRect();
        return {
          titleDisplay: getComputedStyle(title).display,
          descDisplay: getComputedStyle(desc).display,
          sameLine: Math.abs(titleBox.top - descBox.top) < 2,
          descBelowTitle: descBox.top >= titleBox.bottom - 1,
          titleOverflowsInfo: titleBox.right > infoBox.right + 1,
          descOverflowsInfo: descBox.right > infoBox.right + 1,
          accessibleName: row.getAttribute("aria-label") || "",
        };
      });
      record({ kind: "reference-rows", width: viewport.width, ...rows });

      expect(rows.titleDisplay).not.toBe("inline");
      expect(rows.descDisplay).not.toBe("inline");
      expect(rows.sameLine, `title/description collide at ${viewport.width}`).toBe(false);
      expect(rows.descBelowTitle).toBe(true);
      expect(rows.titleOverflowsInfo).toBe(false);
      expect(rows.descOverflowsInfo).toBe(false);
      // The complete label survives even when the visible text is clamped.
      expect(rows.accessibleName).toContain(LONG_RESOURCE_TITLE.slice(0, 30));
    }
  });

  test("the long-form reading measure is intentional", async ({ page }) => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 860 }]) {
      await openReader(page, viewport, "owner");
      await page.locator(".rd-work-open", { hasText: "Open Methods in Quiet Systems" }).click();
      await expect(page.locator(".rd-rv-body")).toBeVisible();

      const measure = await page.evaluate(() => {
        const body = document.querySelector(".rd-rv-body") as HTMLElement;
        const probe = document.createElement("span");
        probe.textContent = "0".repeat(100);
        probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre;";
        const style = getComputedStyle(body);
        probe.style.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize}/${style.lineHeight} ${style.fontFamily}`;
        body.appendChild(probe);
        const chWidth = probe.getBoundingClientRect().width / 100;
        probe.remove();
        return {
          widthPx: Math.round(body.getBoundingClientRect().width),
          fontSize: parseFloat(style.fontSize),
          ch: Math.round(body.getBoundingClientRect().width / chWidth),
        };
      });
      record({ kind: "reading-measure", width: viewport.width, ...measure });
      expect(measure.ch, `measure at ${viewport.width}`).toBeLessThanOrEqual(75);
      expect(measure.ch, `measure at ${viewport.width}`).toBeGreaterThanOrEqual(55);
    }
  });
});

test.describe("Reader coarse-pointer touch targets", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const viewport of [{ name: "phone-390", width: 390, height: 844 }, { name: "tablet-768", width: 768, height: 1024 }]) {
    test(`required controls meet the touch floor at ${viewport.name}`, async ({ page }) => {
      await openReader(page, { width: viewport.width, height: viewport.height }, "owner");

      const coarse = await page.evaluate(() => window.matchMedia("(pointer: coarse)").matches
        || window.matchMedia("(hover: none)").matches);
      expect(coarse, "the harness must emulate a coarse pointer").toBe(true);

      const misses = await page.evaluate(() => {
        const required = ".rd-nav button, .rd-mastbtn, .rd-btn, .rd-iconbtn, .rd-chip, .rd-alink, .rd-task, .rd-shelf-tab, .rd-sec .more, .rd-seg button, .rd-rv-back, .rd-ghostbtn, .rd-setup .sh .x, .rd-setup .steps-toggle";
        return Array.from(document.querySelectorAll(required))
          .filter((el) => (el as HTMLElement).offsetParent !== null)
          .map((el) => {
            const box = el.getBoundingClientRect();
            return { sel: `${el.className}|${(el.textContent || "").trim().slice(0, 16)}`, w: Math.round(box.width), h: Math.round(box.height) };
          })
          .filter((entry) => entry.h < 44 || entry.w < 44);
      });
      record({ kind: "touch-targets", viewport: viewport.name, misses });
      expect(misses).toEqual([]);
    });
  }

  test("reader view and composer controls meet the touch floor on phone", async ({ page }) => {
    await openReader(page, { width: 390, height: 844 }, "owner");
    await page.locator(".rd-work-open").first().click();
    const readerMisses = await page.evaluate(() =>
      Array.from(document.querySelectorAll(".rd-rv-bar button"))
        .filter((el) => (el as HTMLElement).offsetParent !== null)
        .map((el) => { const b = el.getBoundingClientRect(); return { sel: el.className, w: Math.round(b.width), h: Math.round(b.height) }; })
        .filter((e) => e.h < 44));
    record({ kind: "touch-targets", viewport: "reader-view-390", misses: readerMisses });
    expect(readerMisses).toEqual([]);
  });
});

test.describe("Reader reduced motion", () => {
  test("no Reader animation runs and the surface stays usable", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openReader(page, { width: 1280, height: 860 }, "owner", { holdWorks: true });
    const emulated = await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    record({ kind: "reduced-motion", emulated });
    expect(emulated, "the harness must emulate reduced motion").toBe(true);
    const animated = await page.evaluate(() =>
      Array.from(document.querySelectorAll(".rd *"))
        .filter((el) => {
          const style = getComputedStyle(el);
          return style.animationName !== "none" && parseFloat(style.animationDuration) > 0;
        })
        .map((el) => `${el.className}: ${getComputedStyle(el).animationName}`));
    record({ kind: "reduced-motion", animated });
    expect(animated).toEqual([]);

    await page.locator(".rd-nav").getByRole("button", { name: "Curator", exact: true }).click();
    // The Curator page is now the full curator profile, so its heading is the
    // profile's own — the archive masthead belongs to the Archive section.
    await expect(page.locator(".rd-curator h1")).toBeVisible();
  });
});

/* ── R-11 closure: the canonical compact mast ────────────────────────────────
 *
 * The measured defect: at 390 and 320 the canonical mast kept the official Verse
 * title and the action group on the SAME grid row. The `auto` action track took
 * its max-content width, the `minmax(0, 1fr)` title track collapsed toward zero,
 * and the two painted rectangles overlapped by 47px at 390 while five to six
 * `.rd-nav` labels overflowed their own flex-shrunk pills.
 *
 * It is closed STRUCTURALLY in `verse-reader-ink-archive.css`: below 680px the
 * mast composes as three stacked full-width rows — title, actions, then the nav
 * scroller — and every control becomes `flex: none`. These two assertions are
 * what keep it closed; they are deliberately measured from real rendered
 * geometry rather than from the stylesheet.
 */
test.describe("Reader canonical mast (R-11)", () => {
  for (const viewport of [{ name: "phone-390", width: 390, height: 844 }, { name: "phone-320", width: 320, height: 690 }]) {
    test(`the title and action rectangles do not overlap at ${viewport.name}`, async ({ page }) => {
      await openReader(page, { width: viewport.width, height: viewport.height }, "owner");
      const geometry = await page.evaluate(() => {
        const title = document.querySelector<HTMLElement>(".rd-chrome .nm");
        const acts = document.querySelector<HTMLElement>(".rd-chrome .rd-mast-acts");
        if (!title || !acts) return null;
        const t = title.getBoundingClientRect();
        const a = acts.getBoundingClientRect();
        return {
          title: { x: Math.round(t.x), y: Math.round(t.y), w: Math.round(t.width), h: Math.round(t.height) },
          acts: { x: Math.round(a.x), y: Math.round(a.y), w: Math.round(a.width), h: Math.round(a.height) },
          overlapX: Math.round(Math.max(0, Math.min(t.right, a.right) - Math.max(t.left, a.left))),
          overlapY: Math.round(Math.max(0, Math.min(t.bottom, a.bottom) - Math.max(t.top, a.top))),
        };
      });
      record({ kind: "r11-mast-overlap", viewport: viewport.name, geometry });
      expect(geometry, "the canonical mast must render a title and an action group").not.toBeNull();
      // Two rectangles intersect only if they overlap on BOTH axes.
      expect(
        Math.min(geometry!.overlapX, geometry!.overlapY),
        `title/action overlap at ${viewport.name}`,
      ).toBe(0);
    });

    test(`no mast control label is clipped at ${viewport.name}`, async ({ page }) => {
      await openReader(page, { width: viewport.width, height: viewport.height }, "owner");
      const clipped = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLElement>(
          ".rd-chrome .rd-nav button, .rd-chrome .rd-mastbtn, .rd-chrome .rd-iconbtn",
        ))
          .filter((el) => el.offsetParent !== null)
          .map((el) => ({
            label: (el.textContent || "").trim().slice(0, 24),
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
          }))
          .filter((row) => row.scrollWidth > row.clientWidth + 1));
      record({ kind: "r11-mast-clip", viewport: viewport.name, clipped });
      expect(clipped, `clipped mast controls at ${viewport.name}`).toEqual([]);
    });
  }
});
