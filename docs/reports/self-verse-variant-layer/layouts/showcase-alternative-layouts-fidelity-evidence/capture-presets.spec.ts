/* Showcase alternative layouts — fidelity audit, DESIGN STUDIO PRESET probe.
 *
 * Applies each frozen preset's real projected `--swz-*` token set to the `.sw`
 * root exactly as `showcasePresentationStyle` does in production, then measures
 * the computed paint of the chrome each blueprint role names. Read-only.
 */
import { test, Page } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openShowcase } from "../../../../../rora-frontend/tests/visual/showcase-polish.fixture";
import { SHOWCASE_PRESETS, SHOWCASE_CANONICAL_BASE } from "../../../../../rora-frontend/src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs";
import { projectShowcaseTokens } from "../../../../../rora-frontend/src/designStudio/core/recipes/showcase/showcaseTokenProjection.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "production-after");
const LEDGER = path.join(HERE, "ledger", "preset-polarity-after.ndjson");
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(LEDGER), { recursive: true });

const LAYOUTS = [
  { key: "promenade", id: "showcase.layout.promenade.v1", chrome: [".sp-lintel", ".sp-trail b", ".sp-rooms-button", ".sp-verse-title", ".sp-feat-title", ".sp-stage"] },
  { key: "cabinet", id: "showcase.layout.cabinet.v1", chrome: [".sc-mast", "h1.sc-title", ".sc-strip", '.sc-tab[aria-current="page"]', ".sc-index", ".sc-facet", ".sc-featuring-title", ".sc-works-title"] },
  { key: "home-rail", id: "showcase.layout.homeRail.v1", chrome: [".sw-spine", ".sw-spine .rail-h", ".sw-navcard", ".sw-navcard .lab", ".sw-mast.wall h1"] },
];

function tokensFor(presetKey: string) {
  const preset = SHOWCASE_PRESETS.find((p: { presetKey: string }) => p.presetKey === presetKey)!;
  const presentation: Record<string, Record<string, string>> = {};
  for (const e of preset.entries) (presentation[e.surfaceKey] ||= {})[e.propertyKey] = e.value;
  return projectShowcaseTokens(presentation, SHOWCASE_CANONICAL_BASE) as Record<string, string>;
}

const PRESETS = ["showcase.preset.whiteCube.v1", "showcase.preset.paperArchive.v1", "showcase.preset.nocturneGallery.v1"];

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

async function measure(page: Page, selectors: string[]) {
  return page.evaluate((selectors) => {
    // paint the first opaque background walking up from the element
    const bgOf = (el: Element | null): string => {
      let node: Element | null = el;
      while (node) {
        const bg = getComputedStyle(node).backgroundColor;
        if (bg && bg !== "rgba(0, 0, 0, 0)" && !/rgba\(.*,\s*0\)$/.test(bg)) return bg;
        node = node.parentElement;
      }
      return "rgb(0, 0, 0)";
    };
    const out: Record<string, { bg: string; color: string; font: string } | null> = {};
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      out[sel] = el ? { bg: bgOf(el), color: getComputedStyle(el).color, font: getComputedStyle(el).fontFamily.split(",")[0].replace(/["']/g, "") } : null;
    }
    out["__wall"] = { bg: bgOf(document.querySelector(".sw")), color: getComputedStyle(document.querySelector(".sw")!).color, font: "" };
    return out;
  }, selectors);
}

for (const layout of LAYOUTS) {
  for (const presetKey of PRESETS) {
    test(`${layout.key} · ${presetKey.split(".")[2]}`, async ({ page }) => {
      await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", layoutKey: layout.id, onboarding: false });
      const tokens = tokensFor(presetKey);
      await page.evaluate((tokens) => {
        const sw = document.querySelector<HTMLElement>(".sw")!;
        for (const [name, value] of Object.entries(tokens)) sw.style.setProperty(name, value);
        sw.setAttribute("data-design-bound", "true");
      }, tokens);
      await page.waitForTimeout(350);
      const measured = await measure(page, layout.chrome);
      const short = presetKey.split(".")[2];
      await page.screenshot({ path: path.join(OUT, `preset-${layout.key}-${short}.png`) });
      const rows = Object.entries(measured).map(([sel, m]) => ({
        selector: sel, ...m,
        contrastWithOwnBg: m ? ratio(m.color, m.bg) : null,
      }));
      fs.appendFileSync(LEDGER, JSON.stringify({
        layout: layout.key, preset: short,
        railBg: tokens["--swz-rail-bg"], wallBg: tokens["--swz-wall-bg"], wallInk: tokens["--swz-wall-ink"],
        verseTitleFont: tokens["--swz-verse-title-font"]?.split(",")[0].replace(/"/g, ""),
        railTitleFont: tokens["--swz-rail-title-font"]?.split(",")[0].replace(/"/g, ""),
        measured: rows,
      }) + "\n");
    });
  }
}
