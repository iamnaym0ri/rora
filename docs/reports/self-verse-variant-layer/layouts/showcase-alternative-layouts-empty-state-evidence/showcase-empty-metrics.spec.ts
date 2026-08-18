/* Showcase alternative layouts — EMPTY-STATE composition METRICS.
 *
 * The brief asks for blank-space distribution, first-action position and heading
 * hierarchy to be MEASURED rather than eyeballed. Screenshots live in the sister
 * capture spec; this one records only numbers, so a before/after pass is cheap
 * enough to run on both revisions.
 *
 * `EMPTY_PHASE=before|after` selects the output ledger.
 */
import { test, Page } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  openShowcase, MockOpts, UNFEATURED_WORKS, UNGROUPED_WORKS,
} from "../../../../../rora-frontend/tests/visual/showcase-polish.fixture";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PHASE = process.env.EMPTY_PHASE === "after" ? "after" : "before";
const LEDGER = path.join(HERE, "ledger", `metrics-${PHASE}.ndjson`);
fs.mkdirSync(path.dirname(LEDGER), { recursive: true });

const LAYOUTS = [
  { key: "promenade", id: "showcase.layout.promenade.v1", root: ".sp-root" },
  { key: "cabinet", id: "showcase.layout.cabinet.v1", root: ".sc-root" },
];
const TARGETS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
  { name: "320", width: 320, height: 720 },
  { name: "zoom200", width: 720, height: 450 },
];

const STATES: Array<{ key: string; opts: Omit<MockOpts, "layoutKey">; query?: string }> = [
  { key: "owner-zero", opts: { role: "owner", onboarding: false, works: [], resources: [] } },
  { key: "member-zero", opts: { role: "member", works: [], resources: [] } },
  { key: "works-zero", opts: { role: "owner", onboarding: false, works: [], resources: [] }, query: "?sw=works" },
  { key: "zero-series", opts: { role: "owner", onboarding: false, works: UNGROUPED_WORKS }, query: "?sw=series" },
  { key: "no-featured", opts: { role: "owner", onboarding: false, works: UNFEATURED_WORKS } },
  { key: "populated-control", opts: { role: "owner", onboarding: false } },
];

/**
 * Trailing dead space: how much of the first viewport, below the last thing that
 * actually carries ink, is nothing at all.
 *
 * A naive "unpainted run" measure reports zero on every page, because the root
 * itself has a background and therefore spans the whole frame. What the brief is
 * actually complaining about is a screen whose CONTENT stops early — so only
 * text-bearing leaves, real graphics, and the layouts' own declared empty
 * architecture count as ink.
 */
async function measure(page: Page, rootSel: string) {
  return page.evaluate((rootSel) => {
    const root = document.querySelector<HTMLElement>(rootSel);
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    if (!root) return null;
    const architecture = '[data-role="prepared-hall"] *, [data-role="empty-sheet"] *, [data-role="promenade-vacant"] *';
    let inkBottom = 0;
    let inkArea = 0;
    root.querySelectorAll<HTMLElement>("*").forEach((node) => {
      const r = node.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.top > vh || r.bottom < 0) return;
      const style = getComputedStyle(node);
      if (style.visibility === "hidden" || style.display === "none" || style.opacity === "0") return;
      const isLeafText = node.children.length === 0 && (node.textContent || "").trim().length > 0;
      const isGraphic = node.tagName === "IMG" || node.tagName === "svg";
      const isArchitecture = node.matches(architecture);
      if (!isLeafText && !isGraphic && !isArchitecture) return;
      inkBottom = Math.max(inkBottom, Math.min(vh, r.bottom));
      inkArea += Math.max(0, Math.min(vh, r.bottom) - Math.max(0, r.top)) * Math.min(vw, r.width);
    });

    const visible = (el: Element) => (el as HTMLElement).getBoundingClientRect().width > 0;
    const buttons = Array.from(root.querySelectorAll<HTMLElement>("button, a[href]")).filter(visible);
    const board = root.querySelector('[data-role="collection-empty"]');
    const primary = (board?.querySelector(".sw-btn.primary") as HTMLElement | null)
      || buttons.find((b) => /^(New work|Hang|Add the first|Publish|Show every|Walk every)/i.test((b.textContent || "").trim()))
      || null;
    const primaryBox = primary?.getBoundingClientRect() ?? null;

    return {
      viewportH: vh,
      trailingDeadSpace: Math.round(vh - inkBottom),
      inkCoverage: Math.round((inkArea / (vw * vh)) * 1000) / 10,
      dashedPanels: Array.from(root.querySelectorAll<HTMLElement>("*"))
        .filter((n) => getComputedStyle(n).borderTopStyle === "dashed" && n.getBoundingClientRect().height > 120).length,
      emptyBoards: root.querySelectorAll('[data-role="collection-empty"]').length,
      emptyState: board?.getAttribute("data-empty-state") ?? null,
      architectureNodes: root.querySelectorAll('[data-role="prepared-hall"], [data-role="empty-sheet"], [data-role="promenade-vacant"]').length,
      headings: Array.from(root.querySelectorAll("h1,h2,h3")).filter(visible).map((n) => n.tagName),
      h1s: root.querySelectorAll("h1").length,
      primaryLabel: primary ? (primary.textContent || "").trim().slice(0, 32) : null,
      primaryBottom: primaryBox ? Math.round(primaryBox.bottom) : null,
      primaryAboveFold: primaryBox ? primaryBox.bottom <= vh + 1 : null,
      primaryCount: board ? board.querySelectorAll(".sw-btn.primary").length : 0,
      ownerControls: buttons.filter((b) => /New work|Add the first|Hang the first|Add material|Set up your wall/i.test(b.textContent || "")).length,
      disabled: buttons.filter((b) => (b as HTMLButtonElement).disabled).length,
      smallTargets: buttons.filter((b) => {
        const r = b.getBoundingClientRect();
        return r.height > 0 && r.height < 43.5;
      }).length,
    };
  }, rootSel);
}

for (const layout of LAYOUTS) {
  for (const state of STATES) {
    test(`${PHASE} metrics ${layout.key} ${state.key}`, async ({ page }) => {
      for (const target of TARGETS) {
        await openShowcase(page, target, { ...state.opts, layoutKey: layout.id }, state.query || "");
        await page.waitForTimeout(450);
        const measured = await measure(page, layout.root);
        fs.appendFileSync(LEDGER, `${JSON.stringify({
          phase: PHASE, layout: layout.key, state: state.key, target: target.name, ...measured,
        })}\n`);
      }
    });
  }
}
