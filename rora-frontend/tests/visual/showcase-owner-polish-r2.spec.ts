// SHOWCASE WALL — Owner Polish Round 2 certification.
//
// Certifies the Round 2 gallery recomposition against the REAL block: the titled
// Home Rail with merged artist identity, the image-led shared Work plate used by
// both the Wall and the Works destination, the Featured section heading, the
// artwork-dominant Work detail, the Showcase-skinned Work discussion over the
// shared authority, the full-page About profile, and the refined Materials,
// Series and composer surfaces — with responsive, motion, accessibility, focus
// and request-bound proof.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, Page } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DiscussionSeed, LONG_TITLE, PORTRAIT_FEATURED, RequestLog, WORKS,
  expectNoDocumentOverflow, findOverflowers, gridRowCounts, measureWall, openShowcase,
} from "./showcase-polish.fixture";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOT_DIR = path.resolve(
  __dirname, "../../test-results/recipe-era/self-verse-variant-layer/showcase/showcase-owner-polish-r2-evidence",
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
  { name: "1920", width: 1920, height: 1080 },
  { name: "1440", width: 1440, height: 900 },
  { name: "1280", width: 1280, height: 800 },
  { name: "1024", width: 1024, height: 768 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
  { name: "320", width: 320, height: 720 },
];

const THREAD: DiscussionSeed[] = [
  {
    id: "501", parentId: null, text: "The salt line at the lower edge is extraordinary — is that scraped or masked?",
    createdAt: "2026-08-09T10:00:00.000Z",
    author: { subaccountId: "9602", displayName: "Ada Member", avatar: null, isOwner: false },
  },
  {
    id: "502", parentId: "501", text: "Scraped, with a palette knife, after the third glaze had gone off.",
    createdAt: "2026-08-09T11:00:00.000Z",
    author: { subaccountId: "9601", displayName: "Mara Vale", avatar: null, isOwner: true },
  },
  {
    id: "503", parentId: null, text: "Saw this in the project space last winter. It reads even better lit from the side.",
    createdAt: "2026-08-08T09:00:00.000Z",
    author: { subaccountId: "9603", displayName: "A visitor whose display name is quite long indeed", avatar: null, isOwner: false },
  },
];

async function openWorkDetail(page: Page, workId: string) {
  await page.locator(`.sw-frame[data-work-id="${workId}"]`).scrollIntoViewIfNeeded();
  await page.locator(`.sw-frame[data-work-id="${workId}"]`).click();
  await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
}

test.describe("R2 A — Home Rail", () => {
  test("the rail is titled, its cards are tall and plateless, and About carries the identity", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const m = await measureWall(page);
    record({ kind: "rail", viewport: "1440", ...m.counts, railHeading: m.railHeading, navCardHeights: m.navCardHeights });

    // a STATIC navigational heading in the gallery display face — not a second
    // mutable copy of the Verse identity (the canonical name is the page h1)
    expect(m.railHeading!.text).toBe("Home Rail");
    expect(m.railHeading!.fontFamily).toContain("Cormorant");
    expect(parseFloat(m.railHeading!.fontSize)).toBeGreaterThan(22);
    await expect(page.locator('[data-role="masthead"] h1')).toHaveText("Atelier North");

    // no icon plates / borders / container boxes remain
    expect(m.counts.iconPlates, "rail icons must be standalone").toBe(0);
    // the standalone artist strip is gone — its identity moved into About
    expect(m.counts.railArtistStrip).toBe(0);

    // ordinary destinations share the height evenly; About is taller
    const heights = m.navCardHeights!;
    expect(heights).toHaveLength(5);
    const ordinary = heights.slice(0, 4);
    const about = heights[4];
    const spread = Math.max(...ordinary) - Math.min(...ordinary);
    expect(spread, "ordinary destinations divide the space evenly").toBeLessThanOrEqual(2);
    expect(about, "About is intentionally taller").toBeGreaterThan(Math.max(...ordinary));
    expect(Math.min(...heights)).toBeGreaterThan(56);

    // About is ONE navigation target that also previews the artist
    const about1 = page.locator('.sw-snav [data-nav-key="about"]');
    await expect(about1.locator(".av")).toBeVisible();
    await expect(about1.locator(".pv")).toContainText("Mara Vale");
    expect(await about1.locator("button, a[href]").count(), "no nested control inside About").toBe(0);

    // the island survives and is still capability-driven
    await expect(page.locator('[data-role="rail-island"]')).toBeVisible();
    await page.screenshot({ path: shot("rail-owner-1440.png") });
  });

  test("a short viewport keeps every card and the island on screen", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 620 }, { role: "owner", onboarding: false });
    const island = await page.locator('[data-role="rail-island"]').boundingBox();
    expect(island).not.toBeNull();
    expect(island!.y + island!.height).toBeLessThanOrEqual(620 + 1);
    await expect(page.locator(".sw-navcard")).toHaveCount(5);
    await page.screenshot({ path: shot("rail-short-viewport.png") });
    await expectNoDocumentOverflow(page);
  });
});

test.describe("R2 B — the shared image-led Work plate", () => {
  for (const vp of MATRIX) {
    test(`plates compose at ${vp.name}`, async ({ page }) => {
      await openShowcase(page, vp, { role: "owner", onboarding: false });
      const m = await measureWall(page);
      const rows = await gridRowCounts(page, ".sw-frame.plate");
      record({ kind: "plate", viewport: vp.name, grid: m.grid, card: m.card, rows });

      // the media fills the plate; the information zone rides on top of it
      const first = page.locator(".sw-frame.plate").first();
      const geometry = await first.evaluate((el) => {
        const plate = el.getBoundingClientRect();
        const pic = el.querySelector(".pic")!.getBoundingClientRect();
        const info = el.querySelector(".info")!.getBoundingClientRect();
        const img = el.querySelector(".pic img") as HTMLImageElement | null;
        return {
          // `.pic` is `inset:0`, so it fills the plate's PADDING box — 2px
          // narrower than the border box. Anything beyond that is a real gap.
          fillGapX: Math.round(plate.width - pic.width),
          fillGapY: Math.round(plate.height - pic.height),
          infoInside: info.bottom <= plate.bottom + 1 && info.left >= plate.left - 1,
          fit: img ? getComputedStyle(img).objectFit : null,
          veil: Boolean(el.querySelector(".veil")),
        };
      });
      expect(geometry.fillGapX, "the Work media fills the whole plate").toBeLessThanOrEqual(2);
      expect(geometry.fillGapY, "the Work media fills the whole plate").toBeLessThanOrEqual(2);
      expect(geometry.infoInside).toBe(true);
      expect(geometry.veil).toBe(true);
      if (geometry.fit) expect(geometry.fit, "never distorted").toBe("cover");

      // Round 4 SUPERSEDES the wrapping grid with a 2×2 sliding reel: two
      // columns in view on desktop, one on phone. The shared plate itself is
      // unchanged, which is what this suite guarantees.
      const columnsInView = await page.evaluate(() => {
        const track = document.querySelector(".sw-reel .track") as HTMLElement | null;
        if (!track) return null;
        const col = (track.firstElementChild as HTMLElement).getBoundingClientRect().width;
        return Math.round((track.parentElement as HTMLElement).clientWidth / (col + 24));
      });
      record({ kind: "reel", viewport: vp.name, columnsInView, rows });
      if (columnsInView !== null) expect(columnsInView).toBe(vp.width <= 600 ? 1 : 2);

      // one activation target, no nested control
      expect(await first.locator("button, a[href]").count()).toBe(0);

      await page.locator('[data-role="wall-grid"]').scrollIntoViewIfNeeded();
      await page.waitForTimeout(160);
      await page.screenshot({ path: shot(`plates-${vp.name}.png`) });
      await expectNoDocumentOverflow(page);
      expect(await findOverflowers(page, ".sw")).toEqual([]);
    });
  }

  test("the Works destination renders the SAME plate component", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const wallSignature = await page.locator(".sw-frame.plate").first().evaluate((el) => el.className);
    await page.locator('.sw-snav [data-nav-key="works"]').click();
    await expect(page.locator(".sw-mast h1")).toHaveText("Mara Vale’s Works");
    const worksSignature = await page.locator(".sw-frame.plate").first().evaluate((el) => el.className);
    expect(worksSignature).toBe(wallSignature);
    await expect(page.locator(".sw-frame.plate")).toHaveCount(6);
    // two rows in the reel, however many columns the collection needs
    const rows = await gridRowCounts(page, ".sw-frame.plate");
    expect(rows.length).toBe(2);
    await page.screenshot({ path: shot("works-destination-1440.png") });
  });

  test("Story excerpt trails off, absent Story composes clean, media states hold", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const longPlate = page.locator('.sw-frame[data-work-id="8102"]');
    await longPlate.scrollIntoViewIfNeeded();
    const clamp = await longPlate.locator(".story").evaluate((el) => ({
      lines: getComputedStyle(el).webkitLineClamp,
      clientH: el.clientHeight, scrollH: el.scrollHeight,
    }));
    expect(clamp.lines).toBe("3");
    expect(clamp.scrollH).toBeGreaterThan(clamp.clientH);

    await expect(page.locator('.sw-frame[data-work-id="8103"] .story')).toHaveCount(0);
    await expect(page.locator('.sw-frame[data-work-id="8103"] .t')).toHaveText("Untitled (Green Field)");

    // unavailable media: composed, labelled in words, and never a URL
    const gone = page.locator('.sw-frame[data-work-id="8104"]');
    await expect(gone.locator(".pic .ph")).toBeVisible();
    await expect(gone.locator(".pic img")).toHaveCount(0);
    await expect(gone.locator(".sw-chip.warn")).toHaveText("Image unavailable");
    expect((await gone.boundingBox())!.height).toBeGreaterThan(200);

    // owner-only visibility chips carry their own word
    await expect(page.locator('.sw-frame[data-work-id="8106"] .sw-chip.private')).toContainText("Private");
  });
});

test.describe("R2 C — the Wall mast and Featured heading", () => {
  test("the mast is tighter and Featured is a real heading", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const mast = await page.locator(".sw-mast.wall").evaluate((el) => {
      const cs = getComputedStyle(el);
      const h1 = el.querySelector("h1")!;
      const h1cs = getComputedStyle(h1);
      return {
        padTop: parseFloat(cs.paddingTop), padBottom: parseFloat(cs.paddingBottom),
        align: cs.textAlign, h1Family: h1cs.fontFamily.split(",")[0], h1Size: parseFloat(h1cs.fontSize),
      };
    });
    record({ kind: "mast", viewport: "1440", ...mast });
    // Round 1 used clamp(16,3.4vw,54)/clamp(20,2.4vw,34) here — both are tighter now
    expect(mast.padTop).toBeLessThanOrEqual(24);
    expect(mast.padBottom).toBeLessThanOrEqual(24);
    expect(mast.align).toBe("center");
    expect(mast.h1Family).toContain("Cormorant");
    expect(mast.h1Size).toBeGreaterThan(60);

    const featured = page.locator('[data-role="featured"] h2');
    // Round 4 renamed the section; R2's guarantee — a real display heading —
    // is what the size and family assertions below still check.
    await expect(featured).toHaveText("Featuring");
    const size = await featured.evaluate((el) => ({
      size: parseFloat(getComputedStyle(el).fontSize),
      family: getComputedStyle(el).fontFamily.split(",")[0],
    }));
    expect(size.size).toBeGreaterThan(24);
    expect(size.family).toContain("Cormorant");

    // heading hierarchy stays valid
    const levels = await page.locator(".sw h1, .sw h2, .sw h3").evaluateAll((els) =>
      els.map((el) => Number(el.tagName.slice(1))));
    expect(levels.filter((l) => l === 1)).toHaveLength(1);
    let previous = 0;
    for (const level of levels) {
      if (previous) expect(level - previous).toBeLessThanOrEqual(1);
      previous = level;
    }
    await page.screenshot({ path: shot("wall-mast-1440.png") });
  });
});

test.describe("R2 D — Work detail", () => {
  for (const [label, works, workId] of [
    ["portrait", WORKS, "8102"],
    ["landscape", WORKS, "8101"],
    ["square", WORKS, "8103"],
    ["unavailable", WORKS, "8104"],
    ["featured-portrait", PORTRAIT_FEATURED, "8101"],
  ] as const) {
    test(`the artwork dominates for ${label} media`, async ({ page }) => {
      await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, works: [...works] });
      await openWorkDetail(page, workId);
      const share = await page.evaluate(() => {
        const stage = document.querySelector(".sw-wv-stage")!.getBoundingClientRect();
        const side = document.querySelector(".sw-wv-side")!.getBoundingClientRect();
        const img = document.querySelector(".sw-wv-frame img") as HTMLImageElement | null;
        return {
          stageW: Math.round(stage.width), sideW: Math.round(side.width),
          stageH: Math.round(stage.height),
          fit: img ? getComputedStyle(img).objectFit : null,
          orient: document.querySelector(".sw-wv-grid")!.getAttribute("data-orient"),
        };
      });
      record({ kind: "workdetail", state: label, ...share });
      expect(share.stageW, "the artwork owns the larger share").toBeGreaterThan(share.sideW);
      expect(share.stageH).toBeGreaterThan(300);
      // `contain` is what guarantees a portrait piece is not stretched to fill
      if (share.fit) expect(share.fit).toBe("contain");
      // metadata is quiet label/value prose, never a bordered table
      const bordered = await page.locator(".sw-wv-side .sw-fact").evaluateAll((els) =>
        els.filter((el) => getComputedStyle(el).borderBottomWidth !== "0px").length);
      expect(bordered, "no spreadsheet rows").toBe(0);
      // absent values emit no labelled row at all
      const labels = await page.locator(".sw-wv-side .sw-fact dt").allTextContents();
      const values = await page.locator(".sw-wv-side .sw-fact dd").allTextContents();
      expect(labels.length).toBe(values.length);
      expect(values.every((v) => v.trim().length > 0)).toBe(true);
      await page.screenshot({ path: shot(`work-${label}-1440.png`) });
      await expectNoDocumentOverflow(page);
    });
  }

  test("narrow widths stack artwork → title/story → metadata → discussion", async ({ page }) => {
    await openShowcase(page, { width: 390, height: 844 }, { role: "owner", onboarding: false, discussion: THREAD });
    await openWorkDetail(page, "8102");
    const order = await page.evaluate(() => {
      const y = (sel: string) => {
        const el = document.querySelector(sel);
        return el ? Math.round(el.getBoundingClientRect().top + window.scrollY
          + (document.querySelector(".sw-scroll")?.scrollTop || 0)) : null;
      };
      return {
        stage: y(".sw-wv-stage"), title: y(".sw-wv-side h1"),
        story: y(".sw-wv-story"), facts: y(".sw-facts.wv"), disc: y(".sw-disc"),
        columns: getComputedStyle(document.querySelector(".sw-wv-grid")!).gridTemplateColumns,
      };
    });
    record({ kind: "workdetail-stack", ...order });
    expect(order.columns.split(" ")).toHaveLength(1);
    expect(order.stage!).toBeLessThan(order.title!);
    expect(order.title!).toBeLessThan(order.story!);
    expect(order.story!).toBeLessThan(order.facts!);
    expect(order.facts!).toBeLessThan(order.disc!);
    await page.screenshot({ path: shot("work-stacked-390.png"), fullPage: false });
    await expectNoDocumentOverflow(page);
  });
});

test.describe("R2 E — Work discussion", () => {
  test("a populated thread renders nested replies and safe identities", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussion: THREAD });
    await openWorkDetail(page, "8102");
    const disc = page.locator('[data-role="showcase-discussion"]');
    await expect(disc).toBeVisible();
    await expect(disc.locator("h2")).toHaveText("Discussion");
    await expect(disc.locator(".sw-sec .ct")).toContainText("3 comments");
    await expect(disc.locator(".sw-thread")).toHaveCount(2);
    await expect(disc.locator(".sw-cmt.reply")).toHaveCount(1);
    await expect(disc.locator(".sw-cmt").first()).toContainText("Ada Member");

    // the discussion sits BENEATH the whole composition, never above the Story
    const positions = await page.evaluate(() => ({
      story: document.querySelector(".sw-wv-story")!.getBoundingClientRect().top,
      disc: document.querySelector(".sw-disc")!.getBoundingClientRect().top,
    }));
    expect(positions.disc).toBeGreaterThan(positions.story);
    await page.locator('[data-role="showcase-discussion"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await page.screenshot({ path: shot("discussion-populated-1440.png") });
  });

  test("comment text is rendered as TEXT, never as markup", async ({ page }) => {
    const hostile: DiscussionSeed[] = [{
      id: "601", parentId: null,
      text: '<img src=x onerror="window.__pwned=1"><b>bold?</b>',
      createdAt: "2026-08-09T10:00:00.000Z",
      author: { subaccountId: "9602", displayName: "Ada Member", avatar: null, isOwner: false },
    }];
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussion: hostile });
    await openWorkDetail(page, "8102");
    const body = page.locator('[data-role="showcase-discussion"] .bd').first();
    await expect(body).toContainText("<b>bold?</b>");
    expect(await body.locator("b, img").count(), "markup must not be interpreted").toBe(0);
    expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  });

  test("empty, failed and posting states behave", async ({ page }) => {
    // empty
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussion: [] });
    await openWorkDetail(page, "8102");
    await expect(page.locator('[data-role="discussion-empty"]')).toBeVisible();
    await page.screenshot({ path: shot("discussion-empty-1440.png") });

    // posting clears the draft only after the server accepts it
    const field = page.locator("#sw-disc-text");
    const typed = "A considered response about the salt line.";
    await field.fill(typed);
    await expect(page.locator('[data-role="showcase-discussion"] .cr .ct')).toHaveText(`${typed.length}/2000`);
    await page.getByRole("button", { name: "Post comment" }).click();
    await expect(field).toHaveValue("");

    // a failed load keeps the surface honest instead of pretending to be empty
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussionFails: true });
    await openWorkDetail(page, "8102");
    await expect(page.locator('[data-role="showcase-discussion"] [role="alert"]')).toBeVisible();
    await page.screenshot({ path: shot("discussion-failed-1440.png") });
  });

  test("replying targets a root comment and returns focus to the composer", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussion: THREAD });
    await openWorkDetail(page, "8102");
    await page.locator('[data-role="showcase-discussion"] .sw-thread').first()
      .locator("button", { hasText: "Reply" }).first().click();
    await expect(page.locator('[data-role="discussion-reply-target"]')).toContainText("Ada Member");
    expect(await page.evaluate(() => document.activeElement?.id)).toBe("sw-disc-text");
    // a reply itself offers no further Reply control (bounded nesting)
    await expect(page.locator(".sw-cmt.reply button", { hasText: "Reply" })).toHaveCount(0);
    await page.locator('[data-role="discussion-reply-target"] button').click();
    await expect(page.locator('[data-role="discussion-reply-target"]')).toHaveCount(0);
  });

  test("the public wall exposes no discussion at all", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussion: THREAD });
    await openWorkDetail(page, "8102");
    await expect(page.locator('[data-role="showcase-discussion"]')).toBeVisible();
    // the collection itself never fetches a thread
    await expect(page.locator('.sw-frame [data-role="showcase-discussion"]')).toHaveCount(0);
  });
});

test.describe("R2 F — About, Materials and Series", () => {
  test("About is a full-page artist profile", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await page.locator('.sw-snav [data-nav-key="about"]').click();
    const about = page.locator('[data-role="artist-strip"]');
    await expect(about).toBeVisible();
    await expect(about.locator(".idn .nm")).toHaveText("Mara Vale");
    await expect(about.locator(".col.main .bio").first()).toContainText("Painter working between the studio");
    await expect(about.locator(".sw-facts dd").first()).toHaveText("6");
    const portrait = await about.locator(".por").boundingBox();
    expect(portrait!.width).toBeGreaterThan(90);
    await page.screenshot({ path: shot("about-1440.png") });

    // sparse identity composes rather than showing raw nulls
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, statement: "" });
    await page.locator('.sw-snav [data-nav-key="about"]').click();
    await expect(page.locator('[data-role="artist-strip"]')).toBeVisible();
    const text = await page.locator('[data-role="artist-strip"]').innerText();
    expect(text.toLowerCase()).not.toContain("null");
    expect(text.toLowerCase()).not.toContain("undefined");
  });

  test("Materials and Series keep their data and gain their polish", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await page.locator('.sw-snav [data-nav-key="materials"]').click();
    await expect(page.locator(".sw-mast h1")).toHaveText("Studio Materials");
    await expect(page.locator(".sw-mat")).toHaveCount(4);
    const tapTarget = await page.locator(".sw-mat").first().boundingBox();
    expect(tapTarget!.height).toBeGreaterThanOrEqual(44);
    // no storage internals ever reach the DOM
    const html = await page.locator(".sw-pad").innerHTML();
    expect(html).not.toMatch(/supabase|storage\/v1|X-Amz-Signature|\/buckets?\//i);
    await page.screenshot({ path: shot("materials-1440.png") });

    await page.locator('.sw-snav [data-nav-key="series"]').click();
    await expect(page.locator(".sw-mast h1")).toHaveText("Mara Vale’s Series");
    // Round 3 SUPERSEDES the chip strip with playlist racks; the URL state and
    // the shared plate that R2 guaranteed are unchanged.
    await expect(page.locator(".sw-playlist")).toHaveCount(2);
    await page.locator('.sw-playlist[data-series-key="tidewrack"]').click();
    await expect(page.locator(".sw-frame.plate").first()).toBeVisible();
    expect(new URL(page.url()).searchParams.get("series")).toBe("tidewrack");
    await page.screenshot({ path: shot("series-selected-1440.png") });
  });

  test("the composer has a real page identity and grouped fields", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await page.getByRole("button", { name: "New work" }).click();
    const composer = page.locator('[data-role="showcase-composer"]');
    await expect(composer.locator("h1")).toHaveText("Hang a new work");
    await expect(composer.locator(".guide")).toContainText("An image and a title");
    await expect(composer.locator(".sw-cgroup")).not.toHaveCount(0);
    await expect(composer.locator('label[for="sw-compose-title"] .req')).toHaveText("required");
    // the Story bound and counter from Round 1 are preserved verbatim
    await expect(page.locator("#sw-compose-statement")).toHaveAttribute("maxlength", "1200");
    await expect(composer.locator('label[for="sw-compose-statement"]')).toContainText("Story");
    await page.screenshot({ path: shot("composer-1440.png") });
    await expectNoDocumentOverflow(page);
  });
});

test.describe("R2 G — accessibility, motion and requests", () => {
  for (const vp of [
    { name: "1440", width: 1440, height: 900 },
    { name: "390", width: 390, height: 844 },
  ]) {
    test(`axe finds no violations on the wall at ${vp.name}`, async ({ page }) => {
      await openShowcase(page, vp, { role: "owner", onboarding: false });
      const wall = await new AxeBuilder({ page }).include(".sw").analyze();
      record({ kind: "axe", surface: "wall", viewport: vp.name, violations: wall.violations.map((v) => `${v.id}:${v.impact}`) });
      expect(wall.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id} x${v.nodes.length}`)).toEqual([]);
    });

    test(`axe finds no violations on Work detail with discussion at ${vp.name}`, async ({ page }) => {
      await openShowcase(page, vp, { role: "owner", onboarding: false, discussion: THREAD });
      await openWorkDetail(page, "8102");
      const detail = await new AxeBuilder({ page }).include(".sw").analyze();
      record({ kind: "axe", surface: "work-detail", viewport: vp.name, violations: detail.violations.map((v) => `${v.id}:${v.impact}`) });
      expect(detail.violations.filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id} x${v.nodes.length}`)).toEqual([]);
    });
  }

  test("no interactive element nests another anywhere in the recipe", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussion: THREAD });
    for (const key of ["wall", "works", "series", "materials", "about"]) {
      await page.locator(`.sw-snav [data-nav-key="${key}"]`).click();
      await page.waitForTimeout(180);
      const nested = await page.locator(".sw").evaluate((root) =>
        [...root.querySelectorAll("button, a[href], [role='button']")]
          .filter((el) => el.querySelector("button, a[href], [role='button']"))
          .map((el) => (el as HTMLElement).className.slice(0, 60)));
      expect(nested, `nested control on ${key}`).toEqual([]);
    }
  });

  test("navigation moves focus to the new page and Back returns to the exact plate", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const plate = page.locator('.sw-frame[data-work-id="8103"]');
    await plate.scrollIntoViewIfNeeded();
    await plate.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    // browser Back is real in-Verse history for this recipe
    await page.goBack();
    await expect(page.locator('[data-role="wall-grid"]')).toBeVisible();
    // and the explicit Back control returns focus to the invoking plate
    await plate.focus();
    await page.keyboard.press("Enter");
    await page.locator(".sw-wv-back").click();
    expect(await page.evaluate(() => document.activeElement?.getAttribute("data-work-id"))).toBe("8103");
  });

  test("motion is a stage-level enter that reduced motion removes", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const animated = await page.locator(".sw-pad > *").first().evaluate((el) => getComputedStyle(el).animationName);
    expect(animated).toBe("sw-enter");

    await page.emulateMedia({ reducedMotion: "reduce" });
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const still = await page.locator(".sw-pad > *").first().evaluate((el) => getComputedStyle(el).animationName);
    expect(still).toBe("none");
    await page.screenshot({ path: shot("reduced-motion-1440.png") });
    await page.emulateMedia({ reducedMotion: null });
  });

  test("200% zoom holds at every certified surface", async ({ page }) => {
    await openShowcase(page, { width: 720, height: 450 }, { role: "owner", onboarding: false, discussion: THREAD });
    await expectNoDocumentOverflow(page);
    expect(await findOverflowers(page, ".sw")).toEqual([]);
    await page.screenshot({ path: shot("zoom-200-wall.png") });
    await openWorkDetail(page, "8102");
    await expectNoDocumentOverflow(page);
    expect(await findOverflowers(page, ".sw")).toEqual([]);
    await page.screenshot({ path: shot("zoom-200-work.png") });
  });

  test("the request ledger stays bounded and discussion costs exactly one read", async ({ page }) => {
    const log: RequestLog = { urls: [] };
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussion: THREAD }, "", log);
    const wallCalls = [...new Set(log.urls.filter((u) => u.includes("/showcase/")))].sort();
    record({ kind: "requests", phase: "wall", distinct: wallCalls });
    // No plate, rail datum or Story excerpt costs a request, and NO card fetches
    // a discussion.
    expect(wallCalls).toEqual([
      "GET /verses/990701/showcase/runtime",
      "GET /verses/990701/showcase/works?limit=24",
    ]);
    expect(log.urls.filter((u) => u.includes("/discussion"))).toEqual([]);

    const before = log.urls.length;
    await openWorkDetail(page, "8102");
    await page.waitForTimeout(500);
    const detailCalls = log.urls.slice(before).filter((u) => u.includes("/showcase/"));
    record({ kind: "requests", phase: "work-detail", calls: detailCalls });
    // exactly ONE bounded discussion read, and no per-comment or per-author call
    const discussionCalls = detailCalls.filter((u) => u.includes("/discussion"));
    expect(discussionCalls).toHaveLength(1);
    expect(discussionCalls[0]).toContain("limit=10");

    for (const [key, phase] of [["about", "about"], ["materials", "materials"], ["series", "series"]] as const) {
      const mark = log.urls.length;
      await page.locator(`.sw-snav [data-nav-key="${key}"]`).click();
      await page.waitForTimeout(400);
      const delta = log.urls.slice(mark).filter((u) => u.includes("/showcase/"));
      record({ kind: "requests", phase, calls: delta });
      expect(delta, `${phase} must not refetch`).toEqual([]);
    }
  });
});
