import { fileURLToPath } from "node:url";
// Showcase alternative layouts — real-host certification over the canonical
// mocked Showcase endpoints. The roots may rearrange presentation only.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import {
  openShowcase, RESOURCE_WORKS, UNFEATURED_WORKS, UNGROUPED_WORKS,
} from "./showcase-polish.fixture";

const EVIDENCE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../test-results/recipe-era/self-verse-variant-layer/layouts/showcase-alternative-layouts-implementation-evidence",
);
const MEASUREMENTS = path.join(EVIDENCE_DIR, "measurements.ndjson");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.writeFileSync(MEASUREMENTS, "");
const LAYOUT = {
  HOME: "showcase.layout.homeRail.v1",
  PROMENADE: "showcase.layout.promenade.v1",
  CABINET: "showcase.layout.cabinet.v1",
} as const;
const TARGETS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1280", width: 1280, height: 860 },
  { name: "1024", width: 1024, height: 820 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
  { name: "320", width: 320, height: 690 },
  { name: "zoom200-640", width: 640, height: 512 },
];

function record(row: Record<string, unknown>) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  fs.appendFileSync(MEASUREMENTS, `${JSON.stringify(row)}\n`);
}

async function openLayout(page: Page, layoutKey: string | undefined, viewport = TARGETS[0], query = "") {
  await openShowcase(page, viewport, { role: "owner", onboarding: false, ...(layoutKey === undefined ? {} : { layoutKey }) }, query);
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector<HTMLElement>(".sw")!;
    const unbounded = Array.from(root.querySelectorAll<HTMLElement>("*"))
      .filter((node) => node.scrollWidth > node.clientWidth + 2 && getComputedStyle(node).overflowX === "visible")
      .map((node) => `${node.tagName}.${node.className}`.slice(0, 100));

    // The axis the original geometry matrix never measured. `overflow: auto hidden`
    // is `overflow-x: auto; overflow-y: hidden` — it PASSES every horizontal probe
    // above while silently destroying everything below the fold. Decorative
    // clipping (line clamps, ellipsis, screen-reader text) is excluded by name.
    const decorative = (node: HTMLElement, style: CSSStyleDeclaration) =>
      style.webkitLineClamp !== "none"
      || style.textOverflow === "ellipsis"
      || node.classList.contains("sw-sr")
      || node.tagName === "LABEL";
    const clipped = Array.from(root.querySelectorAll<HTMLElement>("*"))
      .filter((node) => {
        const style = getComputedStyle(node);
        if (style.overflowY !== "hidden") return false;
        if (node.scrollHeight <= node.clientHeight + 4) return false;
        return !decorative(node, style);
      })
      .map((node) => ({
        el: `${node.tagName}.${String(node.className).slice(0, 60)}`,
        lost: node.scrollHeight - node.clientHeight,
      }));

    const owner = root.querySelector<HTMLElement>("[data-showcase-scroll-owner]");
    return {
      docClient: document.documentElement.clientWidth,
      docScroll: document.documentElement.scrollWidth,
      rootClient: root.clientWidth,
      rootScroll: root.scrollWidth,
      mains: root.querySelectorAll("main").length,
      scrollOwners: root.querySelectorAll("[data-showcase-scroll-owner]").length,
      roots: root.querySelectorAll("[data-showcase-layout-root]").length,
      ownerOverflowY: owner ? getComputedStyle(owner).overflowY : null,
      unbounded,
      clipped,
    };
  });
}

test.describe("Showcase closed layout registry", () => {
  test("an absent key preserves canonical Home Rail", async ({ page }) => {
    await openLayout(page, undefined);
    await expect(page.locator('[data-showcase-layout-root="home-rail"]')).toHaveCount(1);
    await expect(page.locator(".sw-spine")).toBeVisible();
  });

  for (const [name, id, root] of [
    ["Home Rail", LAYOUT.HOME, "home-rail"],
    ["Exhibition Promenade", LAYOUT.PROMENADE, "promenade"],
    ["Catalogue Cabinet", LAYOUT.CABINET, "cabinet"],
  ] as const) {
    test(`${name} mounts exactly one presentation root`, async ({ page }) => {
      await openLayout(page, id);
      await expect(page.locator(`[data-showcase-layout-root="${root}"]`)).toHaveCount(1);
      await expect(page.locator("[data-showcase-layout-root]")).toHaveCount(1);
      await expect(page.locator(".sw")).toHaveAttribute("data-showcase-layout", id);
    });
  }

  test("present unknown and path-shaped keys fail closed", async ({ page }) => {
    for (const value of ["showcase.layout.unknown.v1", "../roots/ShowcaseCabinetRoot.jsx"]) {
      await openLayout(page, value);
      await expect(page.locator('[data-showcase-layout-root="unavailable"]')).toBeVisible();
      await expect(page.locator('[data-showcase-layout-root="home-rail"], [data-showcase-layout-root="promenade"], [data-showcase-layout-root="cabinet"]')).toHaveCount(0);
    }
  });
});

test("all three layouts issue the same single-runtime request ledger", async ({ browser }) => {
  const ledgers: Record<string, string[]> = {};
  for (const id of Object.values(LAYOUT)) {
    const page = await browser.newPage();
    const log = { urls: [] as string[] };
    await openShowcase(page, TARGETS[0], { role: "owner", onboarding: false, layoutKey: id }, "", log);
    await page.waitForTimeout(400);
    ledgers[id] = log.urls.slice().sort();
    expect(log.urls.filter((call) => call.includes("/showcase/runtime"))).toHaveLength(1);
    await page.close();
  }
  expect(ledgers[LAYOUT.PROMENADE]).toEqual(ledgers[LAYOUT.HOME]);
  expect(ledgers[LAYOUT.CABINET]).toEqual(ledgers[LAYOUT.HOME]);
  record({ kind: "request-ledgers", ledgers });
});

// Every destination, not just the wall: the Series register's unavailable-media
// thumbnails clipped their placeholder while a wall-only matrix stayed green.
const DESTINATIONS = ["", "?sw=works", "?sw=series", "?sw=materials", "?sw=about"];

for (const [name, id, signature] of [
  ["promenade", LAYOUT.PROMENADE, ".sp-root"],
  ["cabinet", LAYOUT.CABINET, ".sc-root"],
] as const) {
  for (const query of DESTINATIONS) {
    test(`${name} clips no content on ${query || "the wall"}`, async ({ page }) => {
      for (const target of [TARGETS[0], TARGETS[3], TARGETS[4]]) {
        await openLayout(page, id, target, query);
        const measured = await geometry(page);
        record({ kind: "destination-clip", layout: id, target: target.name, query, clipped: measured.clipped });
        expect(measured.clipped, `${name} ${query || "wall"} @${target.name}`).toEqual([]);
        expect(measured.ownerOverflowY).toBe("auto");
      }
    });
  }

  test.describe(`${name} geometry`, () => {
    for (const target of TARGETS) {
      test(`${target.name}: one root, main, and scroll owner with no document overflow`, async ({ page }) => {
        await openLayout(page, id, target);
        const measured = await geometry(page);
        record({ kind: "geometry", layout: id, target: target.name, ...measured });
        expect(measured.docScroll).toBeLessThanOrEqual(measured.docClient + 1);
        expect(measured.rootScroll).toBeLessThanOrEqual(measured.rootClient + 1);
        expect(measured.mains).toBe(1);
        expect(measured.scrollOwners).toBe(1);
        expect(measured.roots).toBe(1);
        expect(measured.unbounded).toEqual([]);
        // SX-F0-01 regression floor: nothing below the layout root may hide an
        // axis that still carries content, and the designated scroll owner must
        // actually own the VERTICAL axis.
        expect(measured.clipped).toEqual([]);
        expect(measured.ownerOverflowY).toBe("auto");
        await expect(page.locator(signature)).toBeVisible();
        if (target.name === "1440" || target.name === "390") {
          fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
          await page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}-${target.name}.png`), fullPage: true });
        }
      });
    }
  });
}

test("Promenade is art-first with a summoned Rooms model and aspect-honest panels", async ({ page }) => {
  await openLayout(page, LAYOUT.PROMENADE);
  await expect(page.locator(".sp-lintel")).toBeVisible();
  // the bounded stage: bleeding art beside the wall text, promenade pinned below
  await expect(page.locator(".sp-stage")).toBeVisible();
  await expect(page.locator(".sp-artpane")).toBeVisible();
  await expect(page.locator(".sp-prom")).toBeVisible();
  await expect(page.locator(".sw-spine, .sw-tabbar")).toHaveCount(0);
  // the lintel carries the trail and the authorized tools, not a bare title
  await expect(page.locator(".sp-trail")).toContainText("The wall");
  await expect(page.locator(".sp-lintel").getByRole("button", { name: /New work/ })).toBeVisible();
  await expect(page.locator(".sp-lintel").getByRole("button", { name: /Share this wall/ })).toBeVisible();
  const widths = await page.locator(".sp-panel").evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().width)));
  expect(new Set(widths).size).toBeGreaterThan(2);
  // the featured art BLEEDS rather than being letterboxed on a card
  expect(await page.locator(".sp-artpane .sw-alt-art img").evaluate((node) => getComputedStyle(node).objectFit)).toBe("cover");
  const rooms = page.locator(".sp-lintel").getByRole("button", { name: /Rooms/ });
  await rooms.click();
  const dialog = page.getByRole("dialog", { name: "Rooms" });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  // initial focus lands on the first destination, not the header Close button
  expect(await dialog.evaluate((node) => document.activeElement?.getAttribute("data-nav-key"))).toBe("wall");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(rooms).toBeFocused();
  await rooms.click();
  await page.getByRole("dialog", { name: "Rooms" }).locator('[data-nav-key="works"]').click();
  await expect(page.locator("[data-showcase-destination-heading]")).toContainText("Works");
  await expect(page.locator("[data-showcase-destination-heading]")).toBeFocused();
  // the Works room is the large-track composition, with its facets and rail
  await expect(page.locator(".sp-bigtrack")).toBeVisible();
  await expect(page.locator(".sp-chiprow")).toBeVisible();
  await expect(page.locator(".sp-position")).toBeVisible();
});

test("Promenade Series rooms are arched portals carrying the lead work", async ({ page }) => {
  await openLayout(page, LAYOUT.PROMENADE, TARGETS[0], "?sw=series");
  const door = page.locator(".sp-door").first();
  await expect(door).toBeVisible();
  await expect(door.locator(".portal img")).toBeVisible();
  await expect(door.locator(".portal .cnt")).toBeVisible();
  expect(await door.locator(".portal").evaluate((node) => getComputedStyle(node).borderTopLeftRadius)).not.toBe("0px");
});

test("Cabinet is index-first with provenance and aspect-honest records", async ({ page }) => {
  await openLayout(page, LAYOUT.CABINET);
  await expect(page.locator(".sc-mast")).toBeVisible();
  await expect(page.locator(".sc-index")).toBeVisible();
  await expect(page.locator(".sc-lead")).toHaveCount(1);
  await expect(page.locator(".sc-featuring-title")).toHaveText("Featuring");
  await expect(page.locator(".sc-sortline")).toBeVisible();
  await expect(page.locator(".sc-rec .meta").first()).toBeVisible();
  await expect(page.locator(".sw-spine, .sw-tabbar")).toHaveCount(0);
  // one semantic h1 — the masthead identity — above the catalogue h2 and record h3s
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toHaveText("Atelier North");
  // the provenance line carries the REAL statement, a linked artist and counts
  await expect(page.locator(".sc-prov .stmt")).toHaveText("Paintings and works on paper from a coastal studio.");
  await expect(page.locator(".sc-prov-artist").first()).toHaveText("Mara Vale");
  // the index carries the artist provenance card and the materials index
  await expect(page.locator(".sc-idxcard .nm")).toHaveText("Mara Vale");
  await expect(page.locator(".sc-idxmat").first()).toBeVisible();
  // plates are aspect-honest: a landscape record is wider than a portrait one
  const plates = await page.locator(".sc-rec .plate").evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().width)));
  expect(new Set(plates).size).toBeGreaterThan(1);
});

test("Cabinet keeps the active Series filter visible and clearable at every band", async ({ page }) => {
  for (const target of [TARGETS[0], TARGETS[3], TARGETS[4]]) {
    await openLayout(page, LAYOUT.CABINET, target, "?sw=works&series=tidewrack");
    // the facet itself is named somewhere outside the (possibly closed) sheet…
    await expect(page.locator('.sc-filterbar[data-role="active-facet"], .sc-sortline .active').first()).toBeVisible();
    // …and a one-tap clear is reachable at the same band
    await expect(page.locator(".sc-filterbar .sw-set, .sc-sortline .sw-alink").first()).toBeVisible();
  }
});

test("Cabinet work detail is an inspection desk while the index stays put", async ({ page }) => {
  await openLayout(page, LAYOUT.CABINET, TARGETS[0], "?work=8101");
  await expect(page.locator(".sc-deskbar")).toBeVisible();
  expect(await page.locator(".sc-deskbar").evaluate((node) => getComputedStyle(node).position)).toBe("sticky");
  await expect(page.locator(".sc-index")).toBeVisible();
});

for (const [name, id] of [["promenade", LAYOUT.PROMENADE], ["cabinet", LAYOUT.CABINET]] as const) {
  test(`${name} Work detail and browser Back restore deliberate focus`, async ({ page }) => {
    await openLayout(page, id);
    const trigger = page.locator('[data-work-id="8102"]').first();
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await expect(page.locator("[data-showcase-work-heading]")).toBeFocused();
    await page.goBack();
    await expect(page.locator('[data-role="showcase-workview"]')).toHaveCount(0);
    await expect(page.locator('[data-work-id="8102"]').first()).toBeFocused();
  });
}

test("compact Cabinet index sheet traps, escapes, and returns focus", async ({ page }) => {
  await openLayout(page, LAYOUT.CABINET, { name: "390", width: 390, height: 844 });
  const trigger = page.getByRole("button", { name: /Index & filters/ });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: /Index & filters/ });
  await expect(dialog).toBeVisible();
  // the approved compact surface is a bottom SHEET, not a centred note modal
  await expect(dialog).toHaveAttribute("data-sheet", "true");
  const box = await dialog.boundingBox();
  expect(Math.round((box?.y || 0) + (box?.height || 0))).toBeGreaterThanOrEqual(840);
  expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

// The onboarding surface: never rendered in the original layout matrix, which is
// exactly why its collision with the layout identity was never observed.
for (const [name, id, identity] of [
  ["promenade", LAYOUT.PROMENADE, ".sp-trail"],
  ["cabinet", LAYOUT.CABINET, ".sc-title"],
] as const) {
  test(`${name} places setup itself and never covers its identity`, async ({ page }) => {
    for (const target of TARGETS) {
      await openShowcase(page, target, { role: "owner", onboarding: true, layoutKey: id });
      await expect(page.locator('[data-role="showcase-setup"]')).toBeVisible();
      await expect(page.locator(".sw-hang")).toHaveCount(0);
      const overlap = await page.evaluate((selector) => {
        const setup = document.querySelector<HTMLElement>('[data-role="showcase-setup"]');
        const mark = document.querySelector<HTMLElement>(selector);
        if (!setup || !mark) return 0;
        const a = setup.getBoundingClientRect();
        const b = mark.getBoundingClientRect();
        const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        return Math.round(w * h);
      }, identity);
      record({ kind: "setup-collision", layout: id, target: target.name, overlap });
      expect(overlap, `${name} setup overlaps its identity at ${target.name}`).toBe(0);
    }
  });

  test(`${name} keeps identity and one h1 on an empty owner wall`, async ({ page }) => {
    for (const target of TARGETS) {
      await openShowcase(page, target, { role: "owner", onboarding: true, works: [], layoutKey: id });
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toHaveText("Atelier North");
      await expect(page.locator("[data-showcase-destination-heading]")).toHaveCount(1);
      await expect(page.locator('[data-role="collection-empty"]')).toBeVisible();
    }
  });
}

// ── EMPTY-STATE SYSTEM ──────────────────────────────────────────────────────
// The absence postures are part of the feature, so they carry the same floors as
// the populated ones: layout identity survives, the five conditions never share
// a message, an unauthorized viewer is offered nothing, and the one authorized
// action stays reachable.

const EMPTY_ARCHITECTURE = {
  [LAYOUT.PROMENADE]: '[data-role="prepared-hall"], [data-role="promenade-vacant"]',
  [LAYOUT.CABINET]: '[data-role="empty-sheet"]',
} as const;

for (const [name, id] of [["promenade", LAYOUT.PROMENADE], ["cabinet", LAYOUT.CABINET]] as const) {
  test(`${name} composes its own architecture on an empty wall at every target`, async ({ page }) => {
    for (const target of TARGETS) {
      await openShowcase(page, target, { role: "owner", onboarding: false, works: [], resources: [], layoutKey: id });
      // the layout's OWN empty architecture, not a shared panel
      await expect(page.locator(EMPTY_ARCHITECTURE[id]).first()).toBeVisible();
      // the canonical dashed board is superseded inside these roots
      const dashed = await page.locator(".sw-eb, .sw-empty").evaluateAll((nodes) =>
        nodes.filter((node) => getComputedStyle(node).borderTopStyle === "dashed").length);
      expect(dashed, `${name} @${target.name} still renders a dashed empty panel`).toBe(0);
      // identity, geometry and scroll ownership are unchanged by absence
      const measured = await geometry(page);
      record({ kind: "empty-geometry", layout: id, target: target.name, ...measured });
      expect(measured.docScroll).toBeLessThanOrEqual(measured.docClient + 1);
      expect(measured.scrollOwners).toBe(1);
      expect(measured.mains).toBe(1);
      expect(measured.unbounded).toEqual([]);
      expect(measured.clipped).toEqual([]);
      expect(measured.ownerOverflowY).toBe("auto");
      // the one authorized action, above the fold, exactly once in the board
      const primary = page.locator('[data-role="collection-empty"] .sw-btn.primary');
      await expect(primary).toHaveCount(1);
      const box = await primary.boundingBox();
      expect(box, `${name} @${target.name} has no primary action box`).not.toBeNull();
      expect(Math.round((box?.y || 0) + (box?.height || 0)),
        `${name} primary action below the fold @${target.name}`).toBeLessThanOrEqual(target.height);
      expect(Math.round(box?.height || 0)).toBeGreaterThanOrEqual(40);
    }
  });

  test(`${name} gives a member no owner action on an empty wall`, async ({ page }) => {
    for (const target of [TARGETS[0], TARGETS[3], TARGETS[4]]) {
      await openShowcase(page, target, { role: "member", works: [], resources: [], layoutKey: id });
      await expect(page.locator(EMPTY_ARCHITECTURE[id]).first()).toBeVisible();
      await expect(page.locator('[data-role="collection-empty"]')).toBeVisible();
      // no create path, no setup surface, and nothing disabled sitting in the way
      await expect(page.locator('[data-role="collection-empty"] .sw-btn.primary')).toHaveCount(0);
      await expect(page.locator('[data-role="showcase-setup"]')).toHaveCount(0);
      await expect(page.getByRole("button", { name: /New work|Hang the first work|Add the first record/ })).toHaveCount(0);
      const disabled = await page.locator(".sw button[disabled]").count();
      expect(disabled, `${name} shows a disabled ghost control to a member @${target.name}`).toBe(0);
    }
  });

  // The filtered posture is reached the way a viewer reaches it: through the
  // layout's own facet control. Entering `?series=` in the URL does NOT filter —
  // the initial collection load sends no series param — so a URL-only setup would
  // silently exercise the populated path instead.
  const selectSeriesFacet = async (page: Page) => {
    const control = id === LAYOUT.PROMENADE
      ? page.locator(".sp-chiprow .sw-set").filter({ hasText: "Tidewrack" })
      : page.locator(".sc-index .sc-facet, .sc-index-sheet .sc-facet").filter({ hasText: "Tidewrack" });
    await control.first().click();
  };

  test(`${name} distinguishes empty, filtered and withheld`, async ({ page }) => {
    const said: Record<string, string> = {};
    for (const [state, opts, query] of [
      ["empty", { role: "owner", onboarding: false, works: [], resources: [] }, ""],
      ["filtered", { role: "owner", onboarding: false, emptyFilter: true }, "?sw=works"],
      ["withheld", { role: "member", works: [], resources: [], summaryWorkCount: 6 }, ""],
    ] as const) {
      await openShowcase(page, TARGETS[0], { ...opts, layoutKey: id }, query);
      if (state === "filtered") await selectSeriesFacet(page);
      const board = page.locator('[data-role="collection-empty"]').first();
      await expect(board).toHaveAttribute("data-empty-state", state);
      said[state] = ((await board.locator("h2, h3").first().textContent()) || "").trim();
    }
    record({ kind: "empty-copy", layout: id, said });
    expect(new Set(Object.values(said)).size, `${name} reuses one message across states`).toBe(3);
  });

  test(`${name} clears a filtered-empty facet and restores focus`, async ({ page }) => {
    await openShowcase(page, TARGETS[0], { role: "owner", onboarding: false, emptyFilter: true, layoutKey: id }, "?sw=works");
    await selectSeriesFacet(page);
    // the active facet stays named outside any sheet, and the clear is one tap
    await expect(page.locator('[data-role="active-facet"], .sc-sortline .active').first()).toBeVisible();
    const clear = page.locator('[data-focus-key="empty-clear"]');
    await expect(clear).toHaveCount(1);
    await clear.click();
    // the collection comes back over the network, so focus is restored on the
    // frame after that commit — check it once the branch has actually flipped
    await expect(page.locator("[data-work-id]").first()).toBeVisible();
    await expect(page.locator('[data-role="collection-empty"]')).toHaveCount(0);
    const focused = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return "";
      return `${el.className}|${el.hasAttribute("data-showcase-destination-heading") ? "heading" : ""}`;
    });
    expect(focused).toMatch(/sw-set|sc-facet|heading/);
  });

  test(`${name} keeps a lead-less wall composed without an empty hero`, async ({ page }) => {
    await openShowcase(page, TARGETS[0], { role: "owner", onboarding: false, works: UNFEATURED_WORKS, layoutKey: id });
    // works exist, so this is NOT an empty collection
    await expect(page.locator('[data-role="collection-empty"]')).toHaveCount(0);
    await expect(page.locator("[data-work-id]").first()).toBeVisible();
    const measured = await geometry(page);
    expect(measured.clipped).toEqual([]);
    expect(measured.scrollOwners).toBe(1);
  });

  test(`${name} composes a zero-Series register`, async ({ page }) => {
    await openShowcase(page, TARGETS[0], { role: "owner", onboarding: false, works: UNGROUPED_WORKS, layoutKey: id }, "?sw=series");
    await expect(page.locator('[data-role="collection-empty"]')).toBeVisible();
    await expect(page.locator(EMPTY_ARCHITECTURE[id]).first()).toBeVisible();
    const measured = await geometry(page);
    expect(measured.clipped).toEqual([]);
    expect(measured.docScroll).toBeLessThanOrEqual(measured.docClient + 1);
  });

  test(`${name} hides its empty architecture from assistive technology`, async ({ page }) => {
    await openShowcase(page, TARGETS[0], { role: "owner", onboarding: false, works: [], resources: [], layoutKey: id });
    const exposed = await page.locator(EMPTY_ARCHITECTURE[id]).evaluateAll((nodes) =>
      nodes.filter((node) => node.getAttribute("aria-hidden") !== "true"
        && !node.classList.contains("sp-vacant")).length);
    expect(exposed, "decorative empty architecture must be aria-hidden").toBe(0);
    const results = await new AxeBuilder({ page }).include(".sw").analyze();
    const serious = results.violations.filter((violation) => ["serious", "critical"].includes(violation.impact || ""));
    record({ kind: "axe-empty", layout: id, violations: serious.map((v) => ({ rule: v.id, count: v.nodes.length })) });
    expect(serious).toEqual([]);
  });
}

// The 44px floor lives behind `@media (pointer: coarse)`, which a default desktop
// context never matches — so it has to be proven in a touch context or it is not
// proven at all.
test.describe("empty states on a coarse pointer", () => {
  test.use({ hasTouch: true, isMobile: true });

  for (const [name, id] of [["promenade", LAYOUT.PROMENADE], ["cabinet", LAYOUT.CABINET]] as const) {
    test(`${name} keeps every empty-state control at the 44px floor`, async ({ page }) => {
      expect(await page.evaluate(() => window.matchMedia("(pointer: coarse)").matches),
        "the touch context must actually match `pointer: coarse`").toBe(true);
      for (const target of [TARGETS[4], TARGETS[5]]) {
        for (const query of ["", "?sw=works", "?sw=series"]) {
          await openShowcase(page, target, { role: "owner", onboarding: true, works: [], resources: [], layoutKey: id }, query);
          const small = await page.locator(".sw button, .sw a[href]").evaluateAll((nodes) => nodes
            .filter((node) => {
              const r = node.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && r.height < 43.5;
            })
            .map((node) => `${node.tagName}.${String(node.className).slice(0, 44)}=${Math.round(node.getBoundingClientRect().height)}`));
          record({ kind: "coarse-floor", layout: id, target: target.name, query, small });
          expect(small, `${name} @${target.name}${query} has sub-44px controls`).toEqual([]);
        }
      }
    });
  }
});

// The canonical root now owns its own prepared rail. Alternative architecture
// must still remain isolated from it.
test("canonical Home Rail keeps its own prepared rail and none of the alternative structure", async ({ page }) => {
  for (const target of [TARGETS[0], TARGETS[4]]) {
    await openShowcase(page, target, { role: "owner", onboarding: false, works: [], resources: [], layoutKey: LAYOUT.HOME });
    await expect(page.locator('[data-showcase-layout-root="home-rail"]')).toHaveCount(1);
    await expect(page.locator(".sw-home-first")).toBeVisible();
    await expect(page.locator(".sw-home-first-rail .stop")).toHaveCount(3);
    await expect(page.locator('[data-role="showcase-setup"]')).toHaveCount(0);
    // none of the alternative-layout empty structure exists here
    for (const selector of [
      ".sp-hall", ".sp-vacant", ".sp-slot", ".sp-eb", ".sp-nofeat",
      ".sc-sheet", ".sc-empty", ".sc-eb", ".sc-emptyreg",
    ]) {
      await expect(page.locator(selector), `${selector} leaked into the canonical root`).toHaveCount(0);
    }
    await expect(page.locator(".sw-home-first .sw-btn.primary")).toHaveCount(1);
  }
});

// The production media descriptor. Every fixture above serves `legacy_public`,
// which is resolved against the API base; `resource` carries a RELATIVE gate path
// that must be resolved the same way or the picture never loads off the dev proxy.
for (const [name, id] of [
  ["home rail", LAYOUT.HOME], ["promenade", LAYOUT.PROMENADE], ["cabinet", LAYOUT.CABINET],
] as const) {
  test(`${name} renders Resource-owned work media`, async ({ page }) => {
    await openShowcase(page, TARGETS[0], { role: "owner", onboarding: false, works: RESOURCE_WORKS, layoutKey: id });
    const images = page.locator(".sw img");
    await expect(images.first()).toBeVisible();
    const broken = await images.evaluateAll((nodes) => nodes
      .filter((node) => {
        const img = node as HTMLImageElement;
        return Boolean(img.getAttribute("src")) && img.complete && img.naturalWidth === 0;
      })
      .map((node) => (node as HTMLImageElement).getAttribute("src")));
    record({ kind: "resource-media", layout: id, images: await images.count(), broken });
    expect(broken, `${name} left a Resource-owned image unresolved`).toEqual([]);
    // and the src actually points at the API origin, not the app's own
    const srcs = await images.evaluateAll((nodes) => nodes
      .map((node) => (node as HTMLImageElement).getAttribute("src") || "")
      .filter((src) => src.includes("/showcase/works/")));
    expect(srcs.length).toBeGreaterThan(0);
    for (const src of srcs) expect(src).toMatch(/^https?:\/\//);
  });
}

for (const [name, id] of [["promenade", LAYOUT.PROMENADE], ["cabinet", LAYOUT.CABINET]] as const) {
  test(`${name} representative frames have no serious automatic accessibility violations`, async ({ page }) => {
    await openLayout(page, id);
    const results = await new AxeBuilder({ page }).include(".sw").analyze();
    const serious = results.violations.filter((violation) => ["serious", "critical"].includes(violation.impact || ""));
    record({
      kind: "axe",
      layout: id,
      violations: serious.map(({ id: rule, impact, nodes }) => ({
        rule, impact, count: nodes.length,
        targets: nodes.map((node) => String(node.target?.[0] ?? "")).slice(0, 12),
      })),
    });
    expect(serious).toEqual([]);
  });
}
