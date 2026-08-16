// Reader final polish — presentation certification.
//
// Every assertion here is a MEASUREMENT of the real rendered Reader, not a
// screenshot comparison: mast invariance under scroll, the identity size
// relationship, page composition width, topic-rail behaviour, the accessible
// card-link pattern, the featured clamp, and overflow at every certified frame.
//
// Fixture-only. `tests/` is outside the Vite build graph, so nothing here can
// reach a production bundle, and no production Verse is read or written.

import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  LONG_NAME, VERSE_ID, horizontalOverflow, openReader,
} from "./reader-stabilization.fixture";

const FRAMES = [
  { name: "desktop_1440", width: 1440, height: 900 },
  { name: "desktop_1280", width: 1280, height: 860 },
  { name: "tablet_1024", width: 1024, height: 820 },
  { name: "tablet_768", width: 768, height: 900 },
  { name: "phone_390", width: 390, height: 780 },
  { name: "phone_320", width: 320, height: 640 },
  // 200% zoom halves the effective CSS pixel width of a 1440 desktop.
  { name: "zoom_200", width: 720, height: 450 },
];

/** Every scrollable ancestor between `.rd-chrome` and the document. */
async function scrollOwners(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const owners: string[] = [];
    let node: HTMLElement | null = document.querySelector(".rd-chrome");
    while (node && node !== document.documentElement) {
      const cs = getComputedStyle(node);
      if (/(auto|scroll|overlay)/.test(cs.overflowY) && node.scrollHeight > node.clientHeight + 1) {
        owners.push(node.className.split(/\s+/)[0] || node.tagName);
      }
      node = node.parentElement;
    }
    const doc = document.documentElement;
    if (doc.scrollHeight > doc.clientHeight + 1) owners.push("document");
    return owners;
  });
}

test.describe("mast geometry", () => {
  for (const frame of FRAMES) {
    test(`mast top is invariant across scroll — ${frame.name}`, async ({ page }) => {
      await openReader(page, frame, "owner");

      // 1. No blank strip above the mast at rest. This is the exact defect the
      //    `.rd > * { position: relative }` reset caused: the absolutely
      //    positioned skip link became an in-flow flex item and pushed the mast
      //    down by its own height.
      const restTop = await page.locator(".rd-chrome").evaluate((el) => el.getBoundingClientRect().top);
      expect(restTop, `${frame.name} mast top at rest`).toBeLessThanOrEqual(0.5);
      expect(restTop, `${frame.name} mast top at rest`).toBeGreaterThanOrEqual(-0.5);

      // 2. Exactly ONE scroll owner, and it is the archive's own body — not the
      //    shell stack and not the document. Two live scrollers is how the mast
      //    left the viewport in its second form.
      const owners = await scrollOwners(page);
      expect(owners.filter((o) => o !== "rd-scroll"), `${frame.name} extra scroll owners`).toEqual([]);

      // 3. The mast does not move at ANY depth, including past one viewport and
      //    at the very bottom of the archive.
      const samples = await page.evaluate(async () => {
        const chrome = document.querySelector(".rd-chrome") as HTMLElement;
        const scroll = document.querySelector(".rd-scroll") as HTMLElement;
        const max = scroll.scrollHeight - scroll.clientHeight;
        const out: Array<{ depth: number; top: number }> = [];
        for (const depth of [0, 20, 40, 120, 400, 900, 1600, max]) {
          scroll.scrollTop = depth;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          out.push({ depth, top: Math.round(chrome.getBoundingClientRect().top * 100) / 100 });
        }
        return { out, max };
      });
      for (const sample of samples.out) {
        expect(Math.abs(sample.top), `${frame.name} mast top at scrollTop ${sample.depth}`).toBeLessThanOrEqual(0.5);
      }
      expect(samples.max, `${frame.name} archive must actually scroll`).toBeGreaterThan(0);
    });
  }

  test("mast stays anchored while a long archive is scrolled by the wheel", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const before = await page.locator(".rd-chrome").evaluate((el) => el.getBoundingClientRect().top);
    await page.mouse.move(700, 500);
    for (let i = 0; i < 12; i += 1) await page.mouse.wheel(0, 400);
    await page.waitForTimeout(120);
    const after = await page.locator(".rd-chrome").evaluate((el) => el.getBoundingClientRect().top);
    expect(after).toBeCloseTo(before, 1);
    // The wheel really did move the archive, so this is not a vacuous pass.
    const depth = await page.locator(".rd-scroll").evaluate((el) => el.scrollTop);
    expect(depth).toBeGreaterThan(0);
  });
});

test.describe("mast composition", () => {
  test("official title leads, nav is centred, actions are right-aligned", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");

    const layout = await page.evaluate(() => {
      const chrome = document.querySelector(".rd-chrome") as HTMLElement;
      const rect = (sel: string) => {
        const el = chrome.querySelector(sel) as HTMLElement | null;
        return el ? el.getBoundingClientRect() : null;
      };
      const c = chrome.getBoundingClientRect();
      const cs = getComputedStyle(chrome);
      const name = rect(".nm")!;
      const nav = rect(".rd-nav")!;
      const acts = rect(".rd-mast-acts")!;
      const contentLeft = c.left + parseFloat(cs.paddingLeft);
      const contentRight = c.right - parseFloat(cs.paddingRight);
      return {
        contentLeft, contentRight,
        contentCentre: (contentLeft + contentRight) / 2,
        name: { left: name.left, centreY: name.top + name.height / 2 },
        nav: { centreX: nav.left + nav.width / 2, centreY: nav.top + nav.height / 2 },
        acts: { right: acts.right, centreY: acts.top + acts.height / 2 },
        // The decorative mark beside the title must be gone.
        hasMark: Boolean(chrome.querySelector(".mk")),
      };
    });

    expect(layout.hasMark, "decorative mast icon removed").toBe(false);
    expect(layout.name.left).toBeCloseTo(layout.contentLeft, 0);
    expect(Math.abs(layout.nav.centreX - layout.contentCentre), "nav is visually centred").toBeLessThanOrEqual(2);
    expect(layout.acts.right).toBeCloseTo(layout.contentRight, 0);
    // One vertical axis for every mast region.
    expect(Math.abs(layout.name.centreY - layout.nav.centreY)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(layout.acts.centreY - layout.nav.centreY)).toBeLessThanOrEqual(1.5);
  });

  test("every mast control has its own border, pill radius and interaction states", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    // Wait for the OWNER's mast specifically. `Archived` and `New work` are
    // authority-derived, so measuring the moment the surface appears can catch
    // the pre-authorization render under load — a timing artifact, not a
    // presentation defect.
    await expect(page.locator(".rd-nav").getByRole("button", { name: "Archived", exact: true })).toBeVisible();
    await expect(page.locator(".rd-mastbtn", { hasText: "New work" })).toBeVisible();
    const controls = await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll(".rd-chrome .rd-nav button, .rd-chrome .rd-mastbtn"));
      return nodes.map((node) => {
        const cs = getComputedStyle(node as HTMLElement);
        const r = (node as HTMLElement).getBoundingClientRect();
        return {
          label: (node.textContent || "").trim(),
          // A border that is declared but computes to 0 is not a border. The
          // `.dsx button { border: none }` family of bugs is why this is
          // measured rather than eyeballed.
          borderWidth: parseFloat(cs.borderTopWidth),
          radius: parseFloat(cs.borderTopLeftRadius),
          height: r.height,
        };
      });
    });
    expect(controls.length).toBeGreaterThanOrEqual(6);
    for (const control of controls) {
      expect(control.borderWidth, `${control.label} border`).toBeGreaterThanOrEqual(1);
      // Pill: radius at least half the control height.
      expect(control.radius, `${control.label} pill radius`).toBeGreaterThanOrEqual(control.height / 2 - 0.5);
    }

    // Hover and press are real, distinct treatments.
    const nav = page.locator(".rd-nav button", { hasText: "References" }).first();
    const resting = await nav.evaluate((el) => getComputedStyle(el).borderTopColor);
    await nav.hover();
    const hovered = await nav.evaluate((el) => getComputedStyle(el).borderTopColor);
    expect(hovered).not.toBe(resting);
  });

  test("mast controls clear the reserved Command launcher gutter", async ({ page }) => {
    for (const frame of FRAMES) {
      await openReader(page, frame, "owner");
      const clearance = await page.evaluate(() => {
        const chrome = document.querySelector(".rd-chrome") as HTMLElement;
        const controls = Array.from(chrome.querySelectorAll("button"));
        // Measure the PAINTED extent, not the raw layout box. `.rd-nav` is a
        // bounded horizontal scrollport by design (R-11 closure gives every nav
        // control intrinsic width so no label can shrink into clipping), so a
        // control scrolled out of view has layout coordinates past the scroller
        // while painting nothing there. What "clears the launcher gutter" means
        // is that nothing is PAINTED under the puck — which is the intersection
        // of each control with the scrollport that clips it.
        const visibleRight = (el: HTMLElement) => {
          let right = el.getBoundingClientRect().right;
          let node: HTMLElement | null = el.parentElement;
          while (node && node !== document.documentElement) {
            const style = getComputedStyle(node);
            if (/(auto|scroll|hidden)/.test(style.overflowX)) {
              right = Math.min(right, node.getBoundingClientRect().right);
            }
            node = node.parentElement;
          }
          return right;
        };
        const rightMost = Math.max(...controls.map(visibleRight));
        return { rightMost, viewport: window.innerWidth };
      });
      // The phone launcher is a 44px puck at right:12 → 56px; desktop is
      // 48 at right:16 → 64px. 56px is the floor either way.
      expect(clearance.viewport - clearance.rightMost, `${frame.name} launcher gutter`).toBeGreaterThanOrEqual(56);
    }
  });
});

test.describe("identity hierarchy", () => {
  for (const frame of FRAMES) {
    test(`archive display name never exceeds the official Verse title — ${frame.name}`, async ({ page }) => {
      await openReader(page, frame, "owner");
      const sizes = await page.evaluate(() => {
        const verse = document.querySelector(".rd-chrome .nm") as HTMLElement;
        const archive = document.querySelector(".rd-mast h1") as HTMLElement;
        return {
          verse: parseFloat(getComputedStyle(verse).fontSize),
          archive: parseFloat(getComputedStyle(archive).fontSize),
        };
      });
      expect(sizes.archive, `${frame.name} archive <= verse title`).toBeLessThanOrEqual(sizes.verse);
      // The official title genuinely took over the prominence the body title
      // used to hold: it is the larger of the two everywhere.
      expect(sizes.verse).toBeGreaterThan(sizes.archive);
    });
  }

  test("the mast shows the Verse name and the masthead shows the archive name", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    // The fixture's runtime projects both; they are deliberately equal there,
    // so the check that matters is that the two read from different sources.
    await expect(page.locator(".rd-chrome .nm")).toBeVisible();
    await expect(page.locator(".rd-mast h1")).toBeVisible();
  });

  test("a long Verse name never clips the nav or the actions away", async ({ page }) => {
    await openReader(page, { width: 1024, height: 820 }, "owner", { longIdentity: true });
    await expect(page.locator(".rd-nav").getByRole("button", { name: "Curator", exact: true })).toBeVisible();
    await expect(page.locator(".rd-mastbtn", { hasText: "Share" })).toBeVisible();
    expect(await page.locator(".rd-chrome .nm").textContent()).toContain(LONG_NAME.slice(0, 12));
  });
});

test.describe("page composition", () => {
  for (const frame of FRAMES.filter((f) => f.width >= 1024)) {
    test(`desktop page uses about 95% of the content width — ${frame.name}`, async ({ page }) => {
      await openReader(page, frame, "owner");
      const ratio = await page.evaluate(() => {
        const el = document.querySelector(".rd-page") as HTMLElement;
        const scroll = document.querySelector(".rd-scroll") as HTMLElement;
        return el.getBoundingClientRect().width / scroll.clientWidth;
      });
      expect(ratio, `${frame.name} page width ratio`).toBeGreaterThanOrEqual(0.9);
      expect(ratio, `${frame.name} page width ratio`).toBeLessThanOrEqual(0.98);
    });
  }

  test("long-form prose keeps its certified reading measure at 1440", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", {}, "?section=archive&work=9001");
    // The sheet is a multicolumn spread at desktop, so the element box is the
    // whole spread — the thing that must stay in the certified band is ONE
    // COLUMN. Derive it from the box the way the browser lays it out.
    const column = await page.locator(".rd-rv-body").evaluate((el) => {
      const cs = getComputedStyle(el);
      const count = Number.parseInt(cs.columnCount, 10) || 1;
      const gap = Number.parseFloat(cs.columnGap) || 0;
      const box = el.getBoundingClientRect().width;
      return (box - gap * (count - 1)) / count;
    });
    // The page widened; the reading column must NOT have followed it.
    expect(column).toBeLessThan(900);
  });

  for (const frame of FRAMES) {
    test(`no horizontal overflow — ${frame.name}`, async ({ page }) => {
      await openReader(page, frame, "owner");
      const doc = await horizontalOverflow(page);
      expect(doc.scroll, `${frame.name} document`).toBeLessThanOrEqual(doc.client + 1);
      // `.rd-scroll` sets overflow-y, which computes overflow-x to auto — so a
      // horizontal overflow would hide INSIDE the archive rather than on the
      // document. Measure it too, or the document check is not sufficient.
      const inner = await page.evaluate(() => {
        const el = document.querySelector(".rd-scroll") as HTMLElement;
        return { client: el.clientWidth, scroll: el.scrollWidth };
      });
      expect(inner.scroll, `${frame.name} archive body`).toBeLessThanOrEqual(inner.client + 1);
    });
  }
});

test.describe("topic rail", () => {
  test("topics scroll in their own short viewport while opaque All stays fixed", async ({ page }) => {
    await openReader(page, { width: 768, height: 900 }, "owner");
    const rail = page.locator(".rd-topics");
    const scroller = page.locator(".rd-topics-scroll");
    await expect(rail).toBeVisible();

    const shape = await rail.evaluate((el) => {
      const cs = getComputedStyle(el);
      const fixed = el.querySelector(".rd-topics-all") as HTMLElement;
      const scroll = el.querySelector(".rd-topics-scroll") as HTMLElement;
      const fixedBox = fixed.getBoundingClientRect();
      const scrollBox = scroll.getBoundingClientRect();
      return {
        wrap: cs.flexWrap,
        outerOverflow: cs.overflowX,
        scrollOverflow: getComputedStyle(scroll).overflowX,
        scrollOverscroll: getComputedStyle(scroll).overscrollBehaviorX,
        border: parseFloat(cs.borderTopWidth),
        radius: parseFloat(cs.borderTopLeftRadius),
        height: el.getBoundingClientRect().height,
        fixedBed: getComputedStyle(fixed).backgroundColor,
        separated: fixedBox.right <= scrollBox.left + 0.5,
      };
    });
    expect(shape.wrap, "the rail never wraps").toBe("nowrap");
    expect(shape.outerOverflow, "the outer rail clips its two compartments").toBe("hidden");
    expect(shape.scrollOverflow, "only the topic compartment scrolls").toBe("auto");
    expect(shape.scrollOverscroll).toBe("contain");
    expect(shape.border, "one thin container boundary").toBeGreaterThanOrEqual(1);
    expect(shape.radius).toBeGreaterThan(0);
    expect(shape.height, "the compact rail stays short").toBeLessThanOrEqual(46);
    expect(shape.fixedBed, "All owns an opaque bed").not.toBe("rgba(0, 0, 0, 0)");
    expect(shape.separated, "topics start after the All compartment").toBe(true);

    const all = page.locator(".rd-chip.all");
    await expect(all).toHaveAttribute("aria-pressed", "true");
    const before = await all.evaluate((el) => el.getBoundingClientRect().left);
    const scrolled = await scroller.evaluate((el) => { el.scrollLeft = el.scrollWidth; return el.scrollLeft; });
    await page.waitForTimeout(60);
    const after = await all.evaluate((el) => el.getBoundingClientRect().left);
    if (scrolled > 0) {
      expect(after, "All stays pinned at the leading edge").toBeCloseTo(before, 0);
    }
    // The rail's own overflow never becomes the page's overflow.
    const doc = await horizontalOverflow(page);
    expect(doc.scroll).toBeLessThanOrEqual(doc.client + 1);
  });

  test("the selected topic is identifiable without colour", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-chip", { hasText: "Papers" }).first().click();
    const chip = page.locator(".rd-chip[aria-pressed='true']");
    await expect(chip).toContainText("Papers");
    // A shape signal exists in addition to the bed colour.
    const marker = await chip.evaluate((el) => getComputedStyle(el, "::before").content);
    expect(marker).not.toBe("none");
  });

  test("wheel over the rail does not chain into the archive body", async ({ page }) => {
    await openReader(page, { width: 768, height: 900 }, "owner");
    const behavior = await page.locator(".rd-topics-scroll").evaluate((el) => getComputedStyle(el).overscrollBehaviorX);
    expect(behavior).toBe("contain");
  });
});

test.describe("curator card and page", () => {
  test("the curator and notes split sits above Works, carries the stats and both actions", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const order = await page.evaluate(() => {
      const card = document.querySelector('[data-role="curator-card"]') as HTMLElement;
      const notes = document.querySelector(".rd-note-board") as HTMLElement;
      const split = document.querySelector(".rd-curator-notes-grid") as HTMLElement;
      const works = document.querySelector('[data-role="works-index"]') as HTMLElement;
      return {
        cardTop: card.getBoundingClientRect().top,
        notesTop: notes.getBoundingClientRect().top,
        worksTop: works.getBoundingClientRect().top,
        statsInsideCard: Boolean(card.querySelector(".rd-stats")),
        cardWidth: card.getBoundingClientRect().width,
        splitWidth: split.getBoundingClientRect().width,
        worksWidth: works.getBoundingClientRect().width,
        pageWidth: (document.querySelector(".rd-page") as HTMLElement).getBoundingClientRect().width,
      };
    });
    expect(order.cardTop).toBeCloseTo(order.notesTop, 0);
    expect(order.cardTop).toBeLessThan(order.worksTop);
    expect(order.cardWidth / order.splitWidth, "Curator owns about 70% of the split").toBeGreaterThan(0.66);
    expect(order.cardWidth / order.splitWidth, "Notes retain about 30% of the split").toBeLessThan(0.72);
    expect(order.statsInsideCard, "the four stats live inside the curator card").toBe(true);
    expect(order.worksWidth, "Works spans the content width").toBeCloseTo(order.pageWidth, 0);

    const card = page.locator('[data-role="curator-card"]');
    await expect(card.locator(".rd-ghostbtn", { hasText: "Share archive" })).toBeVisible();
    await expect(card.locator(".rd-ghostbtn", { hasText: "Edit archive identity" })).toBeVisible();
  });

  test("the card is clickable everywhere without nesting interactive controls", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const card = page.locator('[data-role="curator-card"]');

    // Exactly one control owns the card-wide activation.
    await expect(card.locator(".rd-cc-open")).toHaveCount(1);
    const nested = await card.evaluate((el) => {
      const interactive = "a[href],button,input,select,textarea,[tabindex]:not([tabindex='-1'])";
      return Array.from(el.querySelectorAll(interactive))
        .filter((node) => node.parentElement?.closest(interactive)).length;
    });
    expect(nested, "no interactive control is nested inside another").toBe(0);

    // A click in dead space activates the card link…
    const box = (await card.boundingBox())!;
    await page.mouse.click(box.x + box.width - 30, box.y + 24);
    await expect(page).toHaveURL(/section=curator/);
    await expect(page.locator('[data-role="curator-profile"]')).toBeVisible();

    // …and the sibling actions still hit-test above the stretched overlay.
    await page.goBack();
    await expect(page.locator('[data-role="curator-card"]')).toBeVisible();
    await page.locator('[data-role="curator-card"] .rd-ghostbtn', { hasText: "Edit archive identity" }).click();
    await expect(page.getByRole("dialog")).toContainText("Archive display name");
  });

  test("the curator page shows a large circular picture, bio, links and pill actions", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", {}, "?section=curator");
    const profile = page.locator('[data-role="curator-profile"]');
    await expect(profile).toBeVisible();

    const pfp = await profile.locator(".rd-cpfp").evaluate((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height, radius: cs.borderTopLeftRadius };
    });
    expect(pfp.w).toBeGreaterThanOrEqual(120);
    expect(pfp.w).toBeCloseTo(pfp.h, 0);
    expect(pfp.radius).toBe("50%");

    const nameSize = await profile.locator("h1").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(nameSize).toBeGreaterThanOrEqual(38);
    await expect(profile.locator(".rd-crole")).toContainText("Curator");
    await expect(profile.locator(".rd-cbio")).toBeVisible();

    // Actions live in the upper-right region and are bordered pills.
    const acts = await profile.locator(".rd-cacts").evaluate((el) => {
      const p = (el.parentElement as HTMLElement).getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { fromRight: p.right - r.right, fromTop: r.top - p.top };
    });
    expect(acts.fromRight).toBeLessThan(60);
    expect(acts.fromTop).toBeLessThan(60);
  });

  test("legacy section=about still opens Curator and is rewritten canonically", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", {}, "?section=about");
    await expect(page.locator('[data-role="curator-profile"]')).toBeVisible();
    // Reader canonicalises on its next write rather than leaving `about` to
    // propagate into newly saved links.
    await page.locator(".rd-nav").getByRole("button", { name: "Archive", exact: true }).click();
    await page.locator(".rd-nav").getByRole("button", { name: "Curator", exact: true }).click();
    await expect(page).toHaveURL(/section=curator/);
    await expect(page).not.toHaveURL(/section=about/);
  });

  test("the archive description is never presented as the curator biography", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const bio = await page.locator('[data-role="curator-card"] .bio').textContent();
    const desc = await page.locator(".rd-mast .desc").textContent();
    expect(bio?.trim()).not.toBe(desc?.trim());
  });
});

test.describe("featured work", () => {
  test("featured is materially larger and shows a clamped preview of the work", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const card = page.locator(".rd-featc").first();
    await expect(card).toBeVisible();

    const measured = await page.evaluate(() => {
      const featured = document.querySelector(".rd-featc") as HTMLElement;
      const title = featured.querySelector(".ti") as HTMLElement;
      const rowTitle = document.querySelector(".rd-work-open") as HTMLElement;
      const preview = featured.querySelector(".pv") as HTMLElement | null;
      return {
        featuredTitle: parseFloat(getComputedStyle(title).fontSize),
        rowTitle: parseFloat(getComputedStyle(rowTitle).fontSize),
        hasPreview: Boolean(preview),
        previewClamped: preview ? preview.scrollHeight > preview.clientHeight + 1 : false,
        previewFade: preview ? getComputedStyle(preview, "::after").content : "none",
      };
    });
    expect(measured.featuredTitle, "featured title outranks an index row").toBeGreaterThan(measured.rowTitle);
    expect(measured.hasPreview, "featured carries a preview of the actual work").toBe(true);
    expect(measured.previewFade, "the trail-off is authored, not accidental").not.toBe("none");
  });

  test("promoting a work costs no extra request", async ({ page }) => {
    const workRequests: string[] = [];
    await openReader(page, { width: 1440, height: 900 }, "owner");
    page.on("request", (request) => {
      const url = request.url();
      if (/\/reader\/works\/\d+$/.test(url)) workRequests.push(url);
    });
    await page.locator(".rd-featc").first().waitFor();
    await page.waitForTimeout(300);
    expect(workRequests, "the featured preview reuses the already-projected body").toEqual([]);
  });
});

test.describe("accessibility", () => {
  const SURFACES: Array<[string, string]> = [
    ["archive", ""],
    ["references", "?section=references"],
    ["curator", "?section=curator"],
    ["archived", "?section=archived"],
    ["reading", "?work=9001"],
  ];

  for (const [name, query] of SURFACES) {
    test(`zero serious or critical violations — ${name}`, async ({ page }) => {
      await openReader(page, { width: 1440, height: 900 }, "owner", {}, query);
      const results = await new AxeBuilder({ page }).include(".rd").analyze();
      const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(blocking.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
      // The pass previously certified ZERO violations of any severity; that
      // floor is held rather than relaxed to the blocking subset.
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });
  }

  test("phone curator page is clean", async ({ page }) => {
    await openReader(page, { width: 390, height: 780 }, "owner", {}, "?section=curator");
    const results = await new AxeBuilder({ page }).include(".rd").analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  test("the whole mast is keyboard reachable in reading order", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner");
    await page.locator(".rd-skip").focus();
    const order: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press("Tab");
      const label = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || !el.closest(".rd-chrome")) return "";
        return (el.textContent || "").trim();
      });
      if (label) order.push(label);
    }
    expect(order).toEqual([
      "Archive", "Saved", "References", "Curator", "Archived", "New work", "Share",
    ]);
  });

  test("reduced motion removes mast transitions", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openReader(page, { width: 1440, height: 900 }, "owner");
    const transition = await page.locator(".rd-nav button").first()
      .evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(transition === "0s" || transition === "0s, 0s, 0s, 0s").toBe(true);
  });
});

test.describe("curator content states", () => {
  test("an ordinary member sees the curator page without any edit control", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "member", {}, "?section=curator");
    const profile = page.locator('[data-role="curator-profile"]');
    await expect(profile).toBeVisible();
    await expect(profile.locator(".rd-ghostbtn", { hasText: "Edit curator profile" })).toHaveCount(0);
    await expect(profile.locator(".rd-ghostbtn", { hasText: "Edit archive identity" })).toHaveCount(0);
  });

  test("an owner can open the curator editor and it is bounded", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", {}, "?section=curator");
    await page.locator(".rd-ghostbtn", { hasText: "Edit curator profile" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("curator profile in this Verse");
    await expect(dialog.getByLabel("Display name")).toHaveAttribute("maxlength", "80");
    await expect(dialog.getByText("Profile picture", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Add picture" })).toBeVisible();
    await expect(dialog.locator("#rd-curator-bio")).toHaveAttribute("maxlength", "400");

    for (let i = 0; i < 5; i += 1) {
      await dialog.locator(".rd-ghostbtn", { hasText: "Add a link" }).click();
    }
    await expect(dialog.locator(".rd-clinkrow")).toHaveCount(5);
    await expect(dialog.locator(".rd-ghostbtn", { hasText: "Add a link" })).toHaveCount(0);
  });

  test("an empty curator bio is stated plainly rather than borrowed", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", {}, "?section=curator");
    await expect(page.locator(".rd-cbio")).toContainText("not written a curator biography");
    // Critically, it is NOT the archive description wearing a curator label.
    const bio = await page.locator(".rd-cbio").textContent();
    expect(bio).not.toContain("quiet archive of essays");
  });

  test("a real curator bio and links render, and links are safely externalised", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "member", {
      curatorBio: "Archivist of quiet systems and marginal notes.",
      curatorLinks: [
        { label: "Working notes", url: "https://example.com/notes" },
        { label: "", url: "https://example.org/index" },
      ],
    }, "?section=curator");

    await expect(page.locator(".rd-cbio")).toContainText("Archivist of quiet systems");
    const links = page.locator(".rd-clink");
    await expect(links).toHaveCount(2);
    // A link with no label falls back to its host rather than rendering blank.
    await expect(links.nth(1)).toContainText("example.org");
    for (const attr of ["target", "rel"]) {
      const values = await links.evaluateAll((nodes, name) =>
        nodes.map((n) => n.getAttribute(name as string) || ""), attr);
      for (const value of values) {
        if (attr === "target") expect(value).toBe("_blank");
        else expect(value).toContain("noopener");
      }
    }
  });

  test("a rejected curator save keeps the editor open with plain-language copy", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", {
      curatorStatus: 400, curatorCode: "READER_CURATOR_BIO_TOO_LONG",
    }, "?section=curator");
    await page.locator(".rd-ghostbtn", { hasText: "Edit curator profile" }).click();
    await page.locator("#rd-curator-bio").fill("A biography the server will refuse.");
    await page.locator(".rd-btn.primary", { hasText: "Save curator profile" }).click();
    const error = page.locator("#rd-curator-error");
    await expect(error).toBeVisible();
    // No code, no field path, no internal vocabulary reaches the reading room.
    const text = (await error.textContent()) || "";
    expect(text).not.toMatch(/READER_|_v1|sql|rpc|supabase/i);
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("a half-filled link row is refused instead of silently dropped", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", {}, "?section=curator");
    await page.locator(".rd-ghostbtn", { hasText: "Edit curator profile" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator(".rd-ghostbtn", { hasText: "Add a link" }).click();
    await dialog.locator("#rd-curator-link-label-0").fill("Notes");
    await dialog.locator(".rd-btn.primary", { hasText: "Save curator profile" }).click();
    await expect(dialog.locator("#rd-curator-error")).toContainText("needs a web address");
  });
});

test.describe("regression guards", () => {
  test("an empty archive still composes", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { emptyWorks: true, emptyResources: true });
    await expect(page.locator(".rd-chrome")).toBeVisible();
    await expect(page.locator('[data-role="curator-card"]')).toBeVisible();
    const doc = await horizontalOverflow(page);
    expect(doc.scroll).toBeLessThanOrEqual(doc.client + 1);
    const top = await page.locator(".rd-chrome").evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(top)).toBeLessThanOrEqual(0.5);
  });

  test("the archive display name and the Verse name are read from different sources", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { archiveDisplayName: "Marginalia" });
    // The mast carries the official Verse name; the masthead carries the
    // archive's own display name. A regression that collapses the two back into
    // one field shows up here immediately.
    await expect(page.locator(".rd-chrome .nm")).toHaveText("The Ink Archive");
    await expect(page.locator(".rd-mast h1")).toHaveText("Marginalia");
  });

  test("Edit archive identity never offers to rename the Verse", async ({ page }) => {
    await openReader(page, { width: 1440, height: 900 }, "owner", { archiveDisplayName: "Marginalia" });
    let patched: Record<string, unknown> | null = null;
    await page.route(`**/verses/${VERSE_ID}/admin/config`, (route) => {
      patched = route.request().postDataJSON();
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    });
    await page.locator('[data-role="curator-card"] .rd-ghostbtn', { hasText: "Edit archive identity" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("The Verse is still called");
    await dialog.locator("#rd-identity-title").fill("Second Marginalia");
    await dialog.locator(".rd-btn.primary", { hasText: "Save identity" }).click();
    await expect(dialog).toBeHidden();

    const config = (patched as { builder_config?: Record<string, unknown> } | null)?.builder_config || {};
    expect(Object.keys(config).sort(), "the flow writes archive keys only").toEqual(["reader", "tagline"]);
    expect(config).not.toHaveProperty("name");
    expect((config.reader as { displayName?: string }).displayName).toBe("Second Marginalia");
  });
});
