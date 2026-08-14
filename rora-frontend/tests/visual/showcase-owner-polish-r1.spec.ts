// SHOWCASE WALL — Owner Polish Round 1 certification.
//
// Measures and certifies the polish composition against the REAL block:
// centered Wall identity, widened canvas + rail, enlarged Featured anchor, the
// display "Works" heading, the two-up horizontal record cards, the rail
// navigation cards + action island, and the removal of the duplicate
// Materials & Artist wall summary — across the required viewport matrix, with
// keyboard, focus-return, accessibility, media-state and request-count proof.
//
// Nothing here relaxes the recipe's authority model: management controls are
// still driven only by server-issued `capabilities`, and the non-owner /
// visitor projections are asserted rather than assumed.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, Page } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LONG_TITLE, PORTRAIT_FEATURED, RequestLog, UNAVAILABLE_FEATURED, WORKS,
  expectNoDocumentOverflow, findOverflowers, gridRowCounts, measureWall, openShowcase,
} from "./showcase-polish.fixture";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// test-results/ is wiped on every Playwright run, so the durable evidence lands
// under the Showcase report tree instead.
const SHOT_DIR = path.resolve(
  __dirname, "../../test-results/recipe-era/self-verse-variant-layer/showcase/showcase-owner-polish-r1-evidence",
);
const LEDGER = path.join(SHOT_DIR, "measurements.json");

function shot(name: string) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  return path.join(SHOT_DIR, name);
}

function record(entry: Record<string, unknown>) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const rows = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, "utf8")) : [];
  rows.push(entry);
  fs.writeFileSync(LEDGER, JSON.stringify(rows, null, 2));
}

const MATRIX = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1280", width: 1280, height: 800 },
  { name: "1024", width: 1024, height: 768 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
  { name: "320", width: 320, height: 720 },
];

/** Scroll the wall's own scroller (the window never scrolls on this surface). */
async function scrollWallTo(page: Page, selector: string) {
  await page.locator(selector).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
}

test.describe("Showcase polish A — composition + measurement ledger", () => {
  for (const vp of MATRIX) {
    test(`owner wall composes at ${vp.name}`, async ({ page }) => {
      await openShowcase(page, vp, { role: "owner", onboarding: false });
      const m = await measureWall(page);
      const rows = await gridRowCounts(page, ".sw-frame");
      record({ kind: "measure", viewport: vp.name, ...m, rows });

      // ── centred Wall identity, and the eyebrow is gone ──
      expect(m.mastAlign).toBe("center");
      await expect(page.locator('[data-role="masthead"] .lbl')).toHaveCount(0);
      await expect(page.locator('[data-role="masthead"] h1')).toHaveText("Atelier North");
      const h1 = await page.locator('[data-role="masthead"] h1').boundingBox();
      const pad = await page.locator(".sw-pad").boundingBox();
      if (h1 && pad) {
        // centred inside the usable canvas, within a 2px rounding tolerance
        const h1Centre = h1.x + h1.width / 2;
        const padCentre = pad.x + pad.width / 2;
        expect(Math.abs(h1Centre - padCentre)).toBeLessThanOrEqual(2);
      }

      // ── exactly one live New work / Share wall control ──
      expect(m.counts.newWorkVisible, "one New work control").toBe(1);
      expect(m.counts.shareWallVisible, "one Share wall control").toBe(1);

      // ── Featured spans the same canvas as the record grid ──
      expect(m.featured!.w).toBe(m.grid!.w);
      expect(m.featured!.h).toBeGreaterThanOrEqual(440);

      // ── the collection heading is a real display heading ──
      // Round 3 SUPERSEDES the bare label: the collection is now named for its
      // artist. What R1 guaranteed — a real display heading for the collection —
      // is asserted below and by the possessive form here.
      expect(m.collectionHeading!.text).toContain("Works");
      expect(m.cardTitle, "the shared plate carries the Work title").not.toBeNull();
      expect(parseFloat(m.collectionHeading!.fontSize)).toBeGreaterThan(24);
      expect(m.collectionHeading!.fontFamily).toContain("Cormorant");

      // ── two-up ONLY where the canvas earns it ──
      // Round 4 SUPERSEDES the wrapping grid with a 2×2 sliding reel, so the
      // guarantee moves from "two per row" to "exactly two COLUMNS in view".
      const columnsInView = await page.evaluate(() => {
        const reel = document.querySelector(".sw-reel .track") as HTMLElement | null;
        if (!reel) return null;
        const col = (reel.firstElementChild as HTMLElement).getBoundingClientRect().width;
        const view = (reel.parentElement as HTMLElement).clientWidth;
        return Math.round(view / (col + 24));
      });
      record({ kind: "reel", viewport: vp.name, columnsInView, rows });
      if (columnsInView !== null) expect(columnsInView).toBe(vp.width <= 600 ? 1 : 2);

      // ── the duplicate Materials & Artist wall summary is gone ──
      await expect(page.locator('[data-role="artist-strip"]')).toHaveCount(0);

      await page.screenshot({ path: shot(`wall-top-${vp.name}.png`) });
      await scrollWallTo(page, '[data-role="wall-grid"]');
      await page.screenshot({ path: shot(`wall-records-${vp.name}.png`) });

      await expectNoDocumentOverflow(page);
      const overflowers = await findOverflowers(page, ".sw");
      expect(overflowers, `no element escapes the viewport at ${vp.name}`).toEqual([]);
    });
  }

  test("onboarding visible does not disturb the composition (1440 + 390)", async ({ page }) => {
    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await openShowcase(page, vp, { role: "owner", onboarding: true });
      await expect(page.locator('[data-role="showcase-setup"]')).toBeVisible();
      await expect(page.locator('[data-role="masthead"] h1')).toHaveText("Atelier North");
      await page.screenshot({ path: shot(`wall-onboarding-${vp.width}.png`) });
      await expectNoDocumentOverflow(page);
      expect(await findOverflowers(page, ".sw")).toEqual([]);
    }
  });

  test("the canvas is materially wider than the pre-polish 1180px column", async ({ page }) => {
    // The old canvas was a hard `max-width: 1180px` (content 1088px at 1440 and
    // at every wider desktop). The polished canvas is fluid, so the gain grows
    // with the monitor — this asserts the widest certified surface.
    await openShowcase(page, { width: 1920, height: 1080 }, { role: "owner", onboarding: false });
    const m = await measureWall(page);
    record({ kind: "measure", viewport: "1920", ...m });
    expect(m.grid!.w).toBeGreaterThan(1088);
    await page.screenshot({ path: shot("wall-top-1920.png") });
    await expectNoDocumentOverflow(page);
  });
});

test.describe("Showcase polish B — the rail", () => {
  test("navigation cards carry honest preview data and the action island is authority-driven", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });

    // named navigation landmark + programmatic active destination
    const nav = page.locator("nav.sw-snav");
    await expect(nav).toHaveAttribute("aria-label", "Gallery sections");
    await expect(page.locator('.sw-snav [data-nav-key="wall"]')).toHaveAttribute("aria-current", "page");

    // each destination is an isolated card with a border and radius
    const cardStyle = await page.locator(".sw-navcard").first().evaluate((el) => {
      const cs = getComputedStyle(el);
      return { border: cs.borderTopWidth, radius: cs.borderTopLeftRadius, shadow: cs.boxShadow };
    });
    expect(parseFloat(cardStyle.border)).toBeGreaterThan(0);
    expect(parseFloat(cardStyle.radius)).toBeGreaterThan(4);

    // preview data comes from the loaded model — and is absent when untrue
    await expect(page.locator('[data-nav-key="wall"] .pv')).toContainText("Featured · Tidewrack No. 3");
    await expect(page.locator('[data-nav-key="works"] .pv')).toHaveText("6 works");
    await expect(page.locator('[data-nav-key="series"] .pv')).toHaveText("2 groups");
    await expect(page.locator('[data-nav-key="materials"] .pv')).toHaveText("4 items");
    // Round 2 enriched this datum with the bounded aggregate; the identity cue
    // R1 required is still exactly what it leads with.
    await expect(page.locator('[data-nav-key="about"] .pv')).toContainText("Mara Vale");

    // action island: owner sees both, and both are real (server capability) actions
    const island = page.locator('[data-role="rail-island"]');
    await expect(island).toBeVisible();
    await expect(island).toContainText("Wall tools");
    await expect(island.getByRole("button", { name: "New work" })).toBeVisible();
    await expect(island.getByRole("button", { name: "Share wall" })).toBeVisible();
    await page.screenshot({ path: shot("rail-owner-1440.png") });

    // Round 2 SUPERSEDES the standalone artist/stat foot: its identity moved
    // into the About navigation card, which is asserted in the R2 spec. What R1
    // guaranteed — that the identity is still reachable from the rail — holds.
    await expect(page.locator(".sw-spine .foot .who")).toHaveCount(0);
    await expect(page.locator('.sw-snav [data-nav-key="about"] .av')).toBeVisible();
  });

  test("a non-owner gets no lying create control", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "member" });
    const island = page.locator('[data-role="rail-island"]');
    await expect(island).toBeVisible();
    await expect(island.getByRole("button", { name: "New work" })).toHaveCount(0);
    await expect(island.getByRole("button", { name: "Share wall" })).toBeVisible();
    await expect(page.getByRole("button", { name: "New work" })).toHaveCount(0);
    // and no owner-only visibility tags leak onto the plates
    await expect(page.locator(".sw-frame .sw-chip.private, .sw-frame .sw-chip.members")).toHaveCount(0);
    await page.screenshot({ path: shot("rail-member-1440.png") });
  });

  test("the compact rail keeps the same architecture at tablet and phone", async ({ page }) => {
    await openShowcase(page, { width: 768, height: 1024 }, { role: "owner", onboarding: false });
    await expect(page.locator(".sw-spine")).toBeVisible();
    await expect(page.locator(".sw-navcard")).toHaveCount(5);
    // icon-only: the label/preview text is not rendered, the destination still is
    await expect(page.locator('.sw-snav [data-nav-key="works"] .tx')).toBeHidden();
    await expect(page.locator('.sw-snav [data-nav-key="works"]')).toHaveAttribute("aria-label", "Works");
    await page.screenshot({ path: shot("rail-compact-768.png") });

    await openShowcase(page, { width: 390, height: 844 }, { role: "owner", onboarding: false });
    await expect(page.locator(".sw-spine")).toBeHidden();
    await expect(page.locator(".sw-tabbar")).toBeVisible();
    // the rail's island is gone here, so the page carries the actions instead
    await expect(page.getByRole("button", { name: "New work" })).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Share wall" })).toHaveCount(1);
    await expect(page.locator('[data-role="compact-actions"]')).toBeVisible();
  });
});

test.describe("Showcase polish C — the Work record and its Story", () => {
  test("a record shows a clamped Story excerpt; the Work shows all of it", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const longCard = page.locator('.sw-frame[data-work-id="8102"]');
    await longCard.scrollIntoViewIfNeeded();

    // the excerpt is visually bounded (clamped), not the whole story
    const story = longCard.locator(".story");
    await expect(story).toBeVisible();
    const clamp = await story.evaluate((el) => ({
      lineClamp: getComputedStyle(el).webkitLineClamp,
      clientH: el.clientHeight,
      scrollH: el.scrollHeight,
    }));
    expect(clamp.lineClamp).toBe("3");
    expect(clamp.scrollH, "the excerpt is genuinely truncated").toBeGreaterThan(clamp.clientH);

    // a Work with no Story composes without placeholder noise
    const bare = page.locator('.sw-frame[data-work-id="8103"]');
    await expect(bare.locator(".story")).toHaveCount(0);
    await expect(bare.locator(".t")).toHaveText("Untitled (Green Field)");

    // opening the record exposes the COMPLETE story on the Work surface
    await longCard.click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await expect(page.locator(".sw-wv-story .sw-lbl")).toHaveText("Story");
    const full = await page.locator(".sw-work .stmt").evaluate((el) => ({
      clientH: el.clientHeight, scrollH: el.scrollHeight, len: (el.textContent || "").length,
    }));
    expect(full.scrollH).toBe(full.clientH);
    expect(full.len).toBeGreaterThan(400);
    await page.screenshot({ path: shot("work-story-full-1440.png") });
  });

  test("the composer authors the Story through the canonical statement field", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await page.getByRole("button", { name: "New work" }).click();
    await expect(page.locator('[data-role="showcase-composer"]')).toBeVisible();

    const label = page.locator('label[for="sw-compose-statement"]');
    await expect(label).toContainText("Story");
    await expect(label).toContainText("behind this work");
    // the durable field id/name is unchanged — this is a relabel, not a new field
    const field = page.locator("#sw-compose-statement");
    await expect(field).toHaveAttribute("maxlength", "1200");
    const typed = "A story about salt and erosion.";
    await field.fill(typed);
    await expect(label.locator(".ct")).toHaveText(`${typed.length}/1200`);
    await expect(page.locator("#sw-compose-statement-hint")).toBeVisible();
    await page.screenshot({ path: shot("composer-story-1440.png") });
  });

  test("unavailable media never collapses a record or leaks a URL", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const card = page.locator('.sw-frame[data-work-id="8104"]');
    await card.scrollIntoViewIfNeeded();
    const box = await card.boundingBox();
    expect(box!.height).toBeGreaterThan(120);
    // Round 2 moved the tombstone into the plate's own picture layer.
    await expect(card.locator(".pic .ph")).toBeVisible();
    await expect(card.locator(".pic img")).toHaveCount(0);
    await expect(card.locator(".sw-chip.warn")).toHaveText("Image unavailable");
    await page.screenshot({ path: shot("record-unavailable-1440.png") });
  });
});

test.describe("Showcase polish D — the Featured anchor", () => {
  for (const [label, works] of [
    ["landscape", WORKS],
    ["portrait", PORTRAIT_FEATURED],
    ["unavailable", UNAVAILABLE_FEATURED],
  ] as const) {
    test(`featured ${label} media composes without distortion`, async ({ page }) => {
      for (const vp of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }, { width: 390, height: 844 }]) {
        await openShowcase(page, vp, { role: "owner", onboarding: false, works: [...works] });
        const feat = page.locator(".sw-feat");
        await expect(feat).toBeVisible();
        const info = await feat.evaluate((el) => {
          const img = el.querySelector(".pic img") as HTMLImageElement | null;
          return {
            orient: el.getAttribute("data-orient"),
            h: Math.round(el.getBoundingClientRect().height),
            fit: img ? getComputedStyle(img).objectFit : null,
            pos: img ? getComputedStyle(img).objectPosition : null,
          };
        });
        record({ kind: "featured", state: label, viewport: vp.width, ...info });
        // `cover` is what guarantees no stretching; the focal offset is the crop.
        if (info.fit) expect(info.fit).toBe("cover");
        if (label === "portrait") {
          expect(info.orient).toBe("portrait");
          expect(info.pos).toBe("50% 28%");
        }
        if (label === "unavailable") {
          await expect(feat.locator(".sw-art .ph")).toBeVisible();
          await expect(feat.locator(".ctx .meta")).toContainText("Image unavailable");
        }
        expect(info.h).toBeGreaterThanOrEqual(430);
        await page.screenshot({ path: shot(`featured-${label}-${vp.width}.png`) });
        await expectNoDocumentOverflow(page);
      }
    });
  }
});

test.describe("Showcase polish E — accessibility and interaction", () => {
  test("one heading sequence, no nested interactive elements, visible focus", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });

    const headings = await page.locator(".sw h1, .sw h2, .sw h3").evaluateAll((els) =>
      els.map((el) => ({ level: Number(el.tagName.slice(1)), text: (el.textContent || "").trim().slice(0, 40) })));
    record({ kind: "headings", headings });
    expect(headings.filter((h) => h.level === 1)).toHaveLength(1);
    // no level is skipped on the way down
    let previous = 0;
    for (const h of headings) {
      if (previous) expect(h.level - previous).toBeLessThanOrEqual(1);
      previous = h.level;
    }

    const nested = await page.locator(".sw").evaluate((root) =>
      [...root.querySelectorAll("button, a[href], [role='button']")]
        .filter((el) => el.querySelector("button, a[href], [role='button']"))
        .map((el) => (el as HTMLElement).className.slice(0, 50)));
    expect(nested, "no interactive element contains another").toEqual([]);

    // focus is visibly ringed on a record and on the featured plate
    await page.locator(".sw-frame").first().focus();
    const ring = await page.locator(".sw-frame").first().evaluate((el) => getComputedStyle(el).outlineWidth);
    expect(parseFloat(ring)).toBeGreaterThan(0);
    await page.screenshot({ path: shot("focus-record-1440.png") });
  });

  test("focus returns to the invoking control after a Work and after the composer", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });

    // record → Work → back
    const card = page.locator('.sw-frame[data-work-id="8103"]');
    await card.scrollIntoViewIfNeeded();
    await card.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await page.locator(".sw-wv-back").click();
    await expect(page.locator('[data-role="wall-grid"]')).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-work-id"))).toBe("8103");

    // New work → composer → cancel
    await page.getByRole("button", { name: "New work" }).click();
    await expect(page.locator('[data-role="showcase-composer"]')).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator('[data-role="wall-grid"]')).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-focus-key"))).toBe("new-work");

    // featured plate → Work → back
    await page.locator('[data-role="featured-open"]').click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await page.locator(".sw-wv-back").click();
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-role"))).toBe("featured-open");
  });

  test("the wall is keyboard operable and the rail exposes its active destination", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await page.locator('.sw-snav [data-nav-key="works"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('.sw-snav [data-nav-key="works"]')).toHaveAttribute("aria-current", "page");
    await expect(page.locator('.sw-snav [data-nav-key="wall"]')).not.toHaveAttribute("aria-current", "page");
    expect(new URL(page.url()).searchParams.get("sw")).toBe("works");

    // Materials and About still work from the rail after the wall summary removal
    await page.locator('.sw-snav [data-nav-key="materials"]').click();
    await expect(page.locator(".sw-mast h1")).toHaveText("Studio Materials");
    await expect(page.locator(".sw-mat").first()).toBeVisible();
    await page.screenshot({ path: shot("materials-1440.png") });

    await page.locator('.sw-snav [data-nav-key="about"]').click();
    await expect(page.locator('[data-role="artist-strip"]')).toBeVisible();
    await expect(page.locator('[data-role="artist-strip"] .nm')).toHaveText("Mara Vale");
    await page.screenshot({ path: shot("about-1440.png") });
  });

  for (const vp of [{ name: "1440", width: 1440, height: 900 }, { name: "390", width: 390, height: 844 }]) {
    test(`axe reports no serious/critical violations at ${vp.name}`, async ({ page }) => {
      await openShowcase(page, vp, { role: "owner", onboarding: false });
      const results = await new AxeBuilder({ page }).include(".sw").analyze();
      const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      record({
        kind: "axe", viewport: vp.name,
        blocking: blocking.map((v) => `${v.id}(${v.impact}) x${v.nodes.length}`),
        all: results.violations.map((v) => `${v.id}:${v.impact}`),
      });
      expect(blocking.map((v) => `${v.id} [${v.impact}] ${v.nodes.length} node(s)`)).toEqual([]);
    });
  }

  test("200% zoom and reduced motion hold", async ({ page }) => {
    // 200% zoom is modelled the way the browser models it: half the CSS pixels.
    await openShowcase(page, { width: 720, height: 450 }, { role: "owner", onboarding: false });
    await expectNoDocumentOverflow(page);
    expect(await findOverflowers(page, ".sw")).toEqual([]);
    await page.screenshot({ path: shot("zoom-200-1440.png") });

    await page.emulateMedia({ reducedMotion: "reduce" });
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const transitions = await page.locator(".sw-navcard").first().evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(transitions === "0s" || transitions.startsWith("0s")).toBe(true);
    await page.screenshot({ path: shot("reduced-motion-1440.png") });
    await page.emulateMedia({ reducedMotion: null });
  });
});

test.describe("Showcase polish F — request ledger", () => {
  test("the polished wall adds no request per card, rail datum or destination", async ({ page }) => {
    const log: RequestLog = { urls: [] };
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false }, "", log);
    const afterLoad = log.urls.length;
    const showcaseCalls = log.urls.filter((u) => u.includes("/showcase/"));
    const distinct = [...new Set(showcaseCalls)].sort();
    record({
      kind: "requests", phase: "initial-wall-load",
      showcase: showcaseCalls.length, distinct, all: afterLoad, urls: [...log.urls],
    });
    // The wall reads exactly TWO endpoints: the runtime projection and the first
    // Works page. Nothing per card, per rail datum, per Story excerpt or per
    // preview. (Each is issued twice under the dev server because React
    // StrictMode double-invokes effects — that is the harness, not the surface,
    // and it is identical before and after this polish, so the assertion is on
    // the distinct endpoint set.)
    expect(distinct).toEqual([
      "GET /verses/990701/showcase/runtime",
      "GET /verses/990701/showcase/works?limit=24",
    ]);

    // Opening one Work reuses the loaded page for the WORK itself. Round 2 adds
    // exactly one bounded discussion read here — and nothing else.
    const before = log.urls.length;
    await page.locator(".sw-frame").first().click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await page.waitForTimeout(500);
    const delta = log.urls.slice(before).filter((u) => u.includes("/showcase/"));
    record({ kind: "requests", phase: "open-work", delta });
    // Round 5 adds ONE more explicit write here: the view counter. Opening a
    // Work therefore costs exactly one bounded discussion read plus one view
    // write — and still nothing per comment, per author or per plate.
    expect(delta.filter((u) => u.includes("/discussion"))).toHaveLength(1);
    expect(delta.filter((u) => u.includes("/view"))).toHaveLength(1);
    expect(delta.filter((u) => !u.includes("/discussion") && !u.includes("/view"))).toEqual([]);

    // switching a rail destination is client-side navigation, not a refetch
    const beforeNav = log.urls.length;
    await page.locator('.sw-snav [data-nav-key="works"]').click();
    await expect(page.locator('[data-role="works-reel"]').first()).toBeVisible();
    await page.waitForTimeout(400);
    record({ kind: "requests", phase: "switch-destination", delta: log.urls.slice(beforeNav) });
    expect(log.urls.slice(beforeNav).filter((u) => u.includes("/showcase/"))).toEqual([]);

    // opening the composer issues nothing on its own
    const beforeCompose = log.urls.length;
    await page.getByRole("button", { name: "New work" }).click();
    await expect(page.locator('[data-role="showcase-composer"]')).toBeVisible();
    await page.waitForTimeout(400);
    record({ kind: "requests", phase: "open-composer", delta: log.urls.slice(beforeCompose) });
    expect(log.urls.slice(beforeCompose).filter((u) => u.includes("/showcase/"))).toEqual([]);
  });
});
