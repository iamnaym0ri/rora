// SHOWCASE WALL — Owner Polish Round 3 certification.
//
// Certifies the eight changes the owner asked for after inspecting Round 2:
//   1. the setup checklist as a floating bubble that opens a horizontal task
//      rail, every task still deep-linking to its real destination;
//   2. a cleaner, lighter rail face with larger standalone icons;
//   3. the Artist destination: no card border, a larger portrait, renamed;
//   4. shorter Work plates;
//   5. "<displayName>'s Works" from the canonical artist projection;
//   6. a plate shadow that darkens left→right with no visible edge;
//   7. a larger Featured heading;
//   8. Series as playlist racks that open their own page;
//   9. an even Work-detail frame, a refined Story panel, and an information
//      column with real vertical presence.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, Page } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DiscussionSeed, expectNoDocumentOverflow, findOverflowers, openShowcase,
} from "./showcase-polish.fixture";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOT_DIR = path.resolve(
  __dirname, "../../test-results/recipe-era/self-verse-variant-layer/showcase/showcase-owner-polish-r3-evidence",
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

const THREAD: DiscussionSeed[] = [{
  id: "501", parentId: null, text: "The salt line at the lower edge is extraordinary.",
  createdAt: "2026-08-09T10:00:00.000Z",
  author: { subaccountId: "9602", displayName: "Ada Member", avatar: null, isOwner: false },
}];

async function openWork(page: Page, workId: string) {
  await page.locator(`.sw-frame[data-work-id="${workId}"]`).scrollIntoViewIfNeeded();
  await page.locator(`.sw-frame[data-work-id="${workId}"]`).click();
  await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
}

test.describe("R3 A — the setup bubble", () => {
  test("it floats, dances, and opens a horizontal rail of every task", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: true });

    const bubble = page.locator(".sw-hang-bubble");
    await expect(bubble).toBeVisible();
    const geo = await page.locator(".sw-hang").evaluate((el) => {
      const cs = getComputedStyle(el);
      const bub = el.querySelector(".sw-hang-bubble") as HTMLElement;
      const rail = document.querySelector(".sw-spine")!.getBoundingClientRect();
      const b = bub.getBoundingClientRect();
      const bg = getComputedStyle(bub).backgroundColor;
      const parts = (bg.match(/[\d.]+/g) || []).map(Number);
      const alpha = parts.length === 4 ? parts[3] : 1;
      return {
        position: cs.position,
        animation: getComputedStyle(bub).animationName,
        clearsRail: b.left >= rail.right,
        top: Math.round(b.top),
        hasRing: Boolean(bub.querySelector(".ring")),
        bubbleAlpha: alpha,
        round: getComputedStyle(bub).borderTopLeftRadius,
      };
    });
    record({ kind: "bubble", ...geo });
    expect(geo.position, "floats over the surface").toBe("absolute");
    expect(geo.animation, "it dances").toBe("sw-bob");
    expect(geo.clearsRail, "it never covers the rail's action island").toBe(true);
    // top-left of the stage, and no pulse ring
    expect(geo.top, "anchored to the top of the page").toBeLessThan(80);
    expect(geo.hasRing, "the pulse is gone").toBe(false);
    // the bubble itself is semi-transparent; the opened rail is opaque
    expect(geo.bubbleAlpha, "the bubble is semi-transparent").toBeLessThan(1);
    expect(geo.bubbleAlpha).toBeGreaterThan(0);
    // progress is legible on the bubble itself
    await expect(bubble).toContainText("3");
    await page.screenshot({ path: shot("bubble-closed-1440.png") });

    // collapsed = no task rail in the layout at all
    await expect(page.locator(".sw-hang-rail")).toHaveCount(0);

    await bubble.click();
    const rail = page.locator(".sw-hang-rail");
    await expect(rail).toBeVisible();
    await expect(bubble).toHaveAttribute("aria-expanded", "true");
    // EVERY task, completed and remaining alike, laid out horizontally
    await expect(rail.locator(".sw-task")).toHaveCount(7);
    await expect(rail.locator(".sw-task.done")).toHaveCount(3);
    const layout = await rail.locator(".sw-tasks").evaluate((el) => {
      const kids = [...el.children].map((k) => k.getBoundingClientRect());
      return {
        wrap: getComputedStyle(el).flexWrap,
        // a horizontal rail: the first two tasks share a row
        sameRow: Math.abs(kids[0].top - kids[1].top) < 2,
      };
    });
    expect(layout.wrap).toBe("nowrap");
    expect(layout.sameRow, "the tasks run horizontally").toBe(true);

    // the opened panel is fully opaque — it sits over the wall's own artwork
    const panelAlpha = await rail.evaluate((el) => {
      const parts = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || []).map(Number);
      return parts.length === 4 ? parts[3] : 1;
    });
    expect(panelAlpha, "the opened rail is opaque").toBe(1);

    // completed steps lead the rail
    const order = await rail.locator(".sw-task").evaluateAll((els) =>
      els.map((el) => el.classList.contains("done")));
    record({ kind: "task-order", order });
    const firstPending = order.indexOf(false);
    expect(order.slice(0, firstPending).every(Boolean), "completed items come first").toBe(true);
    expect(order.slice(firstPending).some(Boolean), "no completed item trails a pending one").toBe(false);
    await page.screenshot({ path: shot("bubble-open-1440.png") });

    // Escape closes and returns focus to the bubble
    await page.keyboard.press("Escape");
    await expect(page.locator(".sw-hang-rail")).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.className)).toContain("sw-hang-bubble");
  });

  test("each task still deep-links to its real destination", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: true });

    // "Create a series" opens the composer, where a Series is authored
    await page.locator(".sw-hang-bubble").click();
    await page.locator('.sw-task[data-task-key="create-first-series"]').click();
    await expect(page.locator('[data-role="showcase-composer"]')).toBeVisible();
    // opening a task closes the rail behind it
    await expect(page.locator(".sw-hang-rail")).toHaveCount(0);

    // "Add a wall statement" lands on the Artist destination AND opens the Verse
    // command panel, which owns the wall name — so it also proves the bubble
    // sits correctly behind a modal rather than over it.
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.locator(".sw-hang-bubble").click();
    await page.locator('.sw-task[data-task-key="add-wall-statement"]').click();
    expect(new URL(page.url()).searchParams.get("sw")).toBe("about");
    await expect(page.locator('.v-overlay-root[role="dialog"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator('.v-overlay-root[role="dialog"]')).toHaveCount(0);

    // a completed task is inert rather than a lying control
    await page.locator(".sw-hang-bubble").click();
    await expect(page.locator('.sw-task[data-task-key="publish-first-work"]')).toBeDisabled();
  });

  test("a non-owner never sees it", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "member", onboarding: true });
    await expect(page.locator(".sw-hang-bubble")).toHaveCount(0);
  });

  test("reduced motion stops the dance", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: true });
    const animation = await page.locator(".sw-hang-bubble").evaluate((el) => getComputedStyle(el).animationName);
    expect(animation).toBe("none");
    await page.emulateMedia({ reducedMotion: null });
  });
});

test.describe("R3 B — the rail", () => {
  test("a cleaner light face, bigger icons, and the Artist identity card", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });

    const label = await page.locator('.sw-snav [data-nav-key="works"] .lab').evaluate((el) => {
      const cs = getComputedStyle(el);
      return { family: cs.fontFamily.split(",")[0], weight: cs.fontWeight, size: parseFloat(cs.fontSize) };
    });
    record({ kind: "rail-type", ...label });
    expect(label.family).toContain("IBM Plex Sans");
    // lighter than the Round 2 grotesk at 600, and larger so it stands out
    expect(Number(label.weight)).toBeLessThanOrEqual(500);
    expect(label.size).toBeGreaterThanOrEqual(19);

    const icon = await page.locator('.sw-snav [data-nav-key="works"] .ic').boundingBox();
    expect(icon!.width).toBeGreaterThanOrEqual(24);

    // the rail's own heading is centred
    const heading = await page.locator(".sw-spine .brand").evaluate((el) => getComputedStyle(el).textAlign);
    expect(heading).toBe("center");

    // the Artist destination: renamed, unbordered, with a large portrait
    const artist = page.locator('.sw-snav [data-nav-key="about"]');
    await expect(artist.locator(".lab")).toHaveText("Artist");
    await expect(artist).toHaveAttribute("aria-label", "Artist");
    const card = await artist.evaluate((el) => ({
      border: getComputedStyle(el).borderTopColor,
      avatar: (el.querySelector(".av") as HTMLElement).getBoundingClientRect().width,
    }));
    record({ kind: "artist-card", ...card });
    expect(card.border, "the Artist card has no visible border").toContain("rgba(0, 0, 0, 0)");
    expect(card.avatar, "the portrait is expanded").toBeGreaterThanOrEqual(64);
    await page.screenshot({ path: shot("rail-1440.png") });
  });
});

test.describe("R3 C — the Works collection", () => {
  test("the heading carries the artist's name and Featured is larger", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await expect(page.locator('[data-role="wall-grid"] h2')).toHaveText("Mara Vale’s Works");

    const featured = await page.locator('[data-role="featured"] h2').evaluate((el) =>
      parseFloat(getComputedStyle(el).fontSize));
    record({ kind: "featured-heading", size: featured });
    // Round 2 rendered this at clamp(26,2.6vw,40) → 37px at 1440; it is larger now
    expect(featured).toBeGreaterThan(40);

    // the Works destination heading agrees with the wall's
    await page.locator('.sw-snav [data-nav-key="works"]').click();
    await expect(page.locator(".sw-mast h1")).toHaveText("Mara Vale’s Works");
  });

  test("plates are shorter and the shadow ramps left→right with no edge", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const plate = page.locator(".sw-frame.plate").first();
    const box = await plate.boundingBox();
    const ratio = box!.width / box!.height;
    record({ kind: "plate", w: Math.round(box!.width), h: Math.round(box!.height), ratio: Number(ratio.toFixed(3)) });
    // Round 2 was 4/3 (1.333); the plate is shorter now
    expect(ratio).toBeGreaterThan(1.45);

    const veil = await plate.locator(".veil").evaluate((el) => getComputedStyle(el).backgroundImage);
    record({ kind: "veil", value: veil.slice(0, 400) });
    // a horizontal ramp that gets DARKER toward the right…
    const horizontal = veil.slice(0, veil.indexOf("), linear-gradient") + 1);
    const alphas = [...horizontal.matchAll(/rgba\(\d+,\s*\d+,\s*\d+,\s*([0-9.]+)\)/g)].map((m) => Number(m[1]));
    expect(alphas.length, "many stops, so the ramp is smooth").toBeGreaterThanOrEqual(7);
    expect(alphas[alphas.length - 1], "darkest at the right").toBeGreaterThan(alphas[0]);
    // Round 5 deepened the whole ramp at the owner's request
    expect(alphas[alphas.length - 1], "the shade is deeper now").toBeGreaterThanOrEqual(0.85);
    // …and every step is small, so there is no visible band, start or finish
    const biggestStep = Math.max(...alphas.slice(1).map((a, i) => a - alphas[i]));
    expect(biggestStep, "no hard edge anywhere in the ramp").toBeLessThanOrEqual(0.14);

    await page.locator('[data-role="wall-grid"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: shot("plates-1440.png") });
  });
});

test.describe("R3 D — Series as playlists", () => {
  test("the wall racks each Series like a playlist", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    const shelf = page.locator('[data-role="series-shelf"]');
    await shelf.scrollIntoViewIfNeeded();
    await expect(shelf.locator("h2")).toHaveText("Series");
    await expect(shelf.locator(".sw-playlist")).toHaveCount(2);

    const card = shelf.locator('.sw-playlist[data-series-key="tidewrack"]');
    await expect(card.locator(".nm")).toHaveText("Tidewrack");
    await expect(card.locator(".ct")).toHaveText("2 works");
    // the stacked sheets that make it read as a collection
    await expect(card.locator(".sheet")).toHaveCount(3);
    await expect(card.locator(".sheet.lead .count")).toContainText("2");
    // one activation target, no nested control
    expect(await card.locator("button, a[href]").count()).toBe(0);
    await page.screenshot({ path: shot("series-shelf-1440.png") });
  });

  test("opening a Series is its own page, and a work inside opens as usual", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await page.locator('.sw-playlist[data-series-key="tidewrack"]').scrollIntoViewIfNeeded();
    await page.locator('.sw-playlist[data-series-key="tidewrack"]').click();

    // a real destination change with real URL state
    await expect(page.locator('[data-role="series-page"]')).toBeVisible();
    await expect(page.locator('[data-role="series-page"] h1')).toHaveText("Tidewrack");
    const url = new URL(page.url());
    expect(url.searchParams.get("sw")).toBe("series");
    expect(url.searchParams.get("series")).toBe("tidewrack");
    await expect(page.locator('.sw-snav [data-nav-key="series"]')).toHaveAttribute("aria-current", "page");
    // it shows the series' works through the SAME shared plate
    await expect(page.locator('[data-role="series-works"] .sw-frame.plate').first()).toBeVisible();
    await page.screenshot({ path: shot("series-page-1440.png") });

    // a work inside opens the ordinary Work surface
    await page.locator('[data-role="series-works"] .sw-frame.plate').first().click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();

    // Back returns to the series page, not the wall
    await page.goBack();
    await expect(page.locator('[data-role="series-page"] h1')).toHaveText("Tidewrack");

    // and "All series" returns to the rack
    await page.getByRole("button", { name: "All series" }).click();
    await expect(page.locator(".sw-playlist")).toHaveCount(2);
    expect(new URL(page.url()).searchParams.get("series")).toBeNull();
  });

  test("a deep link lands directly on the opened Series", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false },
      "?sw=series&series=tidewrack");
    await expect(page.locator('[data-role="series-page"] h1')).toHaveText("Tidewrack");
  });
});

test.describe("R3 E — Work detail", () => {
  test("the frame is even on all four sides", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false });
    await openWork(page, "8102");
    const frame = await page.locator(".sw-wv-frame .matte").evaluate((el) => {
      const cs = getComputedStyle(el);
      const matte = el.getBoundingClientRect();
      const img = el.querySelector("img")!.getBoundingClientRect();
      return {
        pad: [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(parseFloat),
        gapTop: Math.round(img.top - matte.top),
        gapBottom: Math.round(matte.bottom - img.bottom),
        gapLeft: Math.round(img.left - matte.left),
        gapRight: Math.round(matte.right - img.right),
      };
    });
    record({ kind: "frame", ...frame });
    expect(new Set(frame.pad).size, "one padding on all four sides").toBe(1);
    expect(frame.pad[0]).toBeLessThanOrEqual(16);
    // the rendered gaps agree too — no inline-descender gap under the picture
    const gaps = [frame.gapTop, frame.gapBottom, frame.gapLeft, frame.gapRight];
    expect(Math.max(...gaps) - Math.min(...gaps), "an even frame").toBeLessThanOrEqual(1);
    await page.screenshot({ path: shot("work-frame-1440.png") });
  });

  test("the Story has its own reading panel and the plaque has real height", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussion: THREAD });
    await openWork(page, "8102");

    const story = await page.locator(".sw-wv-story").evaluate((el) => {
      const body = el.querySelector(".body") as HTMLElement;
      const stmt = el.querySelector(".stmt") as HTMLElement;
      const cs = getComputedStyle(body);
      const type = getComputedStyle(stmt);
      const metaFace = getComputedStyle(document.querySelector(".sw-wv-line")!).fontFamily.split(",")[0];
      return {
        panelBorder: parseFloat(cs.borderTopWidth), panelBg: cs.backgroundColor,
        overflowY: cs.overflowY, scrolls: body.scrollHeight > body.clientHeight,
        family: type.fontFamily.split(",")[0], size: parseFloat(type.fontSize),
        metaFace,
      };
    });
    record({ kind: "story", ...story });
    // a real display area, not one more paragraph
    expect(story.panelBorder).toBeGreaterThan(0);
    expect(story.panelBg).not.toBe("rgba(0, 0, 0, 0)");
    // long copy scrolls inside the panel instead of shoving the plaque down
    expect(story.overflowY).toBe("auto");
    expect(story.scrolls).toBe(true);
    // a warmer reading face, larger, and NOT the metadata font
    expect(story.family).toContain("Newsreader");
    expect(story.family).not.toBe(story.metaFace);
    expect(story.size).toBeGreaterThanOrEqual(19);

    const side = await page.locator(".sw-wv-side").boundingBox();
    record({ kind: "plaque", h: Math.round(side!.height) });
    expect(side!.height, "the information area takes real vertical space").toBeGreaterThan(560);
    await page.screenshot({ path: shot("work-story-1440.png") });
  });
});

test.describe("R3 F — regression across the matrix", () => {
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
      // the bubble stays inside the surface at every width
      const bubble = await page.locator(".sw-hang-bubble").boundingBox();
      expect(bubble!.x + bubble!.width).toBeLessThanOrEqual(vp.width + 1);
      await page.screenshot({ path: shot(`wall-${vp.name}.png`) });
    });
  }

  test("axe stays clean with the bubble open and on the Series page", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: true });
    await page.locator(".sw-hang-bubble").click();
    const open = await new AxeBuilder({ page }).include(".sw").analyze();
    record({ kind: "axe", surface: "bubble-open", violations: open.violations.map((v) => `${v.id}:${v.impact}`) });
    expect(open.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);

    await page.keyboard.press("Escape");
    await page.locator('.sw-playlist[data-series-key="tidewrack"]').scrollIntoViewIfNeeded();
    await page.locator('.sw-playlist[data-series-key="tidewrack"]').click();
    await expect(page.locator('[data-role="series-page"]')).toBeVisible();
    const series = await new AxeBuilder({ page }).include(".sw").analyze();
    record({ kind: "axe", surface: "series-page", violations: series.violations.map((v) => `${v.id}:${v.impact}`) });
    expect(series.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
  });

  test("the Series page adds no request beyond its own filtered page", async ({ page }) => {
    const log = { urls: [] as string[] };
    await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false }, "", log);
    const before = log.urls.length;
    await page.locator('.sw-playlist[data-series-key="tidewrack"]').scrollIntoViewIfNeeded();
    await page.locator('.sw-playlist[data-series-key="tidewrack"]').click();
    await expect(page.locator('[data-role="series-page"]')).toBeVisible();
    await page.waitForTimeout(400);
    const delta = log.urls.slice(before).filter((u) => u.includes("/showcase/"));
    record({ kind: "requests", phase: "open-series", calls: delta });
    // exactly ONE server-filtered works page — the rack's covers came from the
    // page already loaded, so no cover costs a request
    expect(delta).toHaveLength(1);
    expect(delta[0]).toContain("series=Tidewrack");
  });
});
