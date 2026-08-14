// SHOWCASE WALL — Owner Polish Round 4 certification.
//
// Certifies the owner's fourth pass: an even Work-detail frame surround, a
// Featuring empty state, the removed top divider and its metadata, a larger
// Verse title, the 2×2 sliding Works and Series reels with their empty states,
// the renamed onboarding task list with its circular close, and the SHARED
// task-completion celebration that every Verse checklist now drives.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, Page } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  WORKS, expectNoDocumentOverflow, findOverflowers, openShowcase,
} from "./showcase-polish.fixture";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOT_DIR = path.resolve(
  __dirname, "../../test-results/recipe-era/self-verse-variant-layer/showcase/showcase-owner-polish-r4-evidence",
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

/** The wall's own scroller, not the window. */
async function scrollTo(page: Page, selector: string) {
  await page.locator(selector).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
}

test.describe("R4 A — the wall mast", () => {
  test("the top divider and its metadata are gone, and Featuring leads", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });

    // the picture rail, its ticks and its works count are all removed
    await expect(page.locator(".sw-picrail")).toHaveCount(0);
    // Featuring, with no metadata beside it
    const featured = page.locator('[data-role="featured"]');
    await expect(featured.locator("h2")).toHaveText("Featuring");
    await expect(featured.locator(".sw-sec .ct")).toHaveCount(0);

    // the Verse title grew again
    const title = await page.locator(".sw-mast.wall h1").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    record({ kind: "wall-title", size: title });
    // Round 3 rendered clamp(46,6.4vw,92) → 92px at 1440
    expect(title).toBeGreaterThan(92);

    // …and it is no longer marooned in empty space: a display serif's line box
    // is much taller than its letters, so the leading is what was isolating it.
    const spacing = await page.locator(".sw-mast.wall").evaluate((el) => {
      const h1 = el.querySelector("h1")!;
      const cs = getComputedStyle(h1);
      const mast = getComputedStyle(el);
      return {
        lineHeight: parseFloat(cs.lineHeight) / parseFloat(cs.fontSize),
        marginBottom: parseFloat(cs.marginBottom),
        padTop: parseFloat(mast.paddingTop),
        padBottom: parseFloat(mast.paddingBottom),
      };
    });
    record({ kind: "wall-title-spacing", ...spacing });
    expect(spacing.lineHeight, "the line box hugs the letters").toBeLessThan(1);
    expect(spacing.padTop).toBeLessThanOrEqual(2);
    expect(spacing.padBottom).toBeLessThanOrEqual(14);
    expect(spacing.marginBottom).toBeLessThanOrEqual(8);
    await page.screenshot({ path: shot("mast-1440.png") });
  });

  test("a wall with no featured work says so", async ({ page }) => {
    const noLead = WORKS.map((w) => ({ ...w, showcase: { ...w.showcase, featured: false } }));
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, works: noLead });
    const empty = page.locator('[data-role="featured-empty"]');
    await expect(empty).toBeVisible();
    await expect(empty.locator("h3")).toHaveText("Nothing is featured yet");
    // the heading still leads the section, so the wall is not simply missing one
    await expect(page.locator('[data-role="featured"] h2')).toHaveText("Featuring");
    // and the route out is a real destination, not a lying control
    await empty.getByRole("button", { name: "Choose a work" }).click();
    expect(new URL(page.url()).searchParams.get("sw")).toBe("works");
    await page.screenshot({ path: shot("featured-empty-1440.png") });
  });

  test("a non-owner sees the absence stated without owner copy", async ({ page }) => {
    const noLead = WORKS.map((w) => ({ ...w, showcase: { ...w.showcase, featured: false } }));
    await openShowcase(page, { width: 1440, height: 900 }, { role: "member", works: noLead });
    await expect(page.locator('[data-role="featured-empty"] h3')).toHaveText("No featured work");
    await expect(page.locator('[data-role="featured-empty"] button')).toHaveCount(0);
  });
});

test.describe("R4 A2 — the Artist profile", () => {
  test("the aggregates are one horizontal island with its label on the edge", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await page.locator('.sw-snav [data-nav-key="about"]').click();

    // Round 5 gave the biography and the wall statement islands of their own, so
    // this must name the aggregates island rather than "the island".
    const island = page.locator('.sw-about-island[aria-labelledby="sw-about-facts-h"]');
    await expect(island).toBeVisible();

    const shape = await island.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const facts = [...el.querySelectorAll(".sw-facts > div")] as HTMLElement[];
      const label = el.querySelector(".sw-lbl") as HTMLElement;
      const lb = label.getBoundingClientRect();
      const body = el.closest(".sw-about")!.querySelector(".sw-about-body")!.getBoundingClientRect();
      return {
        border: parseFloat(cs.borderTopWidth),
        radius: parseFloat(cs.borderTopLeftRadius),
        // horizontal: every fact shares a row
        sameRow: new Set(facts.map((f) => Math.round(f.getBoundingClientRect().top))).size === 1,
        factCount: facts.length,
        // at the BOTTOM: below the biography body
        belowBody: box.top >= body.bottom,
        // the label rides the island's own top edge
        labelOnEdge: Math.abs((lb.top + lb.height / 2) - box.top) <= 2,
        labelInside: lb.left > box.left && lb.right < box.right,
      };
    });
    record({ kind: "about-island", ...shape });
    expect(shape.border).toBeGreaterThan(0);
    expect(shape.radius).toBeGreaterThan(8);
    expect(shape.sameRow, "the metadata reads horizontally").toBe(true);
    expect(shape.factCount).toBe(3);
    expect(shape.belowBody, "it sits at the foot of the profile").toBe(true);
    expect(shape.labelOnEdge, "the label rides the island's top edge").toBe(true);
    expect(shape.labelInside).toBe(true);

    // the biography is isolated in its own island too
    const bio = page.locator('.sw-about-body .sw-about-island').first();
    await expect(bio).toBeVisible();
    await expect(bio.locator(".sw-lbl")).toHaveText("Biography");
    const bioBorder = await bio.evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth));
    expect(bioBorder).toBeGreaterThan(0);

    // the old vertical side column is gone, and so is the wall-identity warning
    await expect(page.locator(".sw-about-body .col.side .sw-facts")).toHaveCount(0);
    await expect(page.locator(".sw-about .sw-warn, [data-role=\"artist-strip\"] ~ .sw-warn")).toHaveCount(0);
    await expect(page.locator(".sw-pad .sw-warn")).toHaveCount(0);
    await page.screenshot({ path: shot("about-island-1440.png") });
  });
});

test.describe("R4 A3 — per-Work discussion and view count", () => {
  test("every Work carries its own discussion board, exactly like Reader", async ({ page }) => {
    const thread = [{
      id: "501", parentId: null, text: "The salt line is extraordinary.",
      createdAt: "2026-08-09T10:00:00.000Z",
      author: { subaccountId: "9602", displayName: "Ada Member", avatar: null, isOwner: false },
    }];
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussion: thread });

    // Two DIFFERENT works each open their own board, addressed by their own id.
    for (const workId of ["8101", "8103"]) {
      await page.locator(`.sw-frame[data-work-id="${workId}"]`).scrollIntoViewIfNeeded();
      await page.locator(`.sw-frame[data-work-id="${workId}"]`).click();
      await expect(page.locator('[data-role="showcase-discussion"]')).toBeVisible();
      await expect(page.locator("#sw-disc-text")).toBeVisible();
      expect(new URL(page.url()).searchParams.get("work")).toBe(workId);
      await page.locator(".sw-wv-back").click();
      await expect(page.locator('[data-role="wall-grid"]')).toBeVisible();
    }
    await page.screenshot({ path: shot("per-work-discussion-1440.png") });
  });

  test("opening a Work records a view; listing works never does", async ({ page }) => {
    const log = { urls: [] as string[] };
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false }, "", log);

    // the collection is listed — and not one view has been recorded
    expect(log.urls.filter((u) => u.includes("/view"))).toEqual([]);

    await page.locator('.sw-frame[data-work-id="8101"]').click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await page.waitForTimeout(600);
    const views = log.urls.filter((u) => u.includes("/view"));
    record({ kind: "view-writes", calls: views });
    expect(views).toHaveLength(1);
    expect(views[0]).toContain("POST");
    expect(views[0]).toContain("/works/8101/view");

    // the count the SERVER returned is what the plaque shows
    await expect(page.locator(".sw-wv-line .views")).toContainText("42");

    // re-opening the same Work in this session does not fire a second write
    await page.locator(".sw-wv-back").click();
    await page.locator('.sw-frame[data-work-id="8101"]').click();
    await page.waitForTimeout(500);
    expect(log.urls.filter((u) => u.includes("/view"))).toHaveLength(1);
    await page.screenshot({ path: shot("work-viewcount-1440.png") });
  });
});

test.describe("R4 B — the 2×2 reels", () => {
  test("works fill two rows, two columns, in the owner's order", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await scrollTo(page, '[data-role="works-reel"]');

    const reel = page.locator('[data-role="works-reel"]');
    await expect(reel).toHaveAttribute("data-rows", "2");

    // Read the rendered grid back: which work sits in which row/column.
    const placement = await reel.evaluate((el) => {
      const track = el.querySelector(".track") as HTMLElement;
      const items = [...track.children] as HTMLElement[];
      const tops = [...new Set(items.map((i) => Math.round(i.getBoundingClientRect().top)))].sort((a, b) => a - b);
      const lefts = [...new Set(items.map((i) => Math.round(i.getBoundingClientRect().left)))].sort((a, b) => a - b);
      return items.map((i) => {
        const r = i.getBoundingClientRect();
        return {
          id: i.getAttribute("data-work-id"),
          row: tops.indexOf(Math.round(r.top)),
          col: lefts.indexOf(Math.round(r.left)),
        };
      });
    });
    record({ kind: "reel-placement", placement });

    const at = (row: number, col: number) => placement.find((p) => p.row === row && p.col === col)?.id;
    // The fixture's six works in canonical order: 8101, 8102, 8103, 8104, 8105, 8106.
    // First two across the top, next two beneath, then alternating.
    expect(at(0, 0)).toBe("8101");
    expect(at(0, 1)).toBe("8102");
    expect(at(1, 0)).toBe("8103");
    expect(at(1, 1)).toBe("8104");
    expect(at(0, 2)).toBe("8105");   // 5th → top row
    expect(at(1, 2)).toBe("8106");   // 6th → bottom row

    // exactly two rows and exactly two columns in view
    expect(new Set(placement.map((p) => p.row)).size).toBe(2);
    const view = await reel.evaluate((el) => {
      const track = el.querySelector(".track") as HTMLElement;
      // `grid-auto-columns: calc(...)` is returned unresolved, so measure the
      // rendered column instead of the declaration.
      const first = track.firstElementChild as HTMLElement;
      const col = first.getBoundingClientRect().width;
      const gap = parseFloat(getComputedStyle(track).columnGap);
      return Math.round(el.clientWidth / (col + gap));
    });
    expect(view, "two columns in view").toBe(2);
    await page.screenshot({ path: shot("works-reel-1440.png") });
  });

  test("the reel slides one column — two works — at a time", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await scrollTo(page, '[data-role="works-reel"]');
    const reel = page.locator('[data-role="works-reel"]');

    const snap = await reel.evaluate((el) => ({
      type: getComputedStyle(el).scrollSnapType,
      align: getComputedStyle(el.querySelector(".track")!.firstElementChild as Element).scrollSnapAlign,
      scrollable: el.scrollWidth > el.clientWidth,
    }));
    record({ kind: "reel-snap", ...snap });
    expect(snap.type).toContain("x");
    expect(snap.type).toContain("mandatory");
    expect(snap.align).toBe("start");
    expect(snap.scrollable, "six works overflow two columns").toBe(true);

    // one snap step advances by exactly one column
    const step = await reel.evaluate(async (el) => {
      const track = el.querySelector(".track") as HTMLElement;
      const first = track.firstElementChild as HTMLElement;
      const col = first.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap);
      el.scrollBy({ left: col, behavior: "instant" as ScrollBehavior });
      await new Promise((r) => setTimeout(r, 260));
      return { left: Math.round(el.scrollLeft), col: Math.round(col) };
    });
    record({ kind: "reel-step", ...step });
    expect(Math.abs(step.left - step.col), "a scroll lands on the next pair").toBeLessThanOrEqual(2);
    await page.screenshot({ path: shot("works-reel-scrolled-1440.png") });
  });

  test("series sit below works in their own reel", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const order = await page.evaluate(() => {
      const works = document.querySelector('[data-role="wall-grid"]')!.getBoundingClientRect().top;
      const series = document.querySelector('[data-role="series-shelf"]')!.getBoundingClientRect().top;
      return { works, series };
    });
    expect(order.series, "series follow the works collection").toBeGreaterThan(order.works);
    await expect(page.locator('[data-role="series-reel"]')).toBeVisible();
    await scrollTo(page, '[data-role="series-reel"]');
    await page.screenshot({ path: shot("series-reel-1440.png") });
  });

  test("both collections have an empty state with an authority-gated create", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, works: [] });
    // with no works at all the wall's own empty state leads
    await expect(page.locator('[data-role="empty-wall"]')).toBeVisible();
    await page.screenshot({ path: shot("wall-empty-1440.png") });

    // a wall with works but no series shows the Series empty state
    const noSeries = WORKS.map((w) => ({ ...w, showcase: { ...w.showcase, series: "" } }));
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, works: noSeries });
    const empty = page.locator('[data-role="series-shelf"] [data-role="collection-empty"]');
    await expect(empty).toBeVisible();
    await expect(empty.locator("h3")).toHaveText("No series yet");
    const create = empty.getByRole("button", { name: "New work" });
    await expect(create).toBeVisible();
    await create.click();
    await expect(page.locator('[data-role="showcase-composer"]')).toBeVisible();
    await page.screenshot({ path: shot("series-empty-1440.png") });

    // a member gets the same statement WITHOUT a create control
    await openShowcase(page, { width: 1440, height: 900 }, { role: "member", works: noSeries });
    const memberEmpty = page.locator('[data-role="series-shelf"] [data-role="collection-empty"]');
    await expect(memberEmpty).toBeVisible();
    await expect(memberEmpty.locator("button")).toHaveCount(0);
  });
});

test.describe("R4 C — the onboarding task list", () => {
  test("it is renamed, its heading is larger, and its close is circular", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: true });
    await page.locator(".sw-hang-bubble").click();
    const head = page.locator(".sw-hang-rail .hd");
    await expect(head.locator(".t")).toHaveText("Onboarding task list");

    const measured = await head.evaluate((el) => {
      const t = el.querySelector(".t") as HTMLElement;
      const x = el.querySelector(".x") as HTMLElement;
      const box = x.getBoundingClientRect();
      const glyph = x.querySelector("svg")!.getBoundingClientRect();
      const cs = getComputedStyle(x);
      return {
        titleSize: parseFloat(getComputedStyle(t).fontSize),
        radius: cs.borderTopLeftRadius,
        w: Math.round(box.width), h: Math.round(box.height),
        offsetX: Math.abs((glyph.left + glyph.width / 2) - (box.left + box.width / 2)),
        offsetY: Math.abs((glyph.top + glyph.height / 2) - (box.top + box.height / 2)),
      };
    });
    record({ kind: "task-list-head", ...measured });
    expect(measured.titleSize, "the heading stands out more").toBeGreaterThan(10);
    // circular: a 50% radius on a square box
    expect(measured.radius).toBe("50%");
    expect(measured.w).toBe(measured.h);
    // and the glyph is centred inside it
    expect(measured.offsetX).toBeLessThanOrEqual(1);
    expect(measured.offsetY).toBeLessThanOrEqual(1);
    await page.screenshot({ path: shot("task-list-1440.png") });
  });
});

test.describe("R4 D — the shared task celebration", () => {
  test("completing a task shows a toast and a confetti burst", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: true });

    // Drive the SHARED module directly the way a checklist does, so this proves
    // the celebration itself rather than a recipe's private animation.
    await page.evaluate(async () => {
      const mod = await import("/src/utils/verseTaskCelebration.js");
      mod.celebrateVerseTask({ label: "Add a material", done: 4, total: 7 });
    });

    const toast = page.locator('[data-role="verse-task-toast"]');
    await expect(toast).toBeVisible();
    await expect(toast).toContainText("Add a material");
    await expect(toast).toContainText("4 of 7 steps done");
    await expect(toast).toHaveAttribute("role", "status");

    const confetti = await page.evaluate(() => {
      const root = document.getElementById("rora-verse-celebration-root");
      return {
        pieces: root ? root.querySelectorAll('[data-role="verse-confetti"]').length : 0,
        pointerEvents: root ? getComputedStyle(root).pointerEvents : null,
      };
    });
    record({ kind: "celebration", ...confetti });
    expect(confetti.pieces, "a confetti burst is rendered").toBeGreaterThan(10);
    // it must never swallow a click meant for the wall underneath
    expect(confetti.pointerEvents).toBe("none");
    await page.screenshot({ path: shot("celebration-1440.png") });

    // it cleans itself up
    await page.waitForTimeout(4200);
    const after = await page.evaluate(() => {
      const root = document.getElementById("rora-verse-celebration-root");
      return {
        pieces: root ? root.querySelectorAll('[data-role="verse-confetti"]').length : 0,
        toasts: document.querySelectorAll('[data-role="verse-task-toast"]').length,
      };
    });
    expect(after.pieces).toBe(0);
    expect(after.toasts).toBe(0);
  });

  test("finishing the last step is called out, and reduced motion drops the confetti", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: true });
    await page.evaluate(async () => {
      const mod = await import("/src/utils/verseTaskCelebration.js");
      mod.celebrateVerseTask({ label: "Share the wall", done: 7, total: 7 });
    });
    await expect(page.locator('[data-role="verse-task-toast"]')).toContainText("That’s everything");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: true });
    await page.evaluate(async () => {
      const mod = await import("/src/utils/verseTaskCelebration.js");
      mod.celebrateVerseTask({ label: "Add a material", done: 4, total: 7 });
    });
    // the message survives; the flourish does not
    await expect(page.locator('[data-role="verse-task-toast"]')).toBeVisible();
    const pieces = await page.evaluate(() =>
      document.getElementById("rora-verse-celebration-root")!
        .querySelectorAll('[data-role="verse-confetti"]').length);
    expect(pieces, "reduced motion keeps the toast and drops the confetti").toBe(0);
    await page.emulateMedia({ reducedMotion: null });
  });
});

test.describe("R4 E — Work detail surround", () => {
  test("the alcove hugs the frame with an even surround", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await page.locator('.sw-frame[data-work-id="8102"]').first().click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();

    const surround = await page.locator(".sw-wv-stage").evaluate((el) => {
      const stage = el.getBoundingClientRect();
      const matte = el.querySelector(".sw-wv-frame .matte")!.getBoundingClientRect();
      return {
        top: Math.round(matte.top - stage.top),
        bottom: Math.round(stage.bottom - matte.bottom),
        left: Math.round(matte.left - stage.left),
        right: Math.round(stage.right - matte.right),
      };
    });
    record({ kind: "stage-surround", ...surround });
    const gaps = [surround.top, surround.bottom, surround.left, surround.right];
    expect(Math.max(...gaps) - Math.min(...gaps), "an even surround").toBeLessThanOrEqual(1);
    expect(Math.max(...gaps), "and a reduced one").toBeLessThanOrEqual(24);
    await page.screenshot({ path: shot("work-surround-1440.png") });
  });
});

test.describe("R4 F — regression", () => {
  for (const vp of [
    { name: "1920", width: 1920, height: 1080 },
    { name: "1440", width: 1440, height: 900 },
    { name: "1024", width: 1024, height: 768 },
    { name: "768", width: 768, height: 1024 },
    { name: "390", width: 390, height: 844 },
    { name: "320", width: 320, height: 720 },
  ]) {
    test(`the wall holds at ${vp.name}`, async ({ page }) => {
      await openShowcase(page, vp, { role: "owner", onboarding: true });
      await expectNoDocumentOverflow(page);
      expect(await findOverflowers(page, ".sw")).toEqual([]);
      // one column in view on phone, two above it
      const columns = await page.evaluate(() => {
        const reel = document.querySelector('[data-role="works-reel"]') as HTMLElement | null;
        if (!reel) return null;
        const track = reel.querySelector(".track") as HTMLElement;
        const first = track.firstElementChild as HTMLElement;
        const col = first.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap);
        return Math.round(reel.clientWidth / col);
      });
      record({ kind: "reel-columns", viewport: vp.name, columns });
      if (columns !== null) expect(columns).toBe(vp.width <= 600 ? 1 : 2);
      await page.screenshot({ path: shot(`wall-${vp.name}.png`) });
    });
  }

  test("axe stays clean on the recomposed wall", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: true });
    const wall = await new AxeBuilder({ page }).include(".sw").analyze();
    record({ kind: "axe", surface: "wall", violations: wall.violations.map((v) => `${v.id}:${v.impact}`) });
    expect(wall.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  });
});
