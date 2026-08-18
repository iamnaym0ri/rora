/* Showcase alternative layouts — EMPTY-STATE Design Studio polarity proof.
 *
 * The empty system introduces new painted structure (the prepared hall, the
 * unfilled catalogue sheet). This applies each frozen preset's REAL projected
 * `--swz-*` token set to the `.sw` root exactly as `showcasePresentationStyle`
 * does in production, on an EMPTY wall, and then proves two things:
 *
 *   1. the honest copy clears its contrast floor against the surface it sits on,
 *      in every preset and both polarities;
 *   2. every decorative rule and wash actually RESOLVED from a role token — a
 *      literal light-ink film would compute to the same colour under a white
 *      preset as under a dark one, so the check is that the paint MOVED.
 */
import { expect, test, Page } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openShowcase } from "../../../../../rora-frontend/tests/visual/showcase-polish.fixture";
import {
  SHOWCASE_PRESETS, SHOWCASE_CANONICAL_BASE,
} from "../../../../../rora-frontend/src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs";
import { projectShowcaseTokens } from "../../../../../rora-frontend/src/designStudio/core/recipes/showcase/showcaseTokenProjection.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "frames", "presets");
const LEDGER = path.join(HERE, "ledger", "preset-polarity.ndjson");
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(LEDGER), { recursive: true });

const LAYOUTS = [
  {
    key: "promenade", id: "showcase.layout.promenade.v1",
    ink: [".sp-eb .h", ".sp-eb .p", ".sp-eb .lbl", ".sp-eb .note", ".sp-eb .acts .sw-btn.primary", ".sp-vacant .sp-promhd span"],
    paint: [".sp-hall .matte", ".sp-hall .floor", ".sp-slot .box"],
  },
  {
    key: "cabinet", id: "showcase.layout.cabinet.v1",
    ink: [".sc-eb .h", ".sc-eb .p", ".sc-eb .lbl", ".sc-eb .acts .sw-btn.primary", ".sc-sortline span", ".sc-emptyreg"],
    paint: [".sc-sheet-rule .plate", ".sc-sheet-hd", ".sc-sheet-rule"],
  },
];

function srgb(c: number) { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }
function lum(rgb: string) {
  const m = rgb.match(/\d+(\.\d+)?/g);
  if (!m) return 0;
  const [r, g, b] = m.map(Number);
  return 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
}
function ratio(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
}

function tokensFor(presetKey: string) {
  const preset = SHOWCASE_PRESETS.find((p: { presetKey: string }) => p.presetKey === presetKey)!;
  const presentation: Record<string, Record<string, string>> = {};
  for (const entry of preset.entries) (presentation[entry.surfaceKey] ||= {})[entry.propertyKey] = entry.value;
  return projectShowcaseTokens(presentation, SHOWCASE_CANONICAL_BASE) as Record<string, string>;
}

async function probe(page: Page, ink: string[], paint: string[]) {
  return page.evaluate(({ ink, paint }) => {
    const bgOf = (el: Element | null): string => {
      let node: Element | null = el;
      while (node) {
        const bg = getComputedStyle(node).backgroundColor;
        if (bg && bg !== "rgba(0, 0, 0, 0)" && !/,\s*0\)$/.test(bg)) return bg;
        node = node.parentElement;
      }
      return "rgb(0, 0, 0)";
    };
    const inkRows = ink.map((selector) => {
      const el = document.querySelector(selector);
      if (!el) return { selector, present: false as const };
      const style = getComputedStyle(el);
      return {
        selector, present: true as const,
        color: style.color, bg: bgOf(el),
        size: parseFloat(style.fontSize), weight: style.fontWeight,
      };
    });
    const paintRows = paint.map((selector) => {
      const el = document.querySelector(selector);
      if (!el) return { selector, present: false as const };
      const style = getComputedStyle(el);
      return {
        selector, present: true as const,
        bg: style.backgroundColor, image: style.backgroundImage.slice(0, 160),
        border: style.borderTopColor, shadow: style.boxShadow.slice(0, 200),
      };
    });
    return { ink: inkRows, paint: paintRows };
  }, { ink, paint });
}

const PRESET_KEYS = SHOWCASE_PRESETS.map((p: { presetKey: string }) => p.presetKey);

for (const layout of LAYOUTS) {
  for (const presetKey of PRESET_KEYS) {
    test(`${layout.key} empty wall · ${presetKey}`, async ({ page }) => {
      await openShowcase(page, { width: 1440, height: 900 },
        { role: "owner", onboarding: false, works: [], resources: [], layoutKey: layout.id });
      const tokens = tokensFor(presetKey);
      await page.evaluate((tokens) => {
        const sw = document.querySelector<HTMLElement>(".sw")!;
        for (const [name, value] of Object.entries(tokens)) sw.style.setProperty(name, value);
        sw.setAttribute("data-design-bound", "true");
      }, tokens);
      await page.waitForTimeout(350);

      const measured = await probe(page, layout.ink, layout.paint);
      const short = presetKey.split(".").slice(2, 3).join("");
      await page.screenshot({ path: path.join(OUT, `${layout.key}-${short}.png`) });

      const inkRows = measured.ink.map((row) => row.present
        ? { ...row, contrast: ratio(row.color, row.bg), floor: (row.size >= 24 || (row.size >= 18.66 && Number(row.weight) >= 700)) ? 3 : 4.5 }
        : row);
      fs.appendFileSync(LEDGER, `${JSON.stringify({
        layout: layout.key, preset: short,
        wallBg: tokens["--swz-wall-bg"], wallInk: tokens["--swz-wall-ink"],
        ink: inkRows, paint: measured.paint,
      })}\n`);

      for (const row of inkRows) {
        if (!row.present) continue;
        expect(row.contrast, `${layout.key} ${short} ${row.selector} @${row.size}px`).toBeGreaterThanOrEqual(row.floor);
      }
      for (const row of measured.paint) {
        expect(row.present, `${layout.key} ${short} is missing ${row.selector}`).toBe(true);
      }
    });
  }
}

// Read back from the ledger rather than from a module-scope accumulator: a
// worker restart after any failure above would silently empty an accumulator and
// turn this proof into a no-op.
test("every decorative empty-state mark moves with the preset", () => {
  const rows = fs.readFileSync(LEDGER, "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const seen: Record<string, Set<string>> = {};
  for (const row of rows) {
    for (const paint of row.paint) {
      if (!paint.present) continue;
      const key = `${row.layout} ${paint.selector}`;
      (seen[key] ||= new Set()).add(`${paint.bg}|${paint.border}|${paint.image}|${paint.shadow}`);
    }
  }
  expect(Object.keys(seen).length, "no paint was recorded").toBeGreaterThan(0);
  for (const [key, values] of Object.entries(seen)) {
    // A hardcoded film computes to the same colour under a white preset as under
    // a dark one. Role-derived paint cannot.
    expect(values.size, `${key} paints identically under all ${rows.length / 2} presets`).toBeGreaterThan(1);
  }
});
