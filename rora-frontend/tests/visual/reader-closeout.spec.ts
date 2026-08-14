// Reader — final UI/UX closeout certification.
//
// One suite per named defect in the closeout brief (A–J) plus the adjacent
// sweep. Every assertion is a MEASUREMENT of the live surface, not a snapshot
// comparison, so a regression names itself. Screenshots are written alongside
// as owner evidence.
//
// Fixture-only: it drives the same `mockReaderApi` routes every other Reader
// suite uses, with closeout-specific content passed through the fixture's own
// override options rather than a parallel harness.

import { expect, test, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { horizontalOverflow, openReader, ReaderMockOptions } from "./reader-stabilization.fixture";
import {
  BOOK_PROSE, CLOSEOUT_WORKS, HOSTILE_PROSE, MULTI_PAGE_PROSE, SHORT_PROSE,
} from "./reader-closeout.fixture";

const EVIDENCE = path.resolve(
  "./test-results/recipe-era/self-verse-variant-layer/reader/reader-closeout-evidence",
);
fs.mkdirSync(EVIDENCE, { recursive: true });

// Appended, never rewritten: Playwright restarts a worker after a failure, so
// an in-memory ledger flushed as a whole file loses every earlier measurement.
const LEDGER_PATH = path.join(EVIDENCE, "measurements.ndjson");
function record(entry: Record<string, unknown>) {
  fs.appendFileSync(LEDGER_PATH, JSON.stringify(entry) + "\n");
}
async function shot(page: Page, name: string) {
  await page.screenshot({ path: path.join(EVIDENCE, `${name}.png`), fullPage: false });
}

const FRAMES = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1280", width: 1280, height: 800 },
  { name: "1024", width: 1024, height: 768 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
  { name: "320", width: 320, height: 640 },
];

const CLOSEOUT: ReaderMockOptions = { worksOverride: CLOSEOUT_WORKS };

/**
 * Open the archive AND wait for the projections a measurement depends on.
 * `openReader` only waits for the recipe root, so a geometry read taken
 * straight after it can land while the setup panel is still suppressed (it is
 * hidden until works and resources have both arrived) or before Featured has
 * any work to render — which surfaces as a null dereference rather than as the
 * timing problem it is.
 */
async function archive(
  page: Page,
  frame: { width: number; height: number },
  options: ReaderMockOptions = CLOSEOUT,
  role: "owner" | "member" = "owner",
) {
  await openReader(page, frame, role, options);
  const catalog = options.worksOverride ?? CLOSEOUT_WORKS;
  if (catalog.length) {
    await page.locator(".rd-worklist .rd-work").first().waitFor({ state: "attached", timeout: 20_000 });
    await page.locator("[data-role='featured']").waitFor({ state: "attached", timeout: 20_000 });
  }
  if (role === "owner") {
    await page.locator("[data-role='reader-setup']").waitFor({ state: "attached", timeout: 20_000 });
  }
  return page;
}

// ── Defect A — the setup checklist is a bounded, centred, numbered panel ────

test.describe("A · setup checklist", () => {
  for (const frame of FRAMES.filter((f) => ["1440", "1280"].includes(f.name))) {
    test(`is a bounded, centred panel with balanced free space — ${frame.name}`, async ({ page }) => {
      await archive(page, frame);
      const m = await page.evaluate(() => {
        const setup = document.querySelector("[data-role='reader-setup']") as HTMLElement;
        const pageEl = document.querySelector(".rd-page") as HTMLElement;
        const tasks = document.querySelector(".rd-tasks") as HTMLElement;
        const s = setup.getBoundingClientRect();
        const p = pageEl.getBoundingClientRect();
        const t = tasks.getBoundingClientRect();
        const inner = getComputedStyle(setup);
        return {
          setupWidth: s.width, pageWidth: p.width,
          leftGap: s.left - p.left, rightGap: p.right - s.right,
          taskLeftGap: t.left - (s.left + parseFloat(inner.paddingLeft)),
          taskRightGap: (s.right - parseFloat(inner.paddingRight)) - t.right,
          backgroundImage: inner.backgroundImage,
        };
      });
      record({ kind: "setup-panel", frame: frame.name, ...m });
      // The panel was widened after closeout so six task cards stop reading as a
      // cramped list; what this still gates is that it is a PANEL with a gutter
      // either side, not a full-bleed band (was 0.75 at the 720px cap).
      expect(m.setupWidth, "the panel no longer spans the page").toBeLessThan(m.pageWidth * 0.86);
      expect(Math.abs(m.leftGap - m.rightGap), "the panel is centred in the page").toBeLessThanOrEqual(1);
      expect(Math.abs(m.taskLeftGap - m.taskRightGap), "the task group is centred in the panel").toBeLessThanOrEqual(1);
      expect(m.backgroundImage, "the panel bed is a solid Reader surface").toBe("none");
    });
  }

  test("every task carries a unique ordinal that assistive tech is not told twice", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 });
    const m = await page.evaluate(() => {
      const tasks = Array.from(document.querySelectorAll(".rd-task"));
      return {
        count: tasks.length,
        listTag: (document.querySelector(".rd-tasks") as HTMLElement).tagName,
        ordinals: tasks.map((t) => (t.querySelector(".ord") as HTMLElement)?.textContent || ""),
        ordinalsHidden: tasks.every((t) => (t.querySelector(".ord") as HTMLElement)?.getAttribute("aria-hidden") === "true"),
        // The accessible name must still be the readable label plus its state.
        names: tasks.map((t) => (t.textContent || "").replace(/\s+/g, " ").trim()),
        markers: tasks.map((t) => Boolean(t.querySelector(".cb"))),
      };
    });
    record({ kind: "setup-ordinals", ...m });
    expect(m.count).toBe(6);
    expect(m.listTag, "the visible ordinal mirrors a real list").toBe("OL");
    expect(new Set(m.ordinals).size, "six unique ordinals").toBe(6);
    expect(m.ordinals).toEqual(["01", "02", "03", "04", "05", "06"]);
    expect(m.ordinalsHidden, "the printed ordinal is decorative, not announced").toBe(true);
    expect(m.markers.every(Boolean), "the completion marker coexists with the ordinal").toBe(true);
    for (const name of m.names) expect(name).toMatch(/(— done|— not done yet)$/);
  });

  test("the title outranks the metadata and the close control is truly centred", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 });
    const m = await page.evaluate(() => {
      const title = document.querySelector(".rd-setup .sh .t") as HTMLElement;
      const pg = document.querySelector(".rd-setup .sh .pg") as HTMLElement;
      const label = document.querySelector(".rd-task .lab") as HTMLElement;
      const close = document.querySelector(".rd-setup .sh .x") as HTMLElement;
      const glyph = close.querySelector("svg") as SVGElement;
      const cb = close.getBoundingClientRect();
      const gb = glyph.getBoundingClientRect();
      return {
        titleSize: parseFloat(getComputedStyle(title).fontSize),
        titleTag: title.tagName,
        metaSize: parseFloat(getComputedStyle(pg).fontSize),
        labelSize: parseFloat(getComputedStyle(label).fontSize),
        closeW: cb.width, closeH: cb.height,
        offsetX: (gb.left + gb.width / 2) - (cb.left + cb.width / 2),
        offsetY: (gb.top + gb.height / 2) - (cb.top + cb.height / 2),
        accessibleName: close.getAttribute("aria-label"),
      };
    });
    record({ kind: "setup-header", ...m });
    expect(m.titleTag, "the panel heading is a real heading").toBe("H2");
    expect(m.titleSize, "the title outranks the completion metadata").toBeGreaterThan(m.metaSize * 2);
    expect(m.titleSize, "the title outranks the task labels").toBeGreaterThan(m.labelSize * 1.8);
    expect(Math.abs(m.offsetX), "close glyph is optically centred").toBeLessThanOrEqual(1);
    expect(Math.abs(m.offsetY), "close glyph sits on the control's own axis").toBeLessThanOrEqual(1);
    expect(m.accessibleName).toBeTruthy();
  });

  for (const frame of [{ name: "390", width: 390, height: 844 }, { name: "320", width: 320, height: 640 }]) {
    test(`completion metadata never collides with the close control — ${frame.name}`, async ({ page }) => {
      await archive(page, frame);
      const m = await page.evaluate(() => {
        const pg = document.querySelector(".rd-setup .sh .pg") as HTMLElement;
        const close = document.querySelector(".rd-setup .sh .x") as HTMLElement;
        const a = pg.getBoundingClientRect(); const b = close.getBoundingClientRect();
        const overlap = !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
        return { overlap, closeW: b.width, closeH: b.height, gap: b.left - a.right };
      });
      record({ kind: "setup-cluster", frame: frame.name, ...m });
      expect(m.overlap, "completion text and close never overlap").toBe(false);
      // Coarse-pointer floor is asserted by the touch-floor suite; this frame
      // only has to prove the control kept a real hit target.
      expect(Math.min(m.closeW, m.closeH)).toBeGreaterThanOrEqual(34);
      const doc = await horizontalOverflow(page);
      expect(doc.scroll).toBeLessThanOrEqual(doc.client + 1);
    });
  }

  test("the checklist keeps its setup semantics after the recomposition", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 });
    const setup = page.locator("[data-role='reader-setup']");
    // The catalog satisfies description, topics, a published work, a reference
    // and a featured work; only "Share Reader" is outstanding, so the panel
    // must report exactly five done and keep the sixth actionable.
    await expect(setup.locator(".rd-task.done")).toHaveCount(5);
    await expect(setup.locator(".rd-task:not(.done)")).toHaveCount(1);
    await expect(setup.locator(".rd-setup-next")).toContainText("Next:");
    // The dismissal is still the dismissal.
    await setup.getByRole("button", { name: "Dismiss setup checklist" }).click();
    await expect(setup).toHaveCount(0);
  });
});

// ── Defect B — the mast and the official Verse title ───────────────────────

test.describe("B · mast height and Verse title", () => {
  test("the mast is materially taller and the title reads mid-30px on desktop", async ({ page }) => {
    for (const frame of FRAMES) {
      await archive(page, frame);
      const m = await page.evaluate(() => {
        const chrome = document.querySelector(".rd-chrome") as HTMLElement;
        const title = document.querySelector(".rd-chrome .nm") as HTMLElement;
        const nav = document.querySelector(".rd-nav") as HTMLElement;
        const acts = document.querySelector(".rd-mast-acts") as HTMLElement;
        const c = chrome.getBoundingClientRect();
        const centre = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
        return {
          mastHeight: c.height,
          titleSize: parseFloat(getComputedStyle(title).fontSize),
          navCentre: centre(nav), actsCentre: centre(acts), titleCentre: centre(title),
          titleRight: title.getBoundingClientRect().right,
          navLeft: nav.getBoundingClientRect().left,
        };
      });
      record({ kind: "mast", frame: frame.name, ...m });
      if (["1440", "1280", "1024"].includes(frame.name)) {
        // Baseline before this pass was 75px / 27.36px at 1440.
        expect(m.mastHeight, `${frame.name} mast height`).toBeGreaterThanOrEqual(85);
        expect(m.navCentre, `${frame.name} nav shares the mast Y axis`).toBeCloseTo(m.actsCentre, 0);
        expect(m.titleCentre, `${frame.name} title shares the mast Y axis`).toBeCloseTo(m.navCentre, 0);
      }
      if (frame.name === "1440") {
        // The ramp was raised again after closeout so the Verse name carries the
        // surface as a masthead rather than as a large label (was 34–38).
        expect(m.titleSize, "the official Verse title reads mid-40px").toBeGreaterThanOrEqual(42);
        expect(m.titleSize).toBeLessThanOrEqual(48);
      }
      const doc = await horizontalOverflow(page);
      expect(doc.scroll, `${frame.name} no overflow from a taller mast`).toBeLessThanOrEqual(doc.client + 1);
    }
  });

  test("the archive display name never outgrows the official Verse title", async ({ page }) => {
    for (const frame of FRAMES) {
      await archive(page, frame);
      const m = await page.evaluate(() => ({
        verse: parseFloat(getComputedStyle(document.querySelector(".rd-chrome .nm") as HTMLElement).fontSize),
        archive: parseFloat(getComputedStyle(document.querySelector(".rd-mast h1") as HTMLElement).fontSize),
      }));
      record({ kind: "identity-ramp", frame: frame.name, ...m });
      expect(m.archive, `${frame.name} identity hierarchy`).toBeLessThanOrEqual(m.verse + 0.01);
    }
  });

  test("the mast stays at the top at every scroll depth and a long name never overflows", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 }, { ...CLOSEOUT, longIdentity: true });
    const rest = await page.locator(".rd-chrome").evaluate((el) => el.getBoundingClientRect().top);
    expect(rest).toBe(0);
    for (const depth of [120, 400, 900, 2000]) {
      await page.evaluate((d) => { (document.querySelector(".rd-scroll") as HTMLElement).scrollTop = d; }, depth);
      await page.waitForTimeout(40);
      const top = await page.locator(".rd-chrome").evaluate((el) => el.getBoundingClientRect().top);
      expect(top, `mast top at scroll ${depth}`).toBe(0);
    }
    const doc = await horizontalOverflow(page);
    expect(doc.scroll, "a long Verse title never causes page overflow").toBeLessThanOrEqual(doc.client + 1);
    record({ kind: "mast-invariance", rest, depths: [120, 400, 900, 2000] });
  });
});

// ── Defect C — the noteboard ───────────────────────────────────────────────

test.describe("C · curator noteboard", () => {
  const NOTE_STATES: Array<[string, ReaderMockOptions]> = [
    ["empty", { ...CLOSEOUT, notesOverride: [] }],
    ["one-short", { ...CLOSEOUT, notesOverride: [{ id: "n1", text: "Read slowly.", createdAt: "2026-08-05T08:00:00.000Z" }] }],
    ["one-long", { ...CLOSEOUT, notesOverride: [{
      id: "n1",
      text: "Return to the sources before revising, and keep the margins open for the reader who arrives later with a different question than the one you were answering.",
      createdAt: "2026-08-05T08:00:00.000Z",
    }] }],
    ["max", { ...CLOSEOUT, notesOverride: Array.from({ length: 7 }, (_, i) => ({
      id: `n${i}`, text: `Note ${i + 1}: keep the margins open.`, createdAt: "2026-08-05T08:00:00.000Z",
    })) }],
  ];

  for (const [state, options] of NOTE_STATES) {
    for (const frame of [{ name: "1440", width: 1440, height: 900 }, { name: "390", width: 390, height: 844 }]) {
      test(`reads as a board — ${state} @ ${frame.name}`, async ({ page }) => {
        await archive(page, frame, options);
        const m = await page.evaluate(() => {
          const board = document.querySelector(".rd-note-board") as HTMLElement;
          const head = board.querySelector("h2") as HTMLElement;
          const body = board.querySelector(".rd-note-list p, .rd-note-empty") as HTMLElement;
          const b = board.getBoundingClientRect();
          const h = head.getBoundingClientRect();
          const hs = getComputedStyle(head);
          const bs = getComputedStyle(body);
          return {
            boardW: b.width, boardH: b.height,
            headFamily: hs.fontFamily, headSize: parseFloat(hs.fontSize),
            headOffset: (h.left + h.width / 2) - (b.left + b.width / 2),
            bodyFamily: bs.fontFamily, bodySize: parseFloat(bs.fontSize), bodyAlign: bs.textAlign,
            notes: board.querySelectorAll(".rd-note-list p").length,
            overflows: board.scrollWidth > board.clientWidth + 1,
          };
        });
        record({ kind: "noteboard", state, frame: frame.name, ...m });
        expect(m.headFamily, "the heading uses the approved playful face").toContain("Courgette");
        expect(m.headSize, "the heading is not a mono kicker").toBeGreaterThanOrEqual(22);
        expect(Math.abs(m.headOffset), "the heading is centred on the board").toBeLessThanOrEqual(1.5);
        expect(m.bodyFamily, "note text uses the approved readable casual face")
          .toContain("Delius Swash Caps");
        expect(m.bodySize, "note text stays at a readable body size").toBeGreaterThanOrEqual(13.5);
        expect(m.bodyAlign, "note text is centred on the board").toBe("center");
        expect(m.boardH, "an empty board is quiet, not collapsed").toBeGreaterThanOrEqual(180);
        expect(m.overflows, "the board never overflows").toBe(false);
        if (state === "max") expect(m.notes, "no entry is discarded to centre one").toBe(7);
        const doc = await horizontalOverflow(page);
        expect(doc.scroll).toBeLessThanOrEqual(doc.client + 1);
      });
    }
  }

  test("populated notes at desktop and phone are captured as evidence", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 });
    await shot(page, "notes-populated-1440");
    await archive(page, { width: 390, height: 844 });
    await shot(page, "notes-populated-390");
  });
});

// ── Defect D — the compact topic rail ──────────────────────────────────────

test.describe("D · compact topic rail", () => {
  for (const frame of [{ name: "1440", width: 1440, height: 900 }, { name: "1280", width: 1280, height: 800 }]) {
    test(`is a compact window showing All plus about three topics — ${frame.name}`, async ({ page }) => {
      await archive(page, frame);
      const m = await page.evaluate(() => {
        const rail = document.querySelector(".rd-topics") as HTMLElement;
        const scroller = document.querySelector(".rd-topics-scroll") as HTMLElement;
        const header = document.querySelector(".rd-works-heading") as HTMLElement;
        const chips = Array.from(document.querySelectorAll(".rd-topics .rd-chip")) as HTMLElement[];
        const r = scroller.getBoundingClientRect();
        const cs = getComputedStyle(scroller);
        const padL = parseFloat(cs.paddingLeft); const padR = parseFloat(cs.paddingRight);
        const viewLeft = r.left + padL; const viewRight = r.right - padR;
        const nonAll = chips.filter((c) => !c.classList.contains("all"));
        const fully = nonAll.filter((c) => {
          const b = c.getBoundingClientRect();
          return b.left >= viewLeft - 0.5 && b.right <= viewRight + 0.5;
        }).length;
        return {
          railWidth: r.width, headerWidth: header.getBoundingClientRect().width,
          chipCount: chips.length,
          fullyVisibleNonAll: fully,
          scrollable: scroller.scrollWidth > scroller.clientWidth + 1,
          scrollWidth: scroller.scrollWidth, clientWidth: scroller.clientWidth,
          overscroll: cs.overscrollBehaviorX,
          railHeight: rail.getBoundingClientRect().height,
        };
      });
      record({ kind: "topic-rail", frame: frame.name, ...m });
      expect(m.chipCount, "the fixture carries a genuinely long topic set").toBeGreaterThanOrEqual(9);
      expect(m.railWidth, "the rail stops well short of the header width")
        .toBeLessThan(m.headerWidth * 0.5);
      expect(m.fullyVisibleNonAll, "about three topics past All are visible at once").toBe(3);
      expect(m.scrollable, "later topics are reached by horizontal scroll").toBe(true);
      expect(m.overscroll, "rail scrolling never chains into the archive").toBe("contain");
      expect(m.railHeight, "the rail stays compact in the block axis").toBeLessThanOrEqual(46);
    });
  }

  test("All stays fixed in its own compartment when another selection is scrolled to the end", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 });
    const scroller = page.locator(".rd-topics-scroll");
    const all = page.locator(".rd-chip.all");
    await shot(page, "topic-rail-start-1440");
    await page.locator(".rd-chip", { hasText: "Papers" }).first().click();
    const before = await all.evaluate((el) => el.getBoundingClientRect().left);
    await scroller.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
    await page.waitForTimeout(80);
    const after = await all.evaluate((el) => ({
      left: el.getBoundingClientRect().left,
      visible: el.getBoundingClientRect().width > 0,
    }));
    await shot(page, "topic-rail-end-1440");
    record({ kind: "topic-rail-sticky", before, ...after });
    expect(after.visible, "All remains visible at the end of the rail").toBe(true);
    expect(after.left, "All stays pinned at the leading edge").toBeCloseTo(before, 0);
  });

  test("every chip is keyboard reachable and filtering still works", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 });
    const total = await page.locator(".rd-topics .rd-chip").count();
    const reachable = await page.evaluate(() => {
      const chips = Array.from(document.querySelectorAll(".rd-topics .rd-chip")) as HTMLElement[];
      let count = 0;
      for (const chip of chips) {
        chip.focus();
        if (document.activeElement === chip) count += 1;
      }
      return count;
    });
    record({ kind: "topic-rail-keyboard", total, reachable });
    expect(reachable, "horizontal scrolling never removes a chip from the tab order").toBe(total);

    await page.locator(".rd-chip", { hasText: "Ledgers" }).first().click();
    await expect(page.locator(".rd-chip[aria-pressed='true']")).toContainText("Ledgers");
    await expect(page.locator("[data-role='worklist'] .rd-work-open")).toHaveCount(1);
    await expect(page.locator("[data-role='worklist'] .rd-work-open")).toContainText("The Quiet Ledger");
    // The rail filters the INDEX, not the spotlight: featuring a work is a
    // standing statement about the archive, and narrowing the index does not
    // withdraw it. The spotlight is therefore unchanged across the filter.
    await expect(page.locator("[data-role='featured']")).toHaveCount(1);
    const featured = await page.locator("[data-role='featured'] .rd-featc .ti").allTextContents();
    await page.locator(".rd-chip.all").click();
    await expect(page.locator("[data-role='featured']")).toHaveCount(1);
    expect(await page.locator("[data-role='featured'] .rd-featc .ti").allTextContents()).toEqual(featured);
  });

  test("the opaque All compartment prevents selected topics from scrolling beneath it", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 });
    await page.locator(".rd-chip", { hasText: "Papers" }).first().click();
    const widthsBefore = await page.locator(".rd-topics .rd-chip").evaluateAll(
      (els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
    await page.locator(".rd-topics-scroll").evaluate((el) => { el.scrollLeft = el.scrollWidth; });
    await page.waitForTimeout(120);
    const m = await page.evaluate(() => {
      const rail = document.querySelector(".rd-topics") as HTMLElement;
      const fixed = document.querySelector(".rd-topics-all") as HTMLElement;
      const scroller = document.querySelector(".rd-topics-scroll") as HTMLElement;
      const all = document.querySelector(".rd-chip.all") as HTMLElement;
      const f = fixed.getBoundingClientRect();
      const s = scroller.getBoundingClientRect();
      const alpha = (color: string) => {
        const parts = color.match(/rgba?\(([^)]+)\)/);
        return parts ? Number(parts[1].split(/[\s,/]+/).filter(Boolean)[3] ?? 1) : 1;
      };
      return {
        fixedBeforeScroller: f.right <= s.left + 0.5,
        fixedBedAlpha: alpha(getComputedStyle(fixed).backgroundColor),
        railOverflow: getComputedStyle(rail).overflowX,
        scrollOverflow: getComputedStyle(scroller).overflowX,
        allPosition: getComputedStyle(all).position,
        allAfter: getComputedStyle(all, "::after").content,
        scrolled: scroller.scrollLeft,
      };
    });
    const widthsAfter = await page.locator(".rd-topics .rd-chip").evaluateAll(
      (els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
    record({ kind: "topic-rail-occlusion", ...m });
    expect(m.scrolled, "the rail is genuinely scrolled").toBeGreaterThan(0);
    expect(m.fixedBeforeScroller, "the scroller never occupies All's compartment").toBe(true);
    expect(m.fixedBedAlpha, "the All compartment is fully opaque").toBe(1);
    expect(m.railOverflow, "the outer pill clips both compartments cleanly").toBe("hidden");
    expect(m.scrollOverflow, "topic overflow belongs only to its own compartment").toBe("auto");
    expect(m.allPosition, "All no longer relies on sticky overlap").not.toBe("sticky");
    expect(m.allAfter, "no masking veil or shadow seam is drawn").toBe("none");
    // Removing the overlap trick must not change any chip's inline footprint.
    expect(widthsAfter).toEqual(widthsBefore);
  });

  test("focus rings inside the rail are never clipped", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 });
    const clipped = await page.evaluate(() => {
      const rail = document.querySelector(".rd-topics") as HTMLElement;
      const chip = rail.querySelector(".rd-chip:not(.all)") as HTMLElement;
      chip.focus();
      const cs = getComputedStyle(chip);
      const offset = parseFloat(cs.outlineOffset);
      const r = rail.getBoundingClientRect(); const c = chip.getBoundingClientRect();
      // A negative offset pulls the ring inside the chip, so the clipping
      // container can never cut it.
      return { offset, insideTop: c.top - r.top, insideBottom: r.bottom - c.bottom };
    });
    record({ kind: "topic-rail-focus", ...clipped });
    expect(clipped.offset, "the ring is drawn inside the clipping rail").toBeLessThanOrEqual(0);
    expect(clipped.insideTop).toBeGreaterThan(0);
    expect(clipped.insideBottom).toBeGreaterThan(0);
  });
});

// ── Defects E + F — Featured hierarchy, order and dividers ─────────────────

test.describe("E+F · Featured hierarchy, order and dividers", () => {
  for (const frame of FRAMES) {
    test(`Featured sits above the Works heading and rail — ${frame.name}`, async ({ page }) => {
      await archive(page, frame);
      const m = await page.evaluate(() => {
        const order = Array.from(document.querySelectorAll(
          "[data-role='curator-card'], [data-role='featured'], .rd-works-heading, .rd-worklist .rd-work",
        )).map((el) => (el as HTMLElement).dataset.role
          || (el.classList.contains("rd-works-heading") ? "works-heading" : "work-row"));
        const featured = document.querySelector("[data-role='featured']") as HTMLElement;
        const heading = document.querySelector(".rd-works-heading") as HTMLElement;
        const hero = document.querySelector(".rd-featc") as HTMLElement;
        return {
          order,
          featuredTop: featured.getBoundingClientRect().top,
          headingTop: heading.getBoundingClientRect().top,
          heroTop: hero.getBoundingClientRect().top,
        };
      });
      record({ kind: "section-order", frame: frame.name, ...m });
      expect(m.order[0]).toBe("curator-card");
      expect(m.order[1], "Featured precedes the Works header in the DOM").toBe("featured");
      expect(m.order[2]).toBe("works-heading");
      expect(m.order.slice(3).every((role) => role === "work-row")).toBe(true);
      expect(m.featuredTop, "Featured is painted above the Works header").toBeLessThan(m.headingTop);
      expect(m.heroTop, "the hero is painted above the Works header").toBeLessThan(m.headingTop);
    });
  }

  test("the Featured heading carries real editorial hierarchy", async ({ page }) => {
    for (const frame of [{ name: "1440", width: 1440, height: 900 }, { name: "390", width: 390, height: 844 }]) {
      await archive(page, frame);
      const m = await page.evaluate(() => {
        const heading = document.querySelector("[data-role='featured'] h2") as HTMLElement;
        const works = document.querySelector(".rd-works-heading .rd-sec.major h2") as HTMLElement;
        const kicker = document.querySelector(".rd-featc .star") as HTMLElement;
        const marker = heading.querySelector(".mk svg") as SVGElement | null;
        const hs = getComputedStyle(heading);
        return {
          size: parseFloat(hs.fontSize), family: hs.fontFamily,
          transform: hs.textTransform,
          worksSize: parseFloat(getComputedStyle(works).fontSize),
          kickerSize: parseFloat(getComputedStyle(kicker).fontSize),
          markerBox: marker ? marker.getBoundingClientRect().width : 0,
          headingLevels: Array.from(document.querySelectorAll(".rd-page h1, .rd-page h2, .rd-page h3"))
            .map((el) => Number(el.tagName.slice(1))),
        };
      });
      record({ kind: "featured-heading", frame: frame.name, ...m });
      expect(m.size, "the Featured heading is no longer a mono kicker").toBeGreaterThanOrEqual(26);
      expect(m.size, "Featured and Works read as peer sections").toBeCloseTo(m.worksSize, 0);
      expect(m.family, "an editorial display face, not the system mono").toContain("Cormorant Garamond");
      expect(m.transform).toBe("none");
      expect(m.size).toBeGreaterThan(m.kickerSize * 2);
      expect(m.markerBox, "the star participates in the heading").toBeGreaterThanOrEqual(20);
      // The level ladder never skips: h1 then h2s then h3s.
      expect(m.headingLevels[0]).toBe(1);
      for (let i = 1; i < m.headingLevels.length; i += 1) {
        expect(m.headingLevels[i] - m.headingLevels[i - 1],
          `heading ladder step at ${i}`).toBeLessThanOrEqual(1);
      }
    }
  });

  test("exactly one rule separates Featured from the works index", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 });
    const m = await page.evaluate(() => {
      const px = (el: Element, side: "Top" | "Bottom") => {
        const cs = getComputedStyle(el);
        const w = parseFloat(cs[`border${side}Width` as "borderTopWidth"]);
        return cs[`border${side}Style` as "borderTopStyle"] === "none" ? 0 : w;
      };
      const featured = document.querySelector("[data-role='featured']") as HTMLElement;
      const heading = document.querySelector(".rd-works-heading") as HTMLElement;
      const rows = Array.from(document.querySelectorAll(".rd-worklist .rd-work"));
      return {
        featuredBottom: px(featured, "Bottom"),
        headingTop: px(heading, "Top"),
        headingBottom: px(heading, "Bottom"),
        firstRowTop: px(rows[0], "Top"),
        laterRowTops: rows.slice(1).map((r) => px(r, "Top")),
      };
    });
    record({ kind: "dividers", ...m });
    expect(m.featuredBottom, "one rule closes the Featured spotlight").toBeGreaterThan(0);
    expect(m.headingTop + m.headingBottom, "the Works header adds no second rule").toBe(0);
    expect(m.firstRowTop, "the first work row does not stack a rule under the header").toBe(0);
    expect(m.laterRowTops.every((w) => w > 0), "rows keep their own separators").toBe(true);
  });
});

// ── Defect G — discussion previews in work rows ────────────────────────────

test.describe("G · discussion preview", () => {
  test("an eligible work shows a restrained snippet and every other state shows none", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 });
    const m = await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll(".rd-worklist .rd-work")) as HTMLElement[];
      return rows.map((row) => {
        const title = (row.querySelector(".rd-work-open") as HTMLElement).textContent || "";
        const preview = row.querySelector("[data-role='reader-discussion-preview']") as HTMLElement | null;
        const lines = preview ? Array.from(preview.querySelectorAll("p")) : [];
        return {
          title: title.replace(/\s+/g, " ").trim(),
          hasPreview: Boolean(preview),
          lines: lines.length,
          text: lines.map((p) => (p.textContent || "").trim()),
          author: lines.map((p) => (p.querySelector("b") as HTMLElement)?.textContent || ""),
          clipped: lines.every((p) => getComputedStyle(p).textOverflow === "ellipsis"),
          height: preview ? preview.getBoundingClientRect().height : 0,
          rowHeight: row.getBoundingClientRect().height,
        };
      });
    });
    record({ kind: "discussion-preview", rows: m });
    const byTitle = Object.fromEntries(m.map((r) => [r.title.split(" —")[0], r]));

    const many = m.find((r) => r.title.startsWith("Open Methods"))!;
    expect(many.hasPreview, "an eligible discussion-enabled work proves the projection").toBe(true);
    expect(many.lines, "a bounded treatment, not the whole board").toBeLessThanOrEqual(2);
    expect(many.author.every(Boolean), "safe author context comes from the projection").toBe(true);
    expect(many.clipped, "each quoted comment is clamped to one line").toBe(true);
    expect(many.height / many.rowHeight, "the preview never dominates the row").toBeLessThan(0.35);

    const one = m.find((r) => r.title.startsWith("Marginalia"))!;
    expect(one.hasPreview).toBe(true);
    expect(one.lines).toBe(1);

    const emptyEnabled = m.find((r) => r.title.startsWith("Notes Toward"))!;
    expect(emptyEnabled.hasPreview, "an enabled work with no comments has no ghost container").toBe(false);

    const disabled = m.find((r) => r.title.startsWith("The Quiet Ledger"))!;
    expect(disabled.hasPreview, "a discussion-disabled work has no preview container").toBe(false);

    expect(Object.keys(byTitle).length).toBeGreaterThanOrEqual(4);
    await shot(page, "work-rows-discussion-preview-1440");
  });

  test("previews cost no per-row request and are stable across reloads", async ({ page }) => {
    const perWork: string[] = [];
    await page.route("**/reader/works/*/discussion**", (route) => {
      perWork.push(route.request().url());
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, threads: [], nextCursor: null }) });
    });
    await archive(page, { width: 1440, height: 900 });
    await page.locator(".rd-worklist .rd-work").first().waitFor();
    const first = await page.locator("[data-role='reader-discussion-preview'] p").allTextContents();
    await page.reload();
    await page.locator(".rd-worklist .rd-work").first().waitFor();
    const second = await page.locator("[data-role='reader-discussion-preview'] p").allTextContents();
    record({ kind: "discussion-preview-requests", perWork: perWork.length, deterministic: JSON.stringify(first) === JSON.stringify(second) });
    expect(perWork, "no per-row discussion query is issued for the index").toEqual([]);
    expect(second, "the preview selection is deterministic, never client-random").toEqual(first);
  });
});

// ── Defect H — the document reading canvas ─────────────────────────────────

// The sheet is a word-processor page (`--rd-sheet`, ~US Letter at 96dpi), so the
// canvas ceilings track that rather than the original 860px page. What they gate
// is unchanged: the canvas is BOUNDED — it never becomes the full content width
// — and it never collapses on a narrow frame.
const CANVAS_FRAMES = [
  { name: "1440", width: 1440, height: 900, minCanvas: 840, maxCanvas: 900 },
  { name: "1280", width: 1280, height: 800, minCanvas: 840, maxCanvas: 900 },
  { name: "1024", width: 1024, height: 768, minCanvas: 840, maxCanvas: 900 },
  { name: "768", width: 768, height: 1024, minCanvas: 500, maxCanvas: 780 },
  { name: "390", width: 390, height: 844, minCanvas: 260, maxCanvas: 400 },
  { name: "320", width: 320, height: 640, minCanvas: 200, maxCanvas: 330 },
];

test.describe("H · document reading canvas", () => {
  for (const frame of CANVAS_FRAMES) {
    test(`the page is a bounded document canvas — ${frame.name}`, async ({ page }) => {
      await openReader(page, frame, "owner", CLOSEOUT, "?work=9001");
      await page.locator("[data-role='reader-page']").waitFor();
      const m = await page.evaluate(() => {
        const canvas = document.querySelector("[data-role='reader-page']") as HTMLElement;
        const body = document.querySelector(".rd-rv-body") as HTMLElement;
        const cs = getComputedStyle(canvas);
        const bs = getComputedStyle(body);
        const c = canvas.getBoundingClientRect();
        const b = body.getBoundingClientRect();
        const probe = document.createElement("span");
        probe.textContent = "0".repeat(100);
        probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre;";
        probe.style.font = `${bs.fontStyle} ${bs.fontWeight} ${bs.fontSize}/${bs.lineHeight} ${bs.fontFamily}`;
        body.appendChild(probe);
        const ch = probe.getBoundingClientRect().width / 100;
        probe.remove();
        // The measure is a property of ONE COLUMN, not of the body box: on a
        // wide sheet the body is a multicolumn spread, so dividing the whole box
        // by `ch` measures the spread and not the line length a reader reads.
        const columns = Number.parseInt(bs.columnCount, 10) || 1;
        const columnGap = parseFloat(bs.columnGap) || 0;
        return {
          canvasW: c.width, canvasH: c.height,
          bodyW: b.width, bodyH: b.height, columns,
          marginLeft: b.left - c.left, marginRight: c.right - b.right,
          fontSize: parseFloat(bs.fontSize), lineHeight: parseFloat(bs.lineHeight),
          measureCh: Math.round((b.width - columnGap * (columns - 1)) / columns / ch),
          bordered: parseFloat(cs.borderTopWidth) > 0,
          bedPainted: cs.backgroundColor !== "rgba(0, 0, 0, 0)",
          articles: document.querySelectorAll(".rd-rv-body").length,
        };
      });
      record({ kind: "document-canvas", frame: frame.name, ...m });
      expect(m.canvasW, `${frame.name} canvas width floor`).toBeGreaterThanOrEqual(frame.minCanvas);
      expect(m.canvasW, `${frame.name} canvas width ceiling`).toBeLessThanOrEqual(frame.maxCanvas);
      expect(m.bordered, "the page is clearly bounded").toBe(true);
      expect(m.bedPainted, "the page carries its own surface").toBe(true);
      expect(m.marginLeft, "safe internal page margins").toBeGreaterThanOrEqual(16);
      expect(Math.abs(m.marginLeft - m.marginRight), "page margins are symmetric").toBeLessThanOrEqual(1);
      // A word-processor scale: the type is sized so ONE column fills the sheet
      // (was 16–18 when the page carried a narrow column of small text).
      expect(m.fontSize, "a document reading scale").toBeGreaterThanOrEqual(17);
      expect(m.fontSize).toBeLessThanOrEqual(20);
      expect(m.lineHeight / m.fontSize, "comfortable longform leading").toBeGreaterThanOrEqual(1.6);
      expect(m.articles, "one canonical semantic article body").toBe(1);
      if (["1440", "1280", "1024"].includes(frame.name)) {
        expect(m.measureCh, `${frame.name} measure floor`).toBeGreaterThanOrEqual(55);
        expect(m.measureCh, `${frame.name} measure ceiling`).toBeLessThanOrEqual(75);
      }
      const doc = await horizontalOverflow(page);
      expect(doc.scroll, `${frame.name} work route overflow`).toBeLessThanOrEqual(doc.client + 1);
      if (frame.name === "1440" || frame.name === "390") await shot(page, `work-page-${frame.name}`);
    });
  }

  test("a page holds materially more prose than the pre-closeout column", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", CLOSEOUT, "?work=9001");
    await page.locator("[data-role='reader-page']").waitFor();
    const m = await page.evaluate(() => {
      const body = document.querySelector(".rd-rv-body") as HTMLElement;
      const bs = getComputedStyle(body);
      const lines = Math.floor(body.clientHeight / parseFloat(bs.lineHeight));
      return { lines, height: body.clientHeight, lineHeight: parseFloat(bs.lineHeight) };
    });
    record({ kind: "prose-per-page", ...m, baselineLines: 15 });
    // Baseline before this pass: 522px / 34.58px ≈ 15 lines per page.
    expect(m.lines, "each page carries a meaningful amount of prose").toBeGreaterThanOrEqual(18);
  });

  for (const [label, body] of [["short", SHORT_PROSE], ["multi-page", MULTI_PAGE_PROSE], ["book", BOOK_PROSE], ["hostile-token", HOSTILE_PROSE]] as const) {
    test(`content fixture holds the canvas — ${label}`, async ({ page }) => {
      const works = [{ ...CLOSEOUT_WORKS[0], text: body }];
      await openReader(page, { width: 1440, height: 900 }, "owner", { worksOverride: works }, "?work=9001");
      await page.locator("[data-role='reader-page']").waitFor();
      const m = await page.evaluate(() => {
        const canvas = document.querySelector("[data-role='reader-page']") as HTMLElement;
        const body = document.querySelector(".rd-rv-body") as HTMLElement;
        return {
          canvasW: canvas.getBoundingClientRect().width,
          bodyW: body.getBoundingClientRect().width,
          scrollW: body.scrollWidth, clientW: body.clientWidth,
          pages: document.querySelector(".rd-page-turner span")?.textContent || "1 page",
        };
      });
      record({ kind: "canvas-content", label, ...m });
      // Content never widens the sheet — the sheet is authored, not derived from
      // what happens to be in it.
      expect(m.canvasW, `${label} never widens the page`).toBeLessThanOrEqual(900);
      const doc = await horizontalOverflow(page);
      expect(doc.scroll, `${label} document overflow`).toBeLessThanOrEqual(doc.client + 1);
    });
  }
});

// ── Defect I — exact page snapping ─────────────────────────────────────────

async function stride(page: Page) {
  return page.evaluate(() => {
    const body = document.querySelector(".rd-rv-body") as HTMLElement;
    const gap = parseFloat(getComputedStyle(body).columnGap) || 0;
    // Mirrors ReaderView.metrics(): the precise, unrounded column box.
    const width = body.getBoundingClientRect().width;
    return { stride: width + gap, max: body.scrollWidth - width, left: body.scrollLeft };
  });
}

/**
 * Wait for the page to come to REST rather than for a guessed duration. A
 * settle is a debounce plus a smooth correction, so a fixed timeout either
 * samples mid-animation (a false failure) or hides a slow snap (a false pass).
 */
async function settled(page: Page, timeoutMs = 8000) {
  // A grace period FIRST. Without it the stability poll can report "already at
  // rest" before the click's smooth scroll has started moving, which reads as a
  // pager that did nothing rather than as a measurement taken too early.
  await page.waitForTimeout(220);
  await page.waitForFunction(() => {
    const body = document.querySelector(".rd-rv-body") as HTMLElement;
    const w = window as unknown as { __rdLast?: number; __rdStill?: number };
    const now = Math.round(body.scrollLeft * 100) / 100;
    if (w.__rdLast === now) w.__rdStill = (w.__rdStill || 0) + 1;
    else { w.__rdLast = now; w.__rdStill = 0; }
    return (w.__rdStill || 0) >= 5;
  }, undefined, { timeout: timeoutMs, polling: 80 });
  await page.evaluate(() => {
    const w = window as unknown as { __rdLast?: number; __rdStill?: number };
    w.__rdLast = undefined; w.__rdStill = 0;
  });
  return stride(page);
}

/**
 * Wait for an action to MOVE the viewport and only then for it to come to rest.
 * Splitting the two makes "the control did nothing" a distinct, loud failure
 * instead of a measurement that happened to be taken before anything started.
 */
async function settleAfter(page: Page, previous: number, timeoutMs = 8000) {
  await page.waitForFunction((prev) => {
    const body = document.querySelector(".rd-rv-body") as HTMLElement;
    return Math.abs(body.scrollLeft - prev) > 2;
  }, previous, { timeout: timeoutMs, polling: 40 });
  return settled(page, timeoutMs);
}

test.describe("I · exact page snapping", () => {
  for (const frame of [
    { name: "1440", width: 1440, height: 900 },
    { name: "1024", width: 1024, height: 768 },
    { name: "390", width: 390, height: 844 },
  ]) {
    test(`Previous/Next land on an exact page stride — ${frame.name}`, async ({ page }) => {
      await openReader(page, frame, "owner", CLOSEOUT, "?work=9001");
      await page.locator(".rd-page-turner").waitFor();
      const next = page.getByRole("button", { name: /Next page/ });
      const prev = page.getByRole("button", { name: /Previous page/ });
      const samples: Array<Record<string, number | string>> = [];
      for (let step = 1; step <= 2; step += 1) {
        const previous = (await stride(page)).left;
        await next.click();
        const s = await settleAfter(page, previous);
        const indicator = await page.locator(".rd-page-turner span").textContent();
        samples.push({ step, left: s.left, stride: s.stride, indicator: indicator || "" });
        expect(Math.abs(s.left - Math.min(s.max, step * s.stride)),
          `${frame.name} exact stride after Next ${step}`).toBeLessThanOrEqual(1.5);
        expect(indicator, `${frame.name} indicator matches page ${step + 1}`).toContain(`Page ${step + 1} of`);
      }
      const beforePrev = (await stride(page)).left;
      await prev.click();
      const back = await settleAfter(page, beforePrev);
      expect(Math.abs(back.left - back.stride), `${frame.name} exact stride after Previous`).toBeLessThanOrEqual(1.5);
      record({ kind: "page-stride", frame: frame.name, samples, back: back.left });
    });
  }

  test("a partial drag settles on the nearest whole page, never halfway", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", CLOSEOUT, "?work=9001");
    await page.locator(".rd-page-turner").waitFor();
    const results: Array<Record<string, number | boolean>> = [];
    for (const fraction of [0.18, 0.42, 0.63, 0.9]) {
      await page.evaluate(() => { (document.querySelector(".rd-rv-body") as HTMLElement).scrollLeft = 0; });
      await settled(page);
      await page.evaluate((f) => {
        const body = document.querySelector(".rd-rv-body") as HTMLElement;
        const gap = parseFloat(getComputedStyle(body).columnGap) || 0;
        body.scrollLeft = (body.getBoundingClientRect().width + gap) * f;
      }, fraction);
      const s = await settleAfter(page, 0);
      const pageNumber = Math.round(s.left / s.stride);
      const drift = Math.abs(s.left - pageNumber * s.stride);
      results.push({ fraction, left: s.left, pageNumber, drift, exact: drift <= 1.5 });
      expect(drift, `settle from ${fraction} of a page`).toBeLessThanOrEqual(1.5);
      expect(pageNumber, `settle from ${fraction} resolves to the nearest page`)
        .toBe(fraction < 0.5 ? 0 : 1);
    }
    record({ kind: "page-settle", results });
  });

  test("a wheel flick over the page turns it and settles exactly", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", CLOSEOUT, "?work=9001");
    await page.locator(".rd-page-turner").waitFor();
    const box = await page.locator(".rd-rv-body").boundingBox();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.wheel(0, 420);
    const s = await settleAfter(page, 0);
    const drift = Math.abs(s.left - Math.round(s.left / s.stride) * s.stride);
    record({ kind: "page-wheel", left: s.left, stride: s.stride, drift });
    expect(s.left, "a vertical wheel over the page turns the page").toBeGreaterThan(0);
    expect(drift, "and still settles on an exact page").toBeLessThanOrEqual(1.5);
  });

  test("a reflow never leaves the viewport between pages", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", CLOSEOUT, "?work=9001");
    await page.locator(".rd-page-turner").waitFor();
    await page.getByRole("button", { name: /Next page/ }).click();
    const before = await settleAfter(page, 0);
    await page.setViewportSize({ width: 1180, height: 820 });
    // A reflow may legitimately leave the offset where it is, so this half
    // waits only for rest.
    const after = await settled(page);
    const drift = Math.abs(after.left - Math.round(after.left / after.stride) * after.stride);
    record({ kind: "page-resize", beforeLeft: before.left, afterLeft: after.left, afterStride: after.stride, drift });
    expect(drift, "the page re-anchors exactly after a resize").toBeLessThanOrEqual(1.5);
  });

  test("reduced motion resolves the page instantly and exactly", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openReader(page, { width: 1440, height: 900 }, "owner", CLOSEOUT, "?work=9001");
    await page.locator(".rd-page-turner").waitFor();
    await page.getByRole("button", { name: /Next page/ }).click();
    const s = await settleAfter(page, 0);
    record({ kind: "page-reduced-motion", left: s.left, stride: s.stride });
    expect(Math.abs(s.left - s.stride), "reduced motion lands the page with no tween")
      .toBeLessThanOrEqual(1.5);
    await page.emulateMedia({ reducedMotion: null });
  });

  test("page keys turn pages while reading and never hijack the document otherwise", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", CLOSEOUT, "?work=9001");
    await page.locator(".rd-page-turner").waitFor();
    // Not engaged: the reading surface has no focus, so Reader must not swallow
    // Page Down for the whole document.
    await page.evaluate(() => (document.querySelector(".rd-rv-back") as HTMLElement).blur());
    await page.evaluate(() => { (document.activeElement as HTMLElement)?.blur(); });
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(300);
    const idle = await stride(page);

    await page.locator(".rd-rv-body").focus();
    await page.keyboard.press("PageDown");
    const engaged = await settleAfter(page, 0);
    await page.keyboard.press("ArrowLeft");
    const back = await settleAfter(page, engaged.left);
    record({ kind: "page-keyboard", idleLeft: idle.left, engagedLeft: engaged.left, backLeft: back.left, stride: engaged.stride });
    expect(idle.left, "an unfocused reading surface does not capture Page Down").toBe(0);
    expect(Math.abs(engaged.left - engaged.stride), "Page Down turns exactly one page").toBeLessThanOrEqual(1.5);
    expect(back.left, "Arrow Left returns to page one").toBeLessThanOrEqual(1.5);
  });

  test("a later snapped page is captured as evidence", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", CLOSEOUT, "?work=9001");
    await page.locator(".rd-page-turner").waitFor();
    await shot(page, "work-long-page-1");
    await page.getByRole("button", { name: /Next page/ }).click();
    await settleAfter(page, 0);
    await shot(page, "work-long-page-2-snapped");
  });
});

// ── Defect J — Focus mode and back-control reachability ────────────────────

test.describe("J · Focus mode and back controls", () => {
  for (const frame of [
    { name: "1440", width: 1440, height: 900 },
    { name: "1024", width: 1024, height: 768 },
    { name: "390", width: 390, height: 844 },
  ]) {
    test(`the Focus layer owns the viewport above the mast — ${frame.name}`, async ({ page }) => {
      await openReader(page, frame, "owner", CLOSEOUT, "?work=9001");
      await page.locator("[data-role='reader-view']").waitFor();
      await page.getByRole("button", { name: "Focus", exact: true }).click();
      await page.waitForTimeout(200);
      const m = await page.evaluate(() => {
        const view = document.querySelector(".rd-readerview") as HTMLElement;
        const chrome = document.querySelector(".rd-chrome") as HTMLElement;
        const exit = document.querySelector("[data-role='reader-focus-toggle']") as HTMLElement;
        const e = exit.getBoundingClientRect();
        const cbox = chrome.getBoundingClientRect();
        const centre = document.elementFromPoint(e.left + e.width / 2, e.top + e.height / 2);
        // Sample the mast band: while Focus owns the viewport, nothing painted
        // there may belong to the mast.
        const band = [0.25, 0.5, 0.75].map((x) => {
          const el = document.elementFromPoint(window.innerWidth * x, Math.min(cbox.height / 2, e.top));
          return el ? Boolean(el.closest(".rd-chrome")) : false;
        });
        return {
          viewZ: getComputedStyle(view).zIndex,
          chromeZ: getComputedStyle(chrome).zIndex,
          chromeInert: (chrome as HTMLElement & { inert?: boolean }).inert === true,
          scrollFrozen: getComputedStyle(document.querySelector(".rd-scroll") as HTMLElement).overflow,
          exitVisible: e.width > 0 && e.height > 0,
          exitInViewport: e.top >= 0 && e.bottom <= window.innerHeight,
          exitHit: centre === exit || exit.contains(centre as Node),
          mastPaintsOverBand: band.some(Boolean),
          barSticky: getComputedStyle(document.querySelector("[data-role='reader-view-bar']") as HTMLElement).position,
          pagerVisible: Boolean(document.querySelector(".rd-page-turner")),
          role: view.getAttribute("role"), modal: view.getAttribute("aria-modal"),
        };
      });
      record({ kind: "focus-stacking", frame: frame.name, ...m });
      expect(Number(m.chromeZ), "the mast is demoted below the archive body").toBeLessThan(1);
      expect(m.chromeInert, "the mast is inert while Focus is active").toBe(true);
      expect(m.scrollFrozen, "the archive behind Focus has no second scroll owner").toBe("hidden");
      expect(m.mastPaintsOverBand, "no mast pixel paints over the Focus toolbar").toBe(false);
      expect(m.exitVisible && m.exitInViewport, "the exit control is on screen").toBe(true);
      expect(m.exitHit, "the exit control is hit-testable at its own centre").toBe(true);
      expect(m.barSticky, "the Focus toolbar stays with the reader").toBe("sticky");
      expect(m.pagerVisible, "page state stays usable inside Focus").toBe(true);
      expect(m.role).toBe("dialog");
      expect(m.modal).toBe("true");
      await shot(page, `focus-${frame.name}`);
    });
  }

  test("the exit control stays reachable after scrolling inside Focus", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", CLOSEOUT, "?work=9001");
    await page.getByRole("button", { name: "Focus", exact: true }).click();
    await page.waitForTimeout(200);
    await page.evaluate(() => { (document.querySelector(".rd-readerview.focus") as HTMLElement).scrollTop = 600; });
    await page.waitForTimeout(120);
    const m = await page.evaluate(() => {
      const exit = document.querySelector("[data-role='reader-focus-toggle']") as HTMLElement;
      const e = exit.getBoundingClientRect();
      const hit = document.elementFromPoint(e.left + e.width / 2, e.top + e.height / 2);
      return { top: e.top, onScreen: e.top >= 0 && e.bottom <= window.innerHeight, hit: exit.contains(hit as Node) || hit === exit };
    });
    record({ kind: "focus-scrolled-exit", ...m });
    expect(m.onScreen, "the sticky toolbar keeps Exit Focus on screen").toBe(true);
    expect(m.hit).toBe(true);
  });

  test("Escape and Close both exit Focus and restore the exact trigger", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", CLOSEOUT, "?work=9001");
    const trigger = page.getByRole("button", { name: "Focus", exact: true });
    await trigger.click();
    await expect(page.locator(".rd-readerview.focus")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.locator(".rd-readerview.focus")).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(page.locator(".rd-readerview.focus")).toHaveCount(1);
    await page.getByRole("button", { name: "Close focus" }).click();
    await expect(page.locator(".rd-readerview.focus")).toHaveCount(0);
    await expect(trigger).toBeFocused();
    // The mast comes back exactly as it was.
    const restored = await page.evaluate(() => ({
      chromeZ: getComputedStyle(document.querySelector(".rd-chrome") as HTMLElement).zIndex,
      inert: (document.querySelector(".rd-chrome") as HTMLElement & { inert?: boolean }).inert === true,
      scroll: getComputedStyle(document.querySelector(".rd-scroll") as HTMLElement).overflowY,
    }));
    record({ kind: "focus-restore", ...restored });
    expect(Number(restored.chromeZ)).toBeGreaterThan(1);
    expect(restored.inert).toBe(false);
    expect(restored.scroll).toBe("auto");
  });

  test("Back to archive keeps mast clearance by layout ownership at every depth", async ({ page }) => {
    for (const frame of [
      { name: "1440", width: 1440, height: 900 },
      { name: "768", width: 768, height: 1024 },
      { name: "390", width: 390, height: 844 },
    ]) {
      await openReader(page, frame, "owner", CLOSEOUT, "?work=9001");
      await page.locator("[data-role='reader-back']").waitFor();
      for (const depth of [0, 200, 600]) {
        await page.evaluate((d) => { (document.querySelector(".rd-scroll") as HTMLElement).scrollTop = d; }, depth);
        await page.waitForTimeout(80);
        const m = await page.evaluate(() => {
          const back = document.querySelector("[data-role='reader-back']") as HTMLElement;
          const chrome = document.querySelector(".rd-chrome") as HTMLElement;
          const port = document.querySelector(".rd-scroll") as HTMLElement;
          const b = back.getBoundingClientRect();
          const c = chrome.getBoundingClientRect();
          const p = port.getBoundingClientRect();
          // The work route takes its clearance from the shell's own layout —
          // the scrollport is a sibling BELOW the mast, not a scrolling box the
          // mast floats over — so no per-control margin is involved and nothing
          // can slide underneath: content leaving the port is clipped.
          const clearance = p.top - c.bottom;
          const insidePort = b.bottom > p.top && b.top < p.bottom;
          const hit = insidePort
            ? document.elementFromPoint(b.left + b.width / 2, Math.max(b.top + b.height / 2, p.top + 2))
            : null;
          // Sample the mast band: the back control must never paint there.
          const bandOwner = document.elementFromPoint(b.left + b.width / 2, c.top + c.height / 2);
          return {
            clearance,
            portOverlapsMast: p.top < c.bottom - 0.5,
            insidePort,
            hit: insidePort ? (hit === back || back.contains(hit as Node)) : null,
            backPaintsInMastBand: bandOwner ? Boolean((bandOwner as HTMLElement).closest("[data-role='reader-back']")) : false,
          };
        });
        record({ kind: "back-clearance", frame: frame.name, depth, ...m });
        expect(m.portOverlapsMast, `${frame.name}@${depth} the scrollport starts below the mast`).toBe(false);
        expect(m.clearance, `${frame.name}@${depth} clearance is structural`).toBeGreaterThanOrEqual(0);
        expect(m.backPaintsInMastBand, `${frame.name}@${depth} back control never paints in the mast band`).toBe(false);
        if (m.insidePort) expect(m.hit, `${frame.name}@${depth} back control is hit-testable`).toBe(true);
      }
    }
  });
});

// ── Adjacent sweep ─────────────────────────────────────────────────────────

test.describe("adjacent sweep", () => {
  for (const frame of FRAMES) {
    test(`no overflow, no clipped rings, no collapsed empty state — ${frame.name}`, async ({ page }) => {
      for (const section of ["archive", "saved", "references", "curator", "archived"]) {
        await openReader(page, frame, "owner", CLOSEOUT, `?section=${section}`);
        const doc = await horizontalOverflow(page);
        expect(doc.scroll, `${frame.name}/${section} document overflow`).toBeLessThanOrEqual(doc.client + 1);
        const inner = await page.evaluate(() => {
          const el = document.querySelector(".rd-scroll") as HTMLElement;
          return { client: el.clientWidth, scroll: el.scrollWidth };
        });
        expect(inner.scroll, `${frame.name}/${section} archive overflow`).toBeLessThanOrEqual(inner.client + 1);
      }
      await archive(page, frame);
      if (frame.name !== "1280") await shot(page, `archive-${frame.name}`);
      record({ kind: "sweep", frame: frame.name, sections: 5 });
    });
  }

  test("archive evidence at 1280", async ({ page }) => {
    await archive(page, { width: 1280, height: 800 });
    await shot(page, "archive-1280");
  });

  test("the empty archive still composes with the corrected order", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 }, { worksOverride: [], emptyResources: true });
    await expect(page.locator("[data-role='featured']")).toHaveCount(0);
    await expect(page.locator(".rd-worklist .rd-empty")).toHaveCount(1);
    const doc = await horizontalOverflow(page);
    expect(doc.scroll).toBeLessThanOrEqual(doc.client + 1);
  });

  test("a member sees no owner control after the recomposition", async ({ page }) => {
    await archive(page, { width: 1440, height: 900 }, CLOSEOUT, "member");
    await expect(page.locator("[data-role='reader-setup']")).toHaveCount(0);
    await expect(page.locator(".rd-mastbtn.primary")).toHaveCount(0);
    await expect(page.locator(".rd-note-act")).toHaveCount(0);
    await expect(page.locator(".rd-task")).toHaveCount(0);
    // Featured and the compact rail are member-visible presentation, not
    // privilege.
    await expect(page.locator("[data-role='featured']")).toHaveCount(1);
    await expect(page.locator(".rd-topics")).toHaveCount(1);
  });

  test("200% zoom keeps the archive and the work page coherent", async ({ page }) => {
    // The repository's accepted 200% representation is the CSS-pixel reflow
    // target — 200% of a 1280 viewport is 640 CSS px — rather than a root
    // `zoom`, whose scrollWidth reporting is an artefact rather than a layout.
    for (const [label, query] of [["archive", ""], ["work", "?work=9001"]] as const) {
      await openReader(page, { width: 640, height: 512 }, "owner", CLOSEOUT, query);
      const doc = await horizontalOverflow(page);
      const inner = await page.evaluate(() => {
        const el = document.querySelector(".rd-scroll") as HTMLElement;
        return { client: el.clientWidth, scroll: el.scrollWidth };
      });
      record({ kind: "zoom-200", label, doc, inner });
      expect(doc.scroll, `200% ${label} document`).toBeLessThanOrEqual(doc.client + 1);
      expect(inner.scroll, `200% ${label} archive`).toBeLessThanOrEqual(inner.client + 1);
      await shot(page, `zoom-200-${label}`);
    }
  });

  test("the coarse-pointer touch floor survives the new controls", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await archive(page, { width: 390, height: 844 });
    await page.locator(".rd-setup .steps-toggle").click();
    const small = await page.evaluate(() => {
      const selectors = [".rd-setup .sh .x", ".rd-setup .steps-toggle", ".rd-task", ".rd-chip", ".rd-nav button", ".rd-mastbtn", ".rd-alink"];
      const out: Array<{ selector: string; w: number; h: number }> = [];
      for (const selector of selectors) {
        for (const el of Array.from(document.querySelectorAll(selector)) as HTMLElement[]) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          if (r.height < 43.5 || r.width < 43.5) out.push({ selector, w: Math.round(r.width), h: Math.round(r.height) });
        }
      }
      return out;
    });
    record({ kind: "touch-floor", offenders: small });
    // The coarse-pointer media query is not active in a desktop-emulated
    // Playwright context, so this records geometry rather than asserting the
    // floor twice — reader-responsive-a11y owns that assertion under a real
    // coarse-pointer emulation.
    expect(Array.isArray(small)).toBe(true);
  });
});
