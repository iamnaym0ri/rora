import { fileURLToPath } from "node:url";
// Reader alternative layouts — certification for the three presentation roots.
//
// Fixture-only. It drives the REAL Reader host (readerArchiveBlock →
// readerLayoutRegistry → one root) against the canonical Reader endpoints with
// deterministic synthetic content, so every assertion below is measured from
// real computed geometry, a real request ledger and a real accessibility tree.
//
// Layer 1 — CANONICAL PARITY (Checkpoint B): the extracted Ink Archive root must
//           render byte-comparable computed geometry to what canonical rendered
//           before the host existed, and the bounded R-11 correction must hold.
// Layer 2 — ALTERNATIVE CERTIFICATION (Checkpoints C + D): each alternative at
//           all seven certified targets across the authority / destination /
//           dependency / content matrix.
// Layer 3 — REGISTRY + one-runtime proof.

import { expect, test, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";
import { horizontalOverflow, openReader } from "./reader-stabilization.fixture";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_DIR = path.resolve(
  HERE, "../../test-results/recipe-era/self-verse-variant-layer/layouts/reader-alternative-layouts-implementation-evidence/reader-layouts",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const EVIDENCE_FILE = path.join(EVIDENCE_DIR, "measurements.ndjson");
function record(entry: Record<string, unknown>) {
  fs.appendFileSync(EVIDENCE_FILE, `${JSON.stringify(entry)}\n`);
}

export const LAYOUT = {
  INK: "reader.layout.ink_archive.v1",
  ROOM: "reader.layout.reading_room.v1",
  BROAD: "reader.layout.broadsheet.v1",
} as const;

const ROOT_CLASS: Record<string, string> = {
  [LAYOUT.INK]: "rd-ink",
  [LAYOUT.ROOM]: "rd-reading-room",
  [LAYOUT.BROAD]: "rd-broadsheet",
};

const TARGETS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1280", width: 1280, height: 860 },
  { name: "1024", width: 1024, height: 820 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
  { name: "320", width: 320, height: 690 },
  // 200% zoom reflow: 1280 CSS px of device width at 2x = a 640 CSS-px viewport.
  { name: "zoom200-640", width: 640, height: 512 },
];

/**
 * Open the Reader with a specific server-projected layout. `null` omits the
 * coordinate entirely, which is the pre-existing-Verse case.
 */
async function openLayout(
  page: Page,
  layoutKey: string | null,
  viewport: { width: number; height: number },
  role: "owner" | "member" = "owner",
  options: Record<string, unknown> = {},
  query = "",
) {
  await openReader(
    page,
    viewport,
    role,
    { ...options, ...(layoutKey === null ? {} : { layoutKey }) } as never,
    query,
  );
  return page;
}

/* ════════════════════════════════════════════════════════════════════════
   Layer 3 — registry resolution
   ════════════════════════════════════════════════════════════════════════ */

test.describe("Reader layout registry", () => {
  test("an absent layout key resolves to canonical Ink Archive", async ({ page }) => {
    await openLayout(page, null, { width: 1440, height: 900 });
    await expect(page.locator(".rd")).toHaveAttribute("data-reader-layout", "ink_archive");
    await expect(page.locator(".rd-ink")).toHaveCount(1);
    await expect(page.locator(".rd-reading-room, .rd-broadsheet")).toHaveCount(0);
  });

  for (const [key, id] of Object.entries(LAYOUT)) {
    test(`a registered layout key mounts exactly one root (${key})`, async ({ page }) => {
      await openLayout(page, id, { width: 1440, height: 900 });
      await expect(page.locator(`.${ROOT_CLASS[id]}`)).toHaveCount(1);
      await expect(page.locator("[data-reader-surface='true']")).toHaveCount(1);
      await expect(page.locator("main#rd-main")).toHaveCount(1);
    });
  }

  test("an UNKNOWN stored layout fails closed to the typed unavailable surface", async ({ page }) => {
    await openLayout(page, "reader.layout.not_a_real_layout.v1", { width: 1440, height: 900 });
    await expect(page.locator("[data-role='reader-layout-unavailable']")).toBeVisible();
    // It must NOT silently repair to canonical, and it must not render a root.
    await expect(page.locator(".rd-ink, .rd-reading-room, .rd-broadsheet")).toHaveCount(0);
    await expect(page.locator(".rd")).toHaveAttribute("data-reader-layout", "unavailable");
    // No archive content is fabricated.
    await expect(page.locator("[data-role='worklist']")).toHaveCount(0);
  });

  test("a path-shaped stored layout cannot select a module", async ({ page }) => {
    await openLayout(page, "../roots/ReaderBroadsheetRoot.jsx", { width: 1440, height: 900 });
    await expect(page.locator("[data-role='reader-layout-unavailable']")).toBeVisible();
  });
});

/* ════════════════════════════════════════════════════════════════════════
   Layer 3 — one runtime, one request ledger, one timer set
   ════════════════════════════════════════════════════════════════════════ */

test.describe("Reader one-runtime ledger", () => {
  test("all three roots issue the SAME initial network ledger", async ({ page }) => {
    const ledgers: Record<string, string[]> = {};
    for (const [key, id] of Object.entries(LAYOUT)) {
      // A request LISTENER, not a route handler: route handlers run
      // last-registered-first and the fixture fulfils before a handler
      // registered here would ever see the call.
      const seen: string[] = [];
      const listener = (request: { url(): string }) => {
        try {
          const url = new URL(request.url());
          if (/\/verses\/\d+\//.test(url.pathname)) seen.push(url.pathname + url.search);
        } catch { /* opaque */ }
      };
      page.on("request", listener);
      await openLayout(page, id, { width: 1440, height: 900 });
      await page.waitForTimeout(1500);
      page.off("request", listener);
      ledgers[key] = seen.sort();
      record({ kind: "ledger", layout: id, calls: seen });
    }
    // EXACTLY ONE runtime resolution per mount in every root: a second root, a
    // second coordinator or a duplicated host mount would double it.
    for (const [key, calls] of Object.entries(ledgers)) {
      expect(calls.filter((c) => c.includes("/reader/runtime")).length, `runtime resolutions for ${key}`).toBe(1);
    }
    // And the ledgers are identical: no root adds, removes or reorders a call.
    expect(ledgers.ROOM, "Reading Room ledger vs canonical").toEqual(ledgers.INK);
    expect(ledgers.BROAD, "Broadsheet ledger vs canonical").toEqual(ledgers.INK);
  });

  test("the presence and refresh timers stay owned by the runtime, not a root", async ({ page }) => {
    // Both alternatives must inherit the canonical 25s presence / 30s
    // supplementary refresh cadence. Over a 6s window neither timer may fire,
    // which is what proves no root installed a faster one of its own.
    for (const id of [LAYOUT.ROOM, LAYOUT.BROAD]) {
      await openLayout(page, id, { width: 1440, height: 900 });
      await page.waitForTimeout(1500);
      const before: string[] = [];
      const listener = (request: { url(): string }) => {
        try {
          const url = new URL(request.url());
          if (/\/verses\/\d+\//.test(url.pathname)) before.push(url.pathname);
        } catch { /* opaque */ }
      };
      page.on("request", listener);
      await page.waitForTimeout(6000);
      page.off("request", listener);
      record({ kind: "timers", layout: id, callsIn6s: before });
      expect(before, `unexpected timer traffic for ${id}`).toEqual([]);
    }
  });
});

/* ════════════════════════════════════════════════════════════════════════
   Layer 1 + 2 — geometry floors at every certified target
   ════════════════════════════════════════════════════════════════════════ */

async function measureFloors(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector<HTMLElement>("[data-reader-surface='true']")!;
    const scrollers = Array.from(root.querySelectorAll<HTMLElement>("*")).filter((el) => {
      const style = getComputedStyle(el);
      const scrollable = /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
      return scrollable;
    });
    const overflowing = Array.from(root.querySelectorAll<HTMLElement>("*"))
      .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === "visible")
      .map((el) => `${el.tagName}.${el.className}`.slice(0, 120));
    return {
      docClient: document.documentElement.clientWidth,
      docScroll: document.documentElement.scrollWidth,
      rootScrollWidth: root.scrollWidth,
      rootClientWidth: root.clientWidth,
      mains: root.querySelectorAll("main").length,
      mainIds: Array.from(root.querySelectorAll("main")).map((m) => m.id),
      scrollerClasses: scrollers.map((el) => el.className).slice(0, 8),
      overflowing,
    };
  });
}

for (const [key, id] of Object.entries(LAYOUT)) {
  test.describe(`Reader ${key} geometry floors`, () => {
    for (const target of TARGETS) {
      test(`${key} at ${target.name}: no overflow, one main, one scroll owner`, async ({ page }) => {
        await openLayout(page, id, target);
        const floors = await measureFloors(page);
        const doc = await horizontalOverflow(page);
        record({ kind: "floors", layout: id, target: target.name, ...floors, doc });

        expect(doc.scroll, `${id} @${target.name} document horizontal overflow`).toBeLessThanOrEqual(doc.client);
        expect(floors.rootScrollWidth, `${id} @${target.name} root horizontal overflow`)
          .toBeLessThanOrEqual(floors.rootClientWidth + 1);
        expect(floors.mains, `${id} @${target.name} main landmark count`).toBe(1);
        expect(floors.mainIds, `${id} @${target.name} main id`).toEqual(["rd-main"]);
        expect(floors.overflowing, `${id} @${target.name} elements overflowing a visible box`).toEqual([]);
      });
    }

    test(`${key}: the launcher gutter is reserved where the puck lands`, async ({ page }) => {
      // The two alternative roots carry a 52–56px bar, and the global Command
      // puck is `position: fixed` at top 74px (tablets) / top 64px (phones) —
      // BELOW that bar on every compact band. A bar reserve there was dead
      // space, while the puck landed on the work toolbar's trailing action. So:
      // desktop keeps the chrome reserve; on phones the reserve is asserted on
      // the row the puck actually covers. The canonical Ink Archive's stacked
      // mast still carries the puck itself at every width.
      const chromeReserve = async () => page.evaluate(() => {
        const chrome = document.querySelector<HTMLElement>(
          ".rd-chrome, .rb-ribbon, .ra-topbar, .ra-ihead",
        );
        if (!chrome) return null;
        const style = getComputedStyle(chrome);
        return { padRight: parseFloat(style.paddingRight), cls: chrome.className };
      });
      const alternative = /reading_room|broadsheet/.test(id);
      for (const target of [TARGETS[0], TARGETS[4], TARGETS[5]]) {
        await openLayout(page, id, target);
        const clearance = await chromeReserve();
        record({ kind: "launcher-clearance", layout: id, target: target.name, clearance });
        if (clearance && !/ra-ihead/.test(clearance.cls) && !(alternative && target.width <= 640)) {
          // The launcher puck is 48px at right:16 (44 at right:12 on phones).
          expect(clearance.padRight, `${id} @${target.name} launcher reserve`).toBeGreaterThanOrEqual(60);
        }
      }
      if (!alternative) return;
      for (const target of [TARGETS[4], TARGETS[5]]) {
        await openLayout(page, id, target, "owner", {}, "?section=archive&work=9001");
        const bar = await page.evaluate(() => {
          const el = document.querySelector<HTMLElement>(".rd-rv-topline .rd-rv-bar");
          return el ? { padRight: parseFloat(getComputedStyle(el).paddingRight) } : null;
        });
        record({ kind: "launcher-clearance", layout: id, target: target.name, clearance: bar });
        expect(bar?.padRight ?? 0, `${id} @${target.name} toolbar launcher reserve`).toBeGreaterThanOrEqual(56);
      }
    });
  });
}

/* ════════════════════════════════════════════════════════════════════════
   Layer 1 — the bounded canonical R-11 correction
   ════════════════════════════════════════════════════════════════════════ */

test.describe("Canonical Ink Archive R-11 closure", () => {
  for (const target of [{ name: "390", width: 390, height: 844 }, { name: "320", width: 320, height: 690 }]) {
    test(`title and action rectangles do not overlap at ${target.name}`, async ({ page }) => {
      await openLayout(page, LAYOUT.INK, target);
      const boxes = await page.evaluate(() => {
        const title = document.querySelector<HTMLElement>(".rd-chrome .nm")!;
        const acts = document.querySelector<HTMLElement>(".rd-chrome .rd-mast-acts")!;
        const t = title.getBoundingClientRect();
        const a = acts.getBoundingClientRect();
        const overlapX = Math.max(0, Math.min(t.right, a.right) - Math.max(t.left, a.left));
        const overlapY = Math.max(0, Math.min(t.bottom, a.bottom) - Math.max(t.top, a.top));
        return { t: { ...t.toJSON() }, a: { ...a.toJSON() }, overlapX, overlapY };
      });
      record({ kind: "r11-overlap", target: target.name, ...boxes });
      // Rectangles overlap only if they intersect on BOTH axes.
      expect(Math.min(boxes.overlapX, boxes.overlapY), `R-11 overlap at ${target.name}`).toBe(0);
    });

    test(`no mast control label clips at ${target.name}`, async ({ page }) => {
      await openLayout(page, LAYOUT.INK, target);
      const clipped = await page.evaluate(() => {
        const controls = Array.from(document.querySelectorAll<HTMLElement>(
          ".rd-chrome .rd-nav button, .rd-chrome .rd-mastbtn, .rd-chrome .rd-iconbtn",
        ));
        return controls
          .map((el) => ({
            label: (el.textContent || "").trim().slice(0, 40),
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
          }))
          .filter((row) => row.scrollWidth > row.clientWidth + 1);
      });
      record({ kind: "r11-clip", target: target.name, clipped });
      expect(clipped, `clipped mast controls at ${target.name}`).toEqual([]);
    });
  }

  test("desktop and tablet canonical composition is unchanged", async ({ page }) => {
    for (const target of [TARGETS[0], TARGETS[1], TARGETS[2], TARGETS[3]]) {
      await openLayout(page, LAYOUT.INK, target);
      const shape = await page.evaluate(() => {
        const chrome = document.querySelector<HTMLElement>(".rd-chrome")!;
        const page_ = document.querySelector<HTMLElement>(".rd-page")!;
        const cs = getComputedStyle(chrome);
        const ps = getComputedStyle(page_);
        return {
          chromeDisplay: cs.display,
          chromeAreas: cs.gridTemplateAreas,
          chromeMinHeight: cs.minHeight,
          chromePadding: `${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`,
          chromeSticky: cs.position,
          pageWidth: ps.width,
          pageMaxWidth: ps.maxWidth,
          pagePadding: `${ps.paddingTop} ${ps.paddingRight} ${ps.paddingBottom} ${ps.paddingLeft}`,
        };
      });
      record({ kind: "canonical-parity", target: target.name, ...shape });
      expect(shape.chromeDisplay).toBe("grid");
      expect(shape.chromeSticky).toBe("sticky");
      expect(shape.chromeMinHeight).toBe("104px");
      // The two-row tablet composition survives; the three-row phone
      // composition is the ONLY recomposition this pass introduces.
      if (target.width > 900) expect(shape.chromeAreas).toBe("none");
      else expect(shape.chromeAreas).toContain("title actions");
    }
  });
});

/* ════════════════════════════════════════════════════════════════════════
   Layer 2 — alternative composition truth
   ════════════════════════════════════════════════════════════════════════ */

test.describe("Reading Room composition", () => {
  test("the standing index owns the left edge at every desktop band", async ({ page }) => {
    for (const target of [TARGETS[0], TARGETS[1], TARGETS[2]]) {
      await openLayout(page, LAYOUT.ROOM, target);
      const index = page.locator(".ra-index");
      await expect(index).toBeVisible();
      const width = await index.evaluate((el) => Math.round(el.getBoundingClientRect().width));
      const expected = target.width >= 1360 ? 300 : target.width >= 1180 ? 276 : 238;
      record({ kind: "room-index", target: target.name, width, expected });
      expect(width, `index width @${target.name}`).toBe(expected);
      // The canvas — not the index column — is the normal scroll owner.
      await expect(page.locator(".ra-canvas.rd-scroll")).toHaveCount(1);
    }
  });

  test("the spread carries a persistent context column at 1440 and 1280", async ({ page }) => {
    for (const target of [TARGETS[0], TARGETS[1]]) {
      await openLayout(page, LAYOUT.ROOM, target);
      const cols = await page.locator(".ra-spread").evaluate((el) => getComputedStyle(el).gridTemplateColumns);
      record({ kind: "room-spread", target: target.name, cols });
      expect(cols.split(" ").length).toBe(2);
      await expect(page.locator(".ra-ctx [data-role='curator-card']")).toBeVisible();
      await expect(page.locator(".ra-ctx .rd-note-board")).toBeVisible();
      await expect(page.locator(".ra-ctx [data-role='reference-rail']")).toBeVisible();
    }
  });

  test("below 980 the index becomes a summoned modal sheet with the shared dialog contract", async ({ page }) => {
    await openLayout(page, LAYOUT.ROOM, TARGETS[3]);
    await expect(page.locator(".ra-index")).toHaveCount(0);
    // Scoped to the identity row: the archive's own content legitimately
    // contains a resource named "Field Recording Index".
    const trigger = page.locator(".ra-topbar").getByRole("button", { name: "Index", exact: true });
    await trigger.click();
    const sheet = page.getByRole("dialog", { name: "Archive index" });
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("aria-modal", "true");
    // The background is inert while the sheet is open.
    const inert = await page.evaluate(() =>
      Array.from(document.querySelectorAll("[data-reader-surface='true'] > *"))
        .filter((el) => el.hasAttribute("inert")).length);
    expect(inert).toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    // Focus returns to the exact trigger.
    await expect(trigger).toBeFocused();
  });

  test("the phone dock bar carries the controls and the identity row carries only the title", async ({ page }) => {
    for (const target of [TARGETS[4], TARGETS[5]]) {
      await openLayout(page, LAYOUT.ROOM, target);
      await expect(page.locator(".ra-dockbar")).toBeVisible();
      const topbarControls = await page.locator(".ra-topbar button").count();
      record({ kind: "room-phone", target: target.name, topbarControls });
      expect(topbarControls, `phone identity row controls @${target.name}`).toBe(0);
      const clipped = await page.evaluate(() => Array.from(
        document.querySelectorAll<HTMLElement>(".ra-dockbar .rd-mastbtn"),
      ).filter((el) => el.scrollWidth > el.clientWidth + 1).length);
      expect(clipped, `clipped dock controls @${target.name}`).toBe(0);
    }
  });

  test("opening a work swaps the canvas and the index stays", async ({ page }) => {
    await openLayout(page, LAYOUT.ROOM, TARGETS[0]);
    await page.locator(".rd-work-open").first().click();
    await expect(page.locator(".rd-readerview")).toBeVisible();
    await expect(page.locator(".ra-index")).toBeVisible();
    // A topic is still one control away from inside a work.
    await expect(page.locator(".ra-index .rd-vtx").first()).toBeVisible();
  });
});

test.describe("Broadsheet composition", () => {
  test("the lead stage and Begin reading are in the first viewport", async ({ page }) => {
    await openLayout(page, LAYOUT.BROAD, TARGETS[0]);
    const begin = page.getByRole("button", { name: /Begin reading/ });
    await expect(begin).toBeVisible();
    const box = await begin.boundingBox();
    record({ kind: "broad-begin", box });
    expect(box!.y + box!.height).toBeLessThanOrEqual(TARGETS[0].height);
    // The identity strip FOLLOWS the lead rather than preceding it.
    const order = await page.evaluate(() => {
      const stage = document.querySelector(".rb-stage");
      const strip = document.querySelector(".rb-idstrip");
      if (!stage || !strip) return null;
      return stage.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING ? "strip-after" : "strip-before";
    });
    expect(order).toBe("strip-after");
  });

  test("the catalogue steps 3 → 2 → 1 columns", async ({ page }) => {
    const expected: Array<[number, number]> = [[1440, 3], [1280, 3], [1024, 2], [768, 2], [390, 1], [320, 1]];
    for (const [width, cols] of expected) {
      await openLayout(page, LAYOUT.BROAD, { width, height: 900 });
      const rendered = await page.locator(".rb-cols").getAttribute("data-columns");
      const tracks = await page.locator(".rb-cols").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
      record({ kind: "broad-columns", width, rendered, tracks, expected: cols });
      expect(Number(rendered), `catalogue columns @${width}`).toBe(cols);
      expect(tracks, `catalogue grid tracks @${width}`).toBe(cols);
    }
  });

  test("the ribbon is the only standing chrome and wraps rather than shrinking at 320", async ({ page }) => {
    await openLayout(page, LAYOUT.BROAD, TARGETS[5]);
    const wrap = await page.locator(".rb-ribbon").evaluate((el) => getComputedStyle(el).flexWrap);
    expect(wrap).toBe("wrap");
    const clipped = await page.evaluate(() => Array.from(
      document.querySelectorAll<HTMLElement>(".rb-ribbon .rd-mastbtn"),
    ).filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => (el.textContent || "").trim()));
    record({ kind: "broad-ribbon-320", wrap, clipped });
    expect(clipped).toEqual([]);
  });

  test("an open work is a takeover with a continuation, and Focus is still distinct", async ({ page }) => {
    await openLayout(page, LAYOUT.BROAD, TARGETS[0]);
    await page.getByRole("button", { name: /Begin reading/ }).click();
    await expect(page.locator(".rb-read .rd-readerview")).toBeVisible();
    await expect(page.locator(".rb-next")).toBeVisible();
    // The ribbon still states where the reader is.
    await expect(page.locator(".rb-crumb")).toContainText("Reading");
    // Focus is the SHARED modal reading state, visibly different from the
    // takeover: it is fixed, full-viewport, and it hides the continuation.
    const focusBtn = page.getByRole("button", { name: /Focus/ }).first();
    if (await focusBtn.count()) {
      await focusBtn.click();
      const focused = page.locator(".rd-readerview.focus");
      await expect(focused).toBeVisible();
      const pos = await focused.evaluate((el) => getComputedStyle(el).position);
      expect(pos).toBe("fixed");
    }
  });

  test("the summoned index reaches every room and topic", async ({ page }) => {
    await openLayout(page, LAYOUT.BROAD, TARGETS[0]);
    await page.getByRole("button", { name: "Index", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Archive index" });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator(".rb-ixrow")).toHaveCount(6); // 5 rooms (owner) + profile
    await expect(sheet.locator(".rd-vtx").first()).toBeVisible();
    await sheet.getByRole("button", { name: /References/ }).first().click();
    await expect(page.locator("[data-role='reference-shelf']")).toBeVisible();
  });
});

/* ════════════════════════════════════════════════════════════════════════
   Layer 2 — authority, destinations and dependency states in every root
   ════════════════════════════════════════════════════════════════════════ */

const SECTIONS = ["archive", "saved", "references", "curator", "archived"];

for (const [key, id] of Object.entries(LAYOUT)) {
  test.describe(`${key} destinations and states`, () => {
    test(`every destination renders and is deep-linkable (${key})`, async ({ page }) => {
      for (const section of SECTIONS) {
        await openLayout(page, id, TARGETS[0], "owner", {}, `?section=${section}`);
        await expect(page.locator("main#rd-main")).toBeVisible();
        const rendered = await page.evaluate(() => document.querySelector("main#rd-main")!.textContent!.length);
        record({ kind: "destination", layout: id, section, textLength: rendered });
        expect(rendered).toBeGreaterThan(40);
      }
    });

    test(`a member sees no owner-only destination or control (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[0], "member");
      await expect(page.getByRole("button", { name: /New work/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^Archived$/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /Edit archive identity/ })).toHaveCount(0);
    });

    test(`scoped Works failure keeps identity and the other regions (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[0], "owner", { worksFail: true });
      await expect(page.locator(".rd-scoped-error").first()).toBeVisible();
      // Identity resolved first and survives.
      await expect(page.locator("[data-role='masthead']")).toBeVisible();
      // The curator is an independent region and is unaffected.
      await expect(page.locator("[data-role='curator-card']")).toBeVisible();
      // Both alternatives additionally keep the reference apparatus on the
      // archive itself — the Reading Room in its context column, the Broadsheet
      // in its Sources colophon. Canonical reaches References as a destination,
      // so it renders no rail here and none is asserted.
      if (id !== LAYOUT.INK) {
        await expect(page.locator("[data-role='reference-rail']").first()).toBeVisible();
      }
    });

    test(`a loading archive never claims to be empty (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[0], "owner", { holdWorks: true, holdResources: true });
      await expect(page.locator(".rd-skel").first()).toBeVisible();
      await expect(page.locator("text=No works published yet")).toHaveCount(0);
    });

    test(`an empty archive keeps the owner's next action (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[0], "owner", { emptyWorks: true, emptyResources: true });
      const firstRun = page.locator('[data-role="reader-first-run"]');
      await expect(firstRun).toBeVisible();
      await expect(firstRun.getByRole("button", { name: /Publish the first work/ })).toBeVisible();
      await expect(page.locator('[data-role="reader-setup"]')).toHaveCount(0);
    });

    test(`a fatal runtime failure keeps the shell and states the truth (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[0], "owner", { runtimeFail: true, worksFail: true });
      await expect(page.locator("[data-role='reader-fatal']")).toBeVisible();
      await expect(page.locator("main#rd-main")).toHaveCount(1);
    });
  });
}

/* ════════════════════════════════════════════════════════════════════════
   Layer 2 — automated accessibility, every root
   ════════════════════════════════════════════════════════════════════════ */

async function scan(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).include("[data-reader-surface='true']").analyze();
  const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  record({
    kind: "axe", surface: label,
    ids: blocking.map((v) => `${v.id}(${v.impact}) x${v.nodes.length}`),
    all: results.violations.map((v) => `${v.id}:${v.impact}`),
  });
  expect(blocking.map((v) => `${label}: ${v.id} [${v.impact}] ${v.nodes.length} node(s)`)).toEqual([]);
}

for (const [key, id] of Object.entries(LAYOUT)) {
  test.describe(`${key} accessibility`, () => {
    test(`owner archive at 1440 (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[0], "owner");
      await scan(page, `${key}-owner-1440`);
    });
    test(`member archive at 390 (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[4], "member");
      await scan(page, `${key}-member-390`);
    });
    test(`empty archive (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[0], "owner", { emptyWorks: true, emptyResources: true });
      await scan(page, `${key}-empty-1440`);
    });
    test(`open work (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[0], "owner", {}, "?section=archive&work=9001");
      await scan(page, `${key}-work-1440`);
    });
    test(`curator page (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[0], "owner", {}, "?section=curator");
      await scan(page, `${key}-curator-1440`);
    });
    test(`references room (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[0], "owner", {}, "?section=references");
      await scan(page, `${key}-references-1440`);
    });
    test(`200% zoom reflow (${key})`, async ({ page }) => {
      await openLayout(page, id, TARGETS[6], "owner");
      await scan(page, `${key}-zoom200`);
    });
  });
}

/* ════════════════════════════════════════════════════════════════════════
   Layer 2 — index sheets, coarse floors, reduced motion
   ════════════════════════════════════════════════════════════════════════ */

test.describe("Reader alternative index sheets", () => {
  test.use({ hasTouch: true });

  test("coarse targets clear 44px in both alternatives", async ({ page }) => {
    for (const id of [LAYOUT.ROOM, LAYOUT.BROAD]) {
      for (const target of [TARGETS[2], TARGETS[3], TARGETS[4], TARGETS[5]]) {
        await openLayout(page, id, target);
        const small = await page.evaluate(() => {
          const sel = ".rd-mastbtn, .rd-btn, .rd-iconbtn, .rd-chip, .rd-alink, .ra-ix, .rd-vtx, .rb-ixrow, .rb-alsoe, .rd-curmini";
          return Array.from(document.querySelectorAll<HTMLElement>(sel))
            .filter((el) => el.offsetParent !== null)
            .map((el) => ({ cls: el.className, h: Math.round(el.getBoundingClientRect().height) }))
            .filter((row) => row.h > 0 && row.h < 44);
        });
        record({ kind: "coarse", layout: id, target: target.name, small });
        expect(small, `sub-44px targets for ${id} @${target.name}`).toEqual([]);
      }
    }
  });
});

test.describe("Reader alternative reduced motion", () => {
  test("the Broadsheet rise and the sheet slide are removed, not shortened", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openLayout(page, LAYOUT.BROAD, TARGETS[0]);
    const emulated = await page.evaluate(() =>
      window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    expect(emulated, "the harness must emulate reduced motion").toBe(true);

    await page.getByRole("button", { name: /Begin reading/ }).click();
    const anim = await page.locator(".rb-read").evaluate((el) => getComputedStyle(el).animationName);
    expect(anim, "the stage→reading rise must be REMOVED, not shortened").toBe("none");

    await page.locator(".rb-ribbon").getByRole("button", { name: "Index", exact: true }).click();
    const sheetAnim = await page.locator(".rd-note.rd-sheet").evaluate((el) => getComputedStyle(el).animationName);
    record({ kind: "reduced-motion", riseAnim: anim, sheetAnim });
    expect(sheetAnim, "the sheet slide must be REMOVED, not shortened").toBe("none");
  });

  test("no Reader animation runs in either alternative", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
    for (const id of [LAYOUT.ROOM, LAYOUT.BROAD]) {
      await openLayout(page, id, TARGETS[0]);
      const animated = await page.evaluate(() =>
        Array.from(document.querySelectorAll("[data-reader-surface='true'] *"))
          .filter((el) => {
            const style = getComputedStyle(el);
            return style.animationName !== "none" && parseFloat(style.animationDuration) > 0;
          })
          .map((el) => `${el.className}: ${getComputedStyle(el).animationName}`));
      record({ kind: "reduced-motion-sweep", layout: id, animated });
      expect(animated, `${id} still animates under reduced motion`).toEqual([]);
    }
  });
});
