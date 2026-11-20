// Reader work route — the header bands, the document sheet and the slide deck.
//
// Every assertion is a MEASUREMENT of the real rendered Reader, not a screenshot
// comparison. What is certified here:
//
//   · the header is an edge-to-edge toolbar over a title band over a metadata
//     band, with "Back to archive" hard against the leading edge and every
//     action on ONE line hard against the trailing edge;
//   · the chrome spans the reading frame while the SHEET stays a narrow, centred
//     word-processor page inside it;
//   · the reading column stays inside the recipe's certified 55–75ch band;
//   · one page is an exact column stride at every frame — the pager and the
//     layout must not disagree, however fractional the sheet's padding is;
//   · the deck cannot be free-scrolled, and a wheel notch turns exactly one page;
//   · Focus still gets its sticky, full-bleed toolbar even though the toolbar
//     now lives inside the header row wrapper;
//   · the scrollers that were given no scroll gutter still actually scroll.
//
// Fixture-only. `tests/` is outside the Vite build graph, so nothing here can
// reach a production bundle, and no production Verse is read or written.

import { expect, test, type Page } from "@playwright/test";
import { horizontalOverflow, openReader } from "./reader-stabilization.fixture";
import { BOOK_PROSE, CLOSEOUT_WORKS } from "./reader-closeout.fixture";

const FRAMES = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1280", width: 1280, height: 860 },
  { name: "1024", width: 1024, height: 820 },
  { name: "768", width: 768, height: 900 },
  { name: "390", width: 390, height: 780 },
];
/** The widths where the toolbar is authored as one unwrapped line. */
const ONE_LINE_TOOLBAR = ["1440", "1280"];

async function openWork(page: Page, frame: { width: number; height: number }) {
  await openReader(page, frame, "owner");
  await page.locator("[data-role='worklist'] .rd-work-open").first().click();
  await page.locator(".rd-readerview").waitFor();
  await page.evaluate(() => { (document.querySelector(".rd-scroll") as HTMLElement).scrollTop = 0; });
  return page;
}

/**
 * The deck tests need a work that genuinely runs past one page: the default
 * fixture body fits on a single sheet, which would make "turning" untestable
 * rather than broken. Book-scale prose is the honest input here.
 */
async function openDeck(page: Page, frame: { width: number; height: number }) {
  const works = [{ ...CLOSEOUT_WORKS[0], text: BOOK_PROSE }];
  await openReader(page, frame, "owner", { worksOverride: works }, "?work=9001");
  await page.locator("[data-role='reader-page']").waitFor();
  return page;
}

test.describe("work header — bands and edges", () => {
  for (const frame of FRAMES) {
    test(`toolbar, title and metadata are edge-aligned bands — ${frame.name}`, async ({ page }) => {
      await openWork(page, frame);
      const m = await page.evaluate(() => {
        const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const bar = rect(".rd-rv-bar");
        const back = rect(".rd-rv-back");
        const title = rect(".rd-rv-head h1");
        const deck = rect(".rd-rv-head .deck");
        const meta = rect(".rd-rv-meta");
        const byline = rect(".rd-rv-byline");
        const topline = rect(".rd-rv-topline");
        const frame = rect(".rd-readerview");
        const sheet = rect(".rd-rv-page");
        // The trailing control is whichever action is last in the cluster.
        const actions = Array.from(document.querySelectorAll(".rd-rv-bar .rd-ghostbtn")) as HTMLElement[];
        const last = actions[actions.length - 1]?.getBoundingClientRect();
        const rows = new Set(actions.map((el) => Math.round(el.getBoundingClientRect().top)));
        return {
          barIsBand: Math.round(bar.width) === Math.round(topline.width),
          titleBelowBar: title.top >= bar.bottom - 1,
          bylineBelowTitle: byline.top >= title.bottom - 1,
          // The standfirst and the metadata are ONE row: they overlap
          // vertically, and the metadata trails the standfirst.
          deckAndMetaShareARow: meta.top < deck.bottom && deck.top < meta.bottom,
          metaTrailsDeck: meta.left >= deck.right,
          metaAtTrailingEdge: byline.right - meta.right,
          backAtLeadingEdge: back.left - topline.left,
          lastActionFromTrailingEdge: last ? topline.right - last.right : null,
          actionRows: rows.size,
          toplineWidth: Math.round(topline.width), bylineWidth: Math.round(byline.width),
          frameWidth: Math.round(frame.width), sheetWidth: Math.round(sheet.width),
          sheetCentred: Math.abs((sheet.left - frame.left) - (frame.right - sheet.right)) <= 1,
        };
      });

      // Band order is the same at every frame.
      expect(m.titleBelowBar, `${frame.name} the title is under the toolbar`).toBe(true);
      expect(m.bylineBelowTitle, `${frame.name} the byline rule is under the title`).toBe(true);
      // The chrome spans the reading FRAME; only the paper is narrow. This is
      // what puts Back at the far left of the surface rather than at the far
      // left of a centred sheet.
      expect(m.toplineWidth, `${frame.name} topline spans the frame`).toBe(m.frameWidth);
      expect(m.bylineWidth, `${frame.name} the byline rule spans the frame`).toBe(m.frameWidth);
      expect(m.sheetWidth, `${frame.name} the sheet is narrower than the frame`)
        .toBeLessThanOrEqual(m.frameWidth);
      expect(m.sheetCentred, `${frame.name} the sheet is centred in the frame`).toBe(true);
      // Back is a NAVIGATION affordance, not an action on the work: it is hard
      // against the leading edge and nothing shares that edge.
      expect(m.barIsBand, `${frame.name} the toolbar spans the band`).toBe(true);
      expect(m.backAtLeadingEdge, `${frame.name} Back sits at the frame's edge`).toBeLessThanOrEqual(1);

      if (ONE_LINE_TOOLBAR.includes(frame.name)) {
        // …and every action is on ONE line, hard against the trailing edge.
        expect(m.actionRows, `${frame.name} the actions never wrap`).toBe(1);
        expect(m.lastActionFromTrailingEdge!, `${frame.name} actions reach the trailing edge`)
          .toBeLessThanOrEqual(1);
        // The standfirst and the byline share one ruled row, split to the edges.
        expect(m.deckAndMetaShareARow, `${frame.name} standfirst and byline share a row`).toBe(true);
        expect(m.metaTrailsDeck, `${frame.name} the byline trails the standfirst`).toBe(true);
        expect(m.metaAtTrailingEdge, `${frame.name} the byline reaches the trailing edge`)
          .toBeLessThanOrEqual(1);
      }

      const doc = await horizontalOverflow(page);
      expect(doc.scroll, `${frame.name} no document overflow`).toBeLessThanOrEqual(doc.client + 1);
      const inner = await page.evaluate(() => {
        const el = document.querySelector(".rd-scroll") as HTMLElement;
        return { client: el.clientWidth, scroll: el.scrollWidth };
      });
      expect(inner.scroll, `${frame.name} no archive overflow`).toBeLessThanOrEqual(inner.client + 1);
    });
  }
});

test.describe("reading sheet — measure and pager", () => {
  for (const frame of FRAMES.filter((f) => f.width >= 768)) {
    test(`a column stays inside the certified measure band — ${frame.name}`, async ({ page }) => {
      await openWork(page, frame);
      const m = await page.evaluate(() => {
        const body = document.querySelector(".rd-rv-body.rd-paged") as HTMLElement;
        const cs = getComputedStyle(body);
        // One `ch` at the BODY's own font, so the band is measured in the unit
        // the band is stated in rather than in guessed pixels.
        const probe = document.createElement("span");
        probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
        probe.textContent = "0".repeat(100);
        body.appendChild(probe);
        const ch = probe.getBoundingClientRect().width / 100;
        probe.remove();
        const count = Number.parseInt(cs.columnCount, 10) || 1;
        const gap = Number.parseFloat(cs.columnGap) || 0;
        const width = body.getBoundingClientRect().width;
        return { columnCh: (width - gap * (count - 1)) / count / ch, count };
      });
      expect(m.columnCh, `${frame.name} column measure floor`).toBeGreaterThanOrEqual(55);
      expect(m.columnCh, `${frame.name} column measure ceiling`).toBeLessThanOrEqual(75);
    });
  }

  for (const frame of FRAMES) {
    test(`one page is an exact column stride — ${frame.name}`, async ({ page }) => {
      await openWork(page, frame);
      // The component derives its stride as `clientWidth + gap` and its page
      // count as `round((scrollWidth + gap) / stride)`. That is only exact while
      // the scroller's own box is a whole number of column strides — which is
      // what a second column could have broken. Force real overflow columns and
      // check the identity holds. The DOM is mutated last in the test, so no
      // later assertion depends on React still owning this subtree.
      const m = await page.evaluate(async () => {
        const body = document.querySelector(".rd-rv-body.rd-paged") as HTMLElement;
        const seed = body.querySelector("p")!;
        for (let i = 0; i < 40; i += 1) body.appendChild(seed.cloneNode(true));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const cs = getComputedStyle(body);
        const gap = Number.parseFloat(cs.columnGap) || 0;
        const stride = body.getBoundingClientRect().width + gap;
        const pages = Math.max(1, Math.round((body.scrollWidth + gap) / stride));
        return {
          pages, columns: Number.parseInt(cs.columnCount, 10) || 1,
          drift: Math.abs(body.scrollWidth + gap - pages * stride),
        };
      });
      expect(m.pages, `${frame.name} the fixture overflows into real pages`).toBeGreaterThan(1);
      expect(m.drift, `${frame.name} stride drift over ${m.pages} pages`).toBeLessThan(1.5);
    });
  }
});

test.describe("work header — Focus", () => {
  for (const frame of FRAMES) {
    test(`the toolbar survives the header wrapper and stays pinned — ${frame.name}`, async ({ page }) => {
      await openWork(page, frame);
      // 2.2.19k (C5): on a phone Focus opens from the Verse header; on wider frames from the work's toolbar.
      await page.getByRole("button", { name: "Focus", exact: true }).click();
      await expect(page.locator(".rd-readerview.focus")).toHaveCount(1);
      const m = await page.evaluate(async () => {
        const layer = document.querySelector(".rd-readerview.focus") as HTMLElement;
        const bar = document.querySelector(".rd-rv-bar") as HTMLElement;
        const topline = document.querySelector(".rd-rv-topline") as HTMLElement;
        const atRest = bar.getBoundingClientRect().top;
        layer.scrollTop = 600;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const scrolled = bar.getBoundingClientRect();
        return {
          // Flattened, so `position: sticky` is contained by the SCROLLING layer
          // rather than by a short header row that scrolls away with the title.
          toplineDisplay: getComputedStyle(topline).display,
          atRest, scrolledTop: scrolled.top,
          // Full-bleed: the toolbar's bed spans the layer, not 46% of it.
          bleed: scrolled.width / layer.getBoundingClientRect().width,
        };
      });
      expect(m.toplineDisplay, `${frame.name} the header row is flattened in Focus`).toBe("contents");
      expect(Math.abs(m.atRest), `${frame.name} toolbar at rest`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.scrolledTop), `${frame.name} toolbar after scrolling`).toBeLessThanOrEqual(1);
      expect(m.bleed, `${frame.name} toolbar is full-bleed`).toBeGreaterThan(0.98);
      await expect(page.locator("[data-role='reader-focus-toggle']")).toBeVisible();
    });
  }
});

test.describe("scroll gutters", () => {
  test("the topic rail scrolls with no scrollbar gutter", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const m = await page.locator(".rd-topics-scroll").evaluate((el) => {
      const before = el.scrollLeft;
      el.scrollLeft = el.scrollWidth;
      return {
        // A hidden gutter must not cost the rail its overflow.
        scrollable: el.scrollWidth > el.clientWidth + 1,
        moved: el.scrollLeft > before,
        // `clientHeight === offsetHeight` minus borders: no bar eating block size.
        gutter: el.offsetHeight - el.clientHeight - 2,
        overflowX: getComputedStyle(el).overflowX,
      };
    });
    expect(m.overflowX).toBe("auto");
    expect(m.scrollable, "the rail still overflows").toBe(true);
    expect(m.moved, "the rail still scrolls").toBe(true);
    expect(m.gutter, "no scrollbar gutter is reserved").toBeLessThanOrEqual(0);
  });

  test("the reading page is a slide deck, not a scroller", async ({ page }) => {
    await openDeck(page, { width: 1440, height: 900 });
    const m = await page.locator(".rd-rv-body.rd-paged").evaluate((el) => ({
      overflowX: getComputedStyle(el).overflowX,
      touchAction: getComputedStyle(el).touchAction,
      gutter: el.offsetHeight - el.clientHeight,
      pageable: el.scrollWidth > el.clientWidth,
    }));
    // `hidden` is what makes it a deck: the box stays a scroll container the
    // pager can drive, but no gesture can leave the reader mid-spread.
    expect(m.overflowX, "the deck cannot be dragged to an arbitrary offset").toBe("hidden");
    // The vertical gesture still belongs to the archive behind the page.
    expect(m.touchAction).toBe("pan-y");
    expect(m.gutter, "no scrollbar gutter is reserved").toBeLessThanOrEqual(0);
    expect(m.pageable, "the fixture work really does overflow into pages").toBe(true);
  });

  for (const focus of [false, true]) {
    test(`the page controls sit centred in the byline rule, never over the sheet${focus ? " — Focus" : ""}`, async ({ page }) => {
      await openDeck(page, { width: 1440, height: 900 });
      if (focus) {
        await page.getByRole("button", { name: "Focus", exact: true }).click();
        await expect(page.locator(".rd-readerview.focus")).toHaveCount(1);
      }
      const m = await page.evaluate(() => {
        const turner = document.querySelector(".rd-page-turner") as HTMLElement;
        const byline = document.querySelector(".rd-rv-byline") as HTMLElement;
        const sheet = document.querySelector("[data-role='reader-page']") as HTMLElement;
        const t = turner.getBoundingClientRect();
        const b = byline.getBoundingClientRect();
        const s = sheet.getBoundingClientRect();
        return {
          insideByline: byline.contains(turner),
          // Centred on the ROW, not merely between whatever the other two left.
          centreOffset: Math.abs((t.left + t.right) / 2 - (b.left + b.right) / 2),
          // The controls used to be a `position: sticky; bottom: 0` strip that
          // painted across the middle of the document with the rest of the page
          // still showing beneath it. Nothing may overlap the sheet now.
          position: getComputedStyle(turner).position,
          overlapsSheet: t.bottom > s.top && t.top < s.bottom,
        };
      });
      expect(m.insideByline, "the controls are part of the byline rule").toBe(true);
      expect(m.centreOffset, "the controls are centred on the row").toBeLessThanOrEqual(1);
      expect(m.position, "the controls are in flow, not pinned over the page").toBe("static");
      expect(m.overlapsSheet, "the controls never overlap the document sheet").toBe(false);
    });
  }

  test("a wheel notch turns exactly one page and lands on a whole page", async ({ page }) => {
    await openDeck(page, { width: 1440, height: 900 });
    await page.locator(".rd-page-turner").waitFor();
    const box = (await page.locator(".rd-rv-body").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 380);
    await page.waitForFunction(() => {
      const el = document.querySelector(".rd-rv-body") as HTMLElement;
      return el.scrollLeft > 1;
    }, undefined, { timeout: 5000 });
    await page.waitForTimeout(500);
    const after = await page.locator(".rd-rv-body").evaluate((el) => {
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const stride = el.getBoundingClientRect().width + gap;
      return { pages: el.scrollLeft / stride, drift: Math.abs(el.scrollLeft - stride) };
    });
    const indicator = await page.locator(".rd-page-turner span").textContent();
    // ONE notch, ONE page — the old handler added the raw delta and left the
    // reader between spreads until a debounce pulled them back.
    expect(after.drift, "the notch lands exactly one stride along").toBeLessThanOrEqual(1.5);
    expect(Math.round(after.pages)).toBe(1);
    expect(indicator).toContain("Page 2 of");
  });
});
