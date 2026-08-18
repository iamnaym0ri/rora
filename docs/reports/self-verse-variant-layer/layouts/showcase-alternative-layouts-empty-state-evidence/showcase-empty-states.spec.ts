/* Showcase alternative layouts — EMPTY-STATE capture and measurement.
 *
 * Read-only recon/evidence. Mounts the REAL ShowcaseHost and the registry's
 * production roots over the existing mocked-network fixture, walks every absence
 * posture the empty-state brief names, and records one frame plus one geometry
 * row per (layout, state, target).
 *
 * It asserts nothing — the verdict comes from the recorded ledger and the frames.
 * Set `EMPTY_PHASE=before|after` to choose the output set.
 */
import { test, Page } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  openShowcase, MockOpts, WORKS, UNFEATURED_WORKS, UNGROUPED_WORKS, RESOURCE_WORKS,
} from "../../../../../rora-frontend/tests/visual/showcase-polish.fixture";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PHASE = process.env.EMPTY_PHASE === "after" ? "after" : "before";
const OUT = path.join(HERE, "frames", PHASE);
const LEDGER = path.join(HERE, "ledger", `geometry-${PHASE}.ndjson`);
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
// The ledger is APPEND-ONLY and is cleared by the runner, never here: Playwright
// restarts its worker after a failure, which re-imports this module, so a
// module-scope truncate silently discards every row recorded before the restart.

const LAYOUTS = [
  { key: "promenade", id: "showcase.layout.promenade.v1", root: ".sp-root" },
  { key: "cabinet", id: "showcase.layout.cabinet.v1", root: ".sc-root" },
];

// The seven certified targets. 720x450 is the established 200%-zoom equivalent.
const TARGETS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1280", width: 1280, height: 800 },
  { name: "1024", width: 1024, height: 768 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
  { name: "320", width: 320, height: 720 },
  { name: "zoom200", width: 720, height: 450 },
];

interface StateSpec {
  key: string;
  opts: Omit<MockOpts, "layoutKey">;
  query?: string;
  /** Targets to frame. Defaults to all seven. */
  targets?: string[];
  /**
   * Reach the state through the layout's own control rather than the URL. The
   * filtered posture needs this: the initial collection load sends no series
   * parameter, so `?series=` alone leaves the whole collection on screen.
   */
  select?: "series-facet";
}

const STATES: StateSpec[] = [
  { key: "owner-zero-setup-open", opts: { role: "owner", onboarding: true, works: [], resources: [] } },
  { key: "owner-zero-setup-done", opts: { role: "owner", onboarding: false, works: [], resources: [] } },
  { key: "member-zero", opts: { role: "member", works: [], resources: [] } },
  { key: "public-zero", opts: { role: "visitor", anonymous: true, works: [] } },
  {
    key: "owner-zero-no-statement",
    opts: { role: "owner", onboarding: true, works: [], resources: [], statement: "", artistBio: null },
    targets: ["1440", "390"],
  },
  { key: "withheld", opts: { role: "member", works: [], resources: [], summaryWorkCount: 6 }, targets: ["1440", "768", "390"] },
  { key: "no-featured", opts: { role: "owner", onboarding: false, works: UNFEATURED_WORKS }, targets: ["1440", "768", "390"] },
  { key: "zero-series", opts: { role: "owner", onboarding: false, works: UNGROUPED_WORKS }, query: "?sw=series", targets: ["1440", "768", "390"] },
  { key: "zero-materials", opts: { role: "owner", onboarding: false, resources: [] }, query: "?sw=materials", targets: ["1440", "390"] },
  { key: "materials-error", opts: { role: "owner", onboarding: false, resourcesFail: true }, query: "?sw=materials", targets: ["1440"] },
  { key: "works-zero", opts: { role: "owner", onboarding: false, works: [], resources: [] }, query: "?sw=works", targets: ["1440", "768", "390"] },
  { key: "filtered-empty", opts: { role: "owner", onboarding: false, emptyFilter: true }, query: "?sw=works", select: "series-facet", targets: ["1440", "768", "390"] },
  { key: "loading", opts: { role: "owner", hangLoad: true }, targets: ["1440", "390"] },
  { key: "error", opts: { role: "owner", loadFails: { status: 500, error: "Could not load this wall." } }, targets: ["1440", "390"] },
  { key: "denied", opts: { role: "member", loadFails: { status: 403, error: "You do not have access to this wall.", code: "SHOWCASE_FORBIDDEN" } }, targets: ["1440", "390"] },
  { key: "populated-control", opts: { role: "owner", onboarding: false }, targets: ["1440", "768", "390"] },
  { key: "populated-resource-media", opts: { role: "owner", onboarding: false, works: RESOURCE_WORKS }, targets: ["1440", "390"] },
];

function record(row: Record<string, unknown>) {
  fs.appendFileSync(LEDGER, `${JSON.stringify(row)}\n`);
}

/**
 * What the brief asks to be MEASURED, not eyeballed: blank-space distribution,
 * where the first action sits relative to the fold, the heading ladder, and
 * whether any picture that claims a source actually decoded.
 */
async function measure(page: Page, root: string) {
  return page.evaluate((rootSel) => {
    const sw = document.querySelector<HTMLElement>(".sw");
    const rootEl = document.querySelector<HTMLElement>(rootSel);
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const box = (el: Element | null) => {
      if (!el) return null;
      const r = (el as HTMLElement).getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    // The single largest run of vertical space inside the layout root that no
    // painted element occupies — the "giant blank panel" the brief targets.
    const painted: Array<[number, number]> = [];
    rootEl?.querySelectorAll<HTMLElement>("*").forEach((node) => {
      const r = node.getBoundingClientRect();
      if (r.width < 8 || r.height < 4) return;
      if (r.bottom < 0 || r.top > vh) return;
      const style = getComputedStyle(node);
      if (style.visibility === "hidden" || style.opacity === "0") return;
      const hasInk = (node.textContent || "").trim().length > 0
        || node.tagName === "IMG" || node.tagName === "SVG"
        || style.borderTopWidth !== "0px" || style.borderBottomWidth !== "0px"
        || (style.backgroundImage !== "none");
      if (!hasInk) return;
      painted.push([Math.max(0, r.top), Math.min(vh, r.bottom)]);
    });
    painted.sort((a, b) => a[0] - b[0]);
    let cursor = 0;
    let biggestGap = 0;
    let gapAt = 0;
    for (const [top, bottom] of painted) {
      if (top - cursor > biggestGap) { biggestGap = Math.round(top - cursor); gapAt = Math.round(cursor); }
      cursor = Math.max(cursor, bottom);
    }
    if (vh - cursor > biggestGap) { biggestGap = Math.round(vh - cursor); gapAt = Math.round(cursor); }

    const visible = (el: Element) => (el as HTMLElement).getBoundingClientRect().width > 0;
    const buttons = Array.from(rootEl?.querySelectorAll<HTMLElement>("button, a[href]") || []).filter(visible);
    const primary = buttons.find((b) => /^(New work|Hang|Add|Publish|Show every|Clear|Browse)/i.test((b.textContent || "").trim()));
    const smallTargets = buttons
      .filter((b) => {
        const r = b.getBoundingClientRect();
        return r.height > 0 && r.height < 43.5;
      })
      .map((b) => `${String(b.className).slice(0, 40)}|${Math.round(b.getBoundingClientRect().height)}`);

    const images = Array.from(rootEl?.querySelectorAll<HTMLImageElement>("img") || []);
    return {
      viewport: { w: vw, h: vh },
      docScroll: document.documentElement.scrollWidth,
      docClient: document.documentElement.clientWidth,
      rootScroll: rootEl?.scrollWidth ?? null,
      rootClient: rootEl?.clientWidth ?? null,
      scrollOwners: sw?.querySelectorAll("[data-showcase-scroll-owner]").length ?? 0,
      mains: sw?.querySelectorAll("main").length ?? 0,
      h1s: Array.from(sw?.querySelectorAll("h1") || []).map((n) => (n.textContent || "").trim().slice(0, 40)),
      headingOrder: Array.from(sw?.querySelectorAll("h1,h2,h3,h4") || [])
        .filter(visible)
        .map((n) => `${n.tagName}:${(n.textContent || "").trim().slice(0, 34)}`),
      destinationHeadings: sw?.querySelectorAll("[data-showcase-destination-heading]").length ?? 0,
      emptyRegions: sw?.querySelectorAll('[data-role="collection-empty"]').length ?? 0,
      dashedPanels: Array.from(rootEl?.querySelectorAll<HTMLElement>("*") || [])
        .filter((n) => getComputedStyle(n).borderTopStyle === "dashed" && n.getBoundingClientRect().height > 120).length,
      biggestBlankRun: biggestGap,
      biggestBlankAt: gapAt,
      firstActionLabel: primary ? (primary.textContent || "").trim().slice(0, 34) : null,
      firstActionBox: box(primary || null),
      firstActionAboveFold: primary ? primary.getBoundingClientRect().bottom <= vh + 1 : null,
      ownerControlsVisible: buttons
        .map((b) => (b.textContent || "").trim())
        .filter((t) => /New work|Add material|Edit|Set up your wall|Dismiss/i.test(t)).length,
      disabledControls: buttons.filter((b) => (b as HTMLButtonElement).disabled).length,
      images: images.length,
      brokenImages: images.filter((img) => img.currentSrc && img.naturalWidth === 0).map((img) => img.getAttribute("src")?.slice(0, 90)),
      setupRegions: sw?.querySelectorAll('[data-role="showcase-setup"]').length ?? 0,
      smallTargets,
    };
  }, root);
}

for (const layout of LAYOUTS) {
  for (const state of STATES) {
    const wanted = state.targets ?? TARGETS.map((t) => t.name);
    for (const target of TARGETS.filter((t) => wanted.includes(t.name))) {
      test(`${PHASE} ${layout.key} ${state.key} @${target.name}`, async ({ page }) => {
        await openShowcase(page, target, { ...state.opts, layoutKey: layout.id }, state.query || "");
        if (state.select === "series-facet") {
          const facet = layout.key === "promenade"
            ? page.locator(".sp-chiprow .sw-set").filter({ hasText: "Tidewrack" })
            : page.locator(".sc-index .sc-facet, .sc-indexbtn").first();
          if (layout.key === "cabinet" && await page.locator(".sc-indexbtn").isVisible().catch(() => false)) {
            await page.locator(".sc-indexbtn").click();
            await page.locator(".sc-index-sheet .sc-facet").filter({ hasText: "Tidewrack" }).first().click();
          } else {
            await (layout.key === "promenade" ? facet.first() : page.locator(".sc-index .sc-facet").filter({ hasText: "Tidewrack" }).first()).click();
          }
        }
        // The held-load posture never settles; everything else gets one frame to
        // finish arriving so a measurement is never taken mid-transition.
        await page.waitForTimeout(state.opts.hangLoad ? 400 : 700);
        const measured = await measure(page, layout.root);
        record({ phase: PHASE, layout: layout.key, state: state.key, target: target.name, ...measured });
        await page.screenshot({ path: path.join(OUT, `${layout.key}-${state.key}-${target.name}.png`) });
      });
    }
  }
}
