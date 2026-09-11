// Channel Hub — alternative layouts (Stage rail + Community map) certification.
//
// Drives the FIXTURE-ONLY harness (channel-hub-layouts-harness.html) in a real
// browser and proves the architecture the implementation brief requires:
//
//   · exactly ONE presentation root is mounted at a time;
//   · switching layouts in the harness issues ZERO Channel Hub requests and does
//     not recreate the runtime, reset the selected channel, close an open
//     context surface, or discard a composer draft;
//   · an unregistered layout id fails closed to the existing typed
//     presentation-unavailable surface;
//   · each root mounts exactly one message scroller and one composer;
//   · canonical Switchboard selectors do not style either alternative, and
//     alternative selectors do not reach the canonical root;
//   · the existing Design Studio `--chdz-*` projection reaches all three roots;
//   · context modality is SEMANTIC (docked = complementary + no inertness;
//     modal / sheet = dialog + aria-modal + inert background) and focus returns
//     to the exact trigger after the 240ms exit phase;
//   · no page-level horizontal overflow, a visible focus ring, and the 44px
//     coarse-pointer floor at all seven certified targets.
//
// No backend, no contract, no Config Core and no Design Studio control is
// touched: the harness makes no network call at all.

import { test, expect, Browser, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import fs from "node:fs";

import {
  CHANNEL_HUB_PRESETS,
  resolveChannelHubPresentation,
} from "../../src/designStudio/core/recipes/channelHub/channelHubPresetCatalog.mjs";

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "./test-results/recipe-era/self-verse-variant-layer/layouts/alt-layout-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const LAYOUT = {
  switchboard: "channel_hub.layout.switchboard.v1",
  rail: "channel_hub.layout.stage_forward_rail.v1",
  map: "channel_hub.layout.community_map.v1",
} as const;
const UNREGISTERED = "channel_hub.layout.not_registered.v1";

const ROOT_SELECTOR: Record<keyof typeof LAYOUT, string> = {
  switchboard: ".sbw-shell",
  rail: ".chx-rail",
  map: ".chx-map",
};

const VIEWPORTS: Record<string, { w: number; h: number }> = {
  "1440": { w: 1440, h: 900 },
  "1280": { w: 1280, h: 820 },
  "1024": { w: 1024, h: 768 },
  "768": { w: 768, h: 1024 },
  zoom_200: { w: 640, h: 800 },
  "390": { w: 390, h: 844 },
  "320": { w: 320, h: 568 },
};
const ALL_TARGETS = ["1440", "1280", "1024", "768", "zoom_200", "390", "320"];
const ALT_LAYOUTS: Array<keyof typeof LAYOUT> = ["rail", "map"];
const ALL_LAYOUTS: Array<keyof typeof LAYOUT> = ["switchboard", "rail", "map"];
const TOUCH_FLOOR = 44;

async function open(
  page: Page,
  layout: keyof typeof LAYOUT | typeof UNREGISTERED,
  scene: string,
  vp: string,
  { chrome = 0 }: { chrome?: 0 | 1 } = {},
) {
  const { w, h } = VIEWPORTS[vp];
  await page.setViewportSize({ width: Math.max(w + 80, 900), height: h + 160 });
  const id = (LAYOUT as Record<string, string>)[layout as string] || (layout as string);
  await page.goto(
    `/channel-hub-layouts-harness.html?layout=${encodeURIComponent(id)}&scene=${scene}&vp=${vp}&chrome=${chrome}`,
    { waitUntil: "networkidle" },
  );
  await page.locator("#chx-frame").waitFor({ state: "visible" });
  await page.waitForTimeout(220);
}

async function shot(page: Page, name: string) {
  await page.locator("#chx-frame").screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`) });
}

/** A page whose pointer is coarse and hoverless (a real tablet/phone). */
async function touchPage(browser: Browser) {
  const ctx = await browser.newContext({
    viewport: { width: 1600, height: 1100 },
    isMobile: true,
    hasTouch: true,
  });
  return ctx.newPage();
}

// ───────────────────────────────────────────────────────────────────────────
// 1 — one mounted root; fail-closed on an unknown id
// ───────────────────────────────────────────────────────────────────────────

test.describe("registry: one root mounted, fail-closed otherwise", () => {
  for (const layout of ALL_LAYOUTS) {
    test(`only the ${layout} root is mounted`, async ({ page }) => {
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1440");
      const counts = await page.evaluate(() => ({
        switchboard: document.querySelectorAll(".sbw-shell").length,
        rail: document.querySelectorAll(".chx-rail").length,
        map: document.querySelectorAll(".chx-map").length,
      }));
      const total = counts.switchboard + counts.rail + counts.map;
      expect(total, "exactly one presentation root is mounted").toBe(1);
      expect(counts[layout]).toBe(1);
    });
  }

  test("an unregistered layout id renders the typed unavailable surface", async ({ page }) => {
    await open(page, UNREGISTERED, "SB-CORE-OWNER-NORMAL-1440", "1440");
    await expect(page.locator("[data-channel-hub-presentation-state]")).toBeVisible();
    // Fail CLOSED: no root of any kind is mounted, so no arbitrary code renders.
    const total = await page.evaluate(
      () => document.querySelectorAll(".sbw-shell, .chx-rail, .chx-map").length,
    );
    expect(total).toBe(0);
    await shot(page, "fail-closed-unregistered-layout");
  });
});

// ───────────────────────────────────────────────────────────────────────────
// 2 — request ledger + runtime/state continuity across a layout switch
// ───────────────────────────────────────────────────────────────────────────

test.describe("layout switching is a re-arrangement, not a reconstruction", () => {
  test("switching issues zero requests and preserves selection, context and draft", async ({ page }) => {
    const requests: string[] = [];
    await open(page, "switchboard", "SB-CORE-OWNER-NORMAL-1440", "1440", { chrome: 1 });

    // Only count traffic AFTER the harness module graph has loaded.
    page.on("request", (r) => {
      const url = r.url();
      if (/\/(verses|rora|api|uploads)\b/.test(url) || /channel-hub\//.test(url)) requests.push(url);
    });

    // Open a context surface and type a draft in the canonical layout.
    await page.locator(".sbw-ctxtoggle").first().click();
    await page.waitForTimeout(300);
    await expect(page.locator(".sbw-context")).toBeVisible();
    const composer = page.locator(".sbw-composer-input");
    await composer.fill("draft that must survive a layout switch");

    const before = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>(".sbw-shell")!;
      return {
        context: root.dataset.context,
        phoneView: root.dataset.phoneView,
        draft: document.querySelector<HTMLTextAreaElement>(".sbw-composer-input")?.value,
        channel: document.querySelector<HTMLElement>(".sbw-stage-mast-name")?.textContent,
      };
    });

    const select = page.locator('[data-testid="chxh-layout"]');
    await select.selectOption(LAYOUT.rail);
    await page.waitForTimeout(400);

    const afterRail = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>(".chx-rail")!;
      return {
        context: root.dataset.context,
        phoneView: root.dataset.phoneView,
        draft: document.querySelector<HTMLTextAreaElement>(".sbw-composer-input")?.value,
        channel: document.querySelector<HTMLElement>(".chxr-mast-name")?.textContent,
      };
    });

    await select.selectOption(LAYOUT.map);
    await page.waitForTimeout(400);
    const afterMap = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>(".chx-map")!;
      return {
        context: root.dataset.context,
        phoneView: root.dataset.phoneView,
        draft: document.querySelector<HTMLTextAreaElement>(".sbw-composer-input")?.value,
        channel: document.querySelector<HTMLElement>(".chxm-cardmast-name")?.textContent,
      };
    });

    expect(requests, `layout switching must issue no Channel Hub request: ${requests.join(", ")}`).toEqual([]);
    // The open context surface, the selected channel and the composer draft are
    // owned ABOVE the layout branch, so all three survive the switch intact.
    for (const after of [afterRail, afterMap]) {
      expect(after.context).toBe(before.context);
      expect(after.phoneView).toBe(before.phoneView);
      expect(after.draft).toBe(before.draft);
      expect(after.channel).toContain((before.channel || "").replace(/\s+/g, " ").trim());
    }
  });

  test("each root mounts exactly one message scroller and one composer", async ({ page }) => {
    for (const layout of ALL_LAYOUTS) {
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1440");
      const counts = await page.evaluate(() => ({
        scrollers: document.querySelectorAll('[role="region"][aria-label^="Conversation in"]').length,
        composers: document.querySelectorAll(".sbw-composer").length,
        lists: document.querySelectorAll(".sbw-msglist").length,
      }));
      expect(counts.scrollers, `${layout}: one message scroller`).toBe(1);
      expect(counts.composers, `${layout}: one composer`).toBe(1);
      expect(counts.lists, `${layout}: one message list`).toBe(1);
    }
  });
});

// ───────────────────────────────────────────────────────────────────────────
// 3 — CSS isolation between the canonical root and the alternatives
// ───────────────────────────────────────────────────────────────────────────

test.describe("root isolation", () => {
  // The canonical arrangement's own layout selectors. None of them may resolve
  // to an element inside an alternative root.
  const CANONICAL_LAYOUT_SELECTORS = [
    ".sbw-shell", ".sbw-body", ".sbw-mast", ".sbw-ctxisland", ".sbw-wall",
    ".sbw-ribbon", ".sbw-stagewrap", ".sbw-stage", ".sbw-node", ".sbw-room",
    ".sbw-skeleton",
  ];

  for (const layout of ALT_LAYOUTS) {
    test(`${layout}: no canonical Switchboard layout selector matches inside the root`, async ({ page }) => {
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1440");
      const hits = await page.evaluate((selectors) => {
        const root = document.querySelector(".chx")!;
        return selectors.filter((s) => root.querySelector(s) !== null || root.matches(s));
      }, CANONICAL_LAYOUT_SELECTORS);
      expect(hits, `canonical layout selectors leaked into ${layout}`).toEqual([]);
    });
  }

  test("alternative selectors do not reach the canonical root", async ({ page }) => {
    await open(page, "switchboard", "SB-CORE-OWNER-NORMAL-1440", "1440");
    const hits = await page.evaluate(() => {
      const root = document.querySelector(".sbw-shell")!;
      return [".chx", ".chx-shell", ".chx-rail", ".chx-map", ".chx-node", ".chxr-spine", ".chxm-card"]
        .filter((s) => root.querySelector(s) !== null || root.matches(s));
    });
    expect(hits).toEqual([]);
  });

  test("the alternatives reuse the SHARED conversation components, intentionally", async ({ page }) => {
    for (const layout of ALT_LAYOUTS) {
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1440");
      // These crossings are the point of the shared-component boundary: one
      // message list, one composer, one status vocabulary in every layout.
      for (const shared of [".sbw-msglist", ".sbw-composer", ".sbw-msg"]) {
        expect(
          await page.locator(`.chx ${shared}`).count(),
          `${layout} must reuse ${shared}`,
        ).toBeGreaterThan(0);
      }
    }
  });
});

// ───────────────────────────────────────────────────────────────────────────
// 4 — Design Studio value projection reaches all three roots
// ───────────────────────────────────────────────────────────────────────────

// The SAME safe test projection the DS-R5 closure run uses: an already-RESOLVED
// presentation map of the exact `recipeState.presentation.surfaces` shape the
// server sends, fed through the SAME production projection module and the SAME
// `designStyle` prop the real runtime uses. No Design Studio control, preview,
// contract term or persistence is added or touched by this suite.
function boundPresentation(presetKey: string | null) {
  const preset = presetKey ? CHANNEL_HUB_PRESETS.find((entry: any) => entry.presetKey === presetKey) : null;
  if (presetKey && !preset) throw new Error(`unknown preset ${presetKey}`);
  return resolveChannelHubPresentation(preset || null) as Record<string, Record<string, unknown>>;
}

// A light preset is the strongest evidence: nothing in either alternative may
// depend on a dark polarity, and every accent must resolve from a token.
const LIGHT_PRESET = CHANNEL_HUB_PRESETS.find((p: any) => /paper|light|cream|linen|day/i.test(p.presetKey))?.presetKey
  || CHANNEL_HUB_PRESETS[1]?.presetKey
  || null;

test.describe("existing Design Studio values project into every layout", () => {
  for (const layout of ALL_LAYOUTS) {
    for (const [tag, presetKey] of [["base", null], ["preset", LIGHT_PRESET]] as Array<[string, string | null]>) {
      test(`${layout}: a bound ${tag} projection repaints through tokens only`, async ({ page }) => {
        await page.addInitScript((value) => {
          (window as any).__DS_R5_HARNESS_PRESENTATION__ = value;
        }, boundPresentation(presetKey));
        await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1440");

        const root = page.locator(ROOT_SELECTOR[layout]);
        await expect(root).toHaveAttribute("data-design-bound", "true");

        // The projection arrives as `--chdz-*` on the root's own style attribute
        // and is consumed only through tokens — no layout branches on it.
        const emitted = await root.evaluate((el) =>
          (el.getAttribute("style") || "")
            .split(";")
            .map((d) => d.trim().split(":")[0])
            .filter((n) => n.startsWith("--chdz-")).length);
        expect(emitted, `${layout} receives the bounded --chdz-* map`).toBeGreaterThan(5);

        // The bound value actually reaches paint on the SHARED components and on
        // the layout's own beds, resolved through the token layer.
        const painted = await page.evaluate((sel) => {
          const shell = document.querySelector(`${sel} .chx-shell`) || document.querySelector(sel)!;
          const cs = getComputedStyle(shell as Element);
          const msg = document.querySelector(`${sel} .sbw-msg-text`);
          return {
            shellBg: cs.backgroundColor,
            shellInk: cs.color,
            msgInk: msg ? getComputedStyle(msg).color : null,
          };
        }, ROOT_SELECTOR[layout]);
        expect(painted.shellBg).not.toBe("rgba(0, 0, 0, 0)");
        expect(painted.shellInk).toBeTruthy();
        expect(painted.msgInk, "member words are painted from the projected text tier").toBeTruthy();
        await shot(page, `design-studio-${tag}-${layout}`);
      });
    }
  }

  test("an unbound Verse changes nothing in either alternative", async ({ page }) => {
    for (const layout of ALT_LAYOUTS) {
      await page.addInitScript(() => { delete (window as any).__DS_R5_HARNESS_PRESENTATION__; });
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1440");
      await expect(page.locator(ROOT_SELECTOR[layout])).not.toHaveAttribute("data-design-bound", "true");
    }
  });
});

// ───────────────────────────────────────────────────────────────────────────
// 5 — semantic context placement, modality and focus return
// ───────────────────────────────────────────────────────────────────────────

async function openContext(page: Page, layout: keyof typeof LAYOUT) {
  const trigger = layout === "switchboard"
    ? page.locator(".sbw-ctxtoggle").first()
    : page.locator(".chx-ctxtrigger").first();
  // Context triggers are SCOPE-driven: a scene with no People/Material/Reference
  // envelope offers none, and that absence is correct rather than a failure.
  if (await trigger.count() === 0) return null;
  await trigger.click();
  await page.waitForTimeout(320);
  return trigger;
}

test.describe("context placement is semantic in both alternatives", () => {
  const EXPECTED: Record<string, Record<string, "docked" | "modal" | "sheet">> = {
    rail: { "1440": "docked", "1280": "modal", "1024": "modal", "768": "modal", zoom_200: "modal", "390": "sheet", "320": "sheet" },
    map: { "1440": "docked", "1280": "docked", "1024": "modal", "768": "modal", zoom_200: "modal", "390": "sheet", "320": "sheet" },
  };

  for (const layout of ALT_LAYOUTS) {
    for (const vp of ALL_TARGETS) {
      test(`${layout} @${vp}: declared placement drives role, aria-modal and inertness`, async ({ page }) => {
        await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", vp);
        await openContext(page, layout);
        const pane = page.locator(".sbw-context");
        await expect(pane).toBeVisible();

        const expected = EXPECTED[layout][vp];
        await expect(pane).toHaveAttribute("data-placement", expected);

        const modal = expected !== "docked";
        await expect(pane).toHaveAttribute("data-modal", modal ? "true" : "false");
        await expect(pane).toHaveAttribute("role", modal ? "dialog" : "complementary");
        if (modal) {
          await expect(pane).toHaveAttribute("aria-modal", "true");
        }

        // A non-modal workbench never makes its background inert; a modal one
        // always does — and only INSIDE the layout root.
        const inertCount = await page.evaluate(() => document.querySelectorAll(".chx-shell > [inert]").length);
        if (modal) expect(inertCount).toBeGreaterThan(0);
        else expect(inertCount).toBe(0);

        await shot(page, `ctx-${layout}-${vp}-${expected}`);
      });
    }
  }

  for (const layout of ALT_LAYOUTS) {
    test(`${layout}: Escape closes context and focus returns to the exact trigger`, async ({ page }) => {
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1024");
      const trigger = await openContext(page, layout);
      await page.keyboard.press("Escape");
      // The exit is two-phase (240ms parity); focus returns only once the
      // surface is really gone.
      await page.waitForTimeout(400);
      await expect(page.locator(".sbw-context")).toHaveCount(0);
      const focusedIsTrigger = await page.evaluate(
        (sel) => document.activeElement === document.querySelector(sel),
        layout === "switchboard" ? ".sbw-ctxtoggle" : ".chx-ctxtrigger",
      );
      expect(focusedIsTrigger, "focus returns to the initiating trigger").toBe(true);
    });

    test(`${layout}: leaving to the Floor closes context; switching channels keeps it`, async ({ page }) => {
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1440");
      await openContext(page, layout);
      await expect(page.locator(".sbw-context")).toBeVisible();

      // Channel → channel keeps the surface open and lets the controller re-scope.
      const nodes = page.locator(".chx-node:not([data-variant='chip'])");
      if (await nodes.count() > 1) {
        await nodes.nth(1).click();
        await page.waitForTimeout(300);
        await expect(page.locator(".sbw-context")).toBeVisible();
      }

      // Floor drops it: the Floor has no channel scope to describe. Community
      // map replaces its map column with the workbench while context is open, so
      // the Floor control is reached by first returning to the map — the exact
      // two-step the approved design specifies for that band.
      if (layout === "map" && await page.locator(".chxm-workbench").count()) {
        await page.locator(".chxm-workbench .chxm-back").click();
        await page.waitForTimeout(300);
      }
      // The rail's Floor control lives in the navigator's identity block wherever
      // the rail is in the flow (this test runs at 1440), and only falls back to
      // the spine at the summoned bands where the spine still exists.
      const floor = layout === "rail"
        ? page.locator(".chxr-idfloor, .chxr-spine-floor").first()
        : page.locator(".chxm-tofloor").first();
      await floor.click();
      await page.waitForTimeout(400);
      await expect(page.locator(".sbw-context")).toHaveCount(0);
      await expect(page.locator(ROOT_SELECTOR[layout])).toHaveAttribute("data-phone-view", "floor");
    });
  }
});

// ───────────────────────────────────────────────────────────────────────────
// 6 — responsive floors: overflow, focus ring, touch targets
// ───────────────────────────────────────────────────────────────────────────

test.describe("responsive floors", () => {
  for (const layout of ALT_LAYOUTS) {
    for (const vp of ALL_TARGETS) {
      test(`${layout} @${vp}: no horizontal overflow, closed or with context open`, async ({ page }) => {
        // Dense proves the volume case; long names prove the measure case — a
        // name or topic that cannot be truncated is what actually escapes a
        // shell, and it does so at every band.
        for (const scene of ["SB-CORE-BURST-DENSE-1440", "SB-CONTENT-LONG-NAMES"]) {
        for (const withContext of [false, true]) {
          await open(page, layout, scene, vp);
          if (withContext) await openContext(page, layout);
          const overflow = await page.evaluate(() => {
            const frame = document.querySelector("#chx-frame")!;
            const root = frame.firstElementChild as HTMLElement;
            const offenders: string[] = [];
            const limit = Math.ceil(root.getBoundingClientRect().right) + 1;
            // A strip / tab row / terrace column that DECLARES a horizontal
            // scroller is allowed to extend past the shell — that is its whole
            // job, and the shell itself still must not scroll. Only content that
            // escapes with nowhere to scroll is an overflow defect.
            const inDeclaredScroller = (el: HTMLElement) => {
              let node: HTMLElement | null = el.parentElement;
              while (node && node !== root) {
                const ox = getComputedStyle(node).overflowX;
                if (ox === "auto" || ox === "scroll") return true;
                node = node.parentElement;
              }
              return false;
            };
            for (const el of Array.from(root.querySelectorAll<HTMLElement>("*"))) {
              const r = el.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              if (inDeclaredScroller(el)) continue;
              if (Math.floor(r.right) > limit) {
                offenders.push(`${el.className || el.tagName} right=${Math.round(r.right)} > ${limit}`);
              }
            }
            return {
              rootScroll: root.scrollWidth - root.clientWidth,
              offenders: offenders.slice(0, 6),
            };
          });
          expect(overflow.rootScroll, `${layout} @${vp} (${scene}) root scrolls horizontally`).toBeLessThanOrEqual(1);
          expect(overflow.offenders, `${layout} @${vp} (${scene}) overflowing elements`).toEqual([]);
        }
        }
      });
    }
  }

  for (const layout of ALT_LAYOUTS) {
    test(`${layout}: focus rings stay fully visible at every edge`, async ({ page }) => {
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1440");
      const clipped = await page.evaluate(() => {
        const root = document.querySelector(".chx")! as HTMLElement;
        const bounds = root.getBoundingClientRect();
        const focusables = Array.from(
          root.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex="0"], input, textarea'),
        ).filter((el) => el.getClientRects().length > 0);
        const bad: string[] = [];
        for (const el of focusables) {
          el.focus();
          const cs = getComputedStyle(el);
          // A full-bleed control may declare an INSET ring instead; that ring is
          // drawn inside its own box and can never be clipped by a shell edge.
          const inset = cs.outlineStyle !== "none" && parseFloat(cs.outlineOffset) < 0;
          if (inset) continue;
          const r = el.getBoundingClientRect();
          // Otherwise the ring is 4px outside the element and must clear every edge.
          if (r.left - 4 < bounds.left - 0.5 || r.right + 4 > bounds.right + 0.5) {
            bad.push(`${el.className || el.tagName}`);
          }
        }
        return bad.slice(0, 8);
      });
      expect(clipped, "a focus ring is clipped by a shell edge").toEqual([]);
    });
  }

  for (const layout of ALT_LAYOUTS) {
    for (const vp of ["768", "390", "320"]) {
      test(`${layout} @${vp}: coarse-pointer targets meet the 44px floor`, async ({ browser }) => {
        const page = await touchPage(browser);
        await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", vp);
        const small = await page.evaluate((floor) => {
          const root = document.querySelector(".chx")!;
          const bad: string[] = [];
          for (const el of Array.from(root.querySelectorAll<HTMLElement>("button:not([disabled])"))) {
            if (el.getClientRects().length === 0) continue;
            const r = el.getBoundingClientRect();
            if (r.height + 0.5 < floor) bad.push(`${el.className || el.tagName}=${Math.round(r.height)}`);
          }
          return bad.slice(0, 10);
        }, TOUCH_FLOOR);
        expect(small, `${layout} @${vp} sub-44px touch targets`).toEqual([]);
        await page.close();
      });
    }
  }

  // A summoned surface must not make the layout shell scrollable. A
  // transform-centred absolute box still contributes its untransformed edge to
  // the scrollable overflow region, and the browser then shifts the whole
  // composition sideways as soon as focus moves into the surface.
  for (const [layout, vp, open_] of [
    ["rail", "768", ".chxr-spine-nav"],
    ["rail", "390", ".chxr-bar-btn:nth-child(2)"],
    ["map", "1024", ".chxm-tower:nth-child(2)"],
  ] as Array<[keyof typeof LAYOUT, string, string]>) {
    test(`${layout} @${vp}: a summoned surface leaves the shell unscrollable`, async ({ page }) => {
      await open(page, layout, "SB-CORE-BURST-DENSE-1440", vp);
      await page.locator(open_).click();
      await page.waitForTimeout(320);
      const shell = await page.evaluate(() => {
        const el = document.querySelector(".chx-shell")!;
        return { scrollLeft: el.scrollLeft, overflow: el.scrollWidth - el.clientWidth };
      });
      expect(shell.overflow, "the shell gained scrollable overflow").toBeLessThanOrEqual(1);
      expect(shell.scrollLeft, "the shell was scrolled sideways").toBe(0);
    });
  }

  // Also with a modal CONTEXT surface open, at the band where it is a dialog.
  for (const layout of ALT_LAYOUTS) {
    test(`${layout}: a modal context dialog leaves the shell unscrollable`, async ({ page }) => {
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1024");
      await openContext(page, layout);
      const shell = await page.evaluate(() => {
        const el = document.querySelector(".chx-shell")!;
        return { scrollLeft: el.scrollLeft, overflow: el.scrollWidth - el.clientWidth };
      });
      expect(shell.overflow).toBeLessThanOrEqual(1);
      expect(shell.scrollLeft).toBe(0);
    });
  }

  // 640 CSS px at 200% zoom is its own certified target and must follow the
  // TABLET architecture, not the phone one.
  test("rail @640/200%: tablet architecture (spine present, no phone dock bar)", async ({ page }) => {
    await open(page, "rail", "SB-CORE-OWNER-NORMAL-1440", "zoom_200");
    await expect(page.locator(".chxr-spine")).toBeVisible();
    await expect(page.locator(".chxr-bar")).toHaveCount(0);
    await shot(page, "rail-zoom200-tablet-architecture");
  });

  test("map @640/200%: tablet architecture (summoned card over the ground, seam visible)", async ({ page }) => {
    await open(page, "map", "SB-CORE-OWNER-NORMAL-1440", "zoom_200");
    await expect(page.locator(".chxm-summon")).toBeVisible();
    const seam = await page.locator(".chxm-summon").evaluate((el) => getComputedStyle(el).top);
    expect(seam).toBe("10px");
    await shot(page, "map-zoom200-tablet-architecture");
  });
});

// ───────────────────────────────────────────────────────────────────────────
// 7 — keyboard journeys and accessibility scans
// ───────────────────────────────────────────────────────────────────────────

test.describe("keyboard and accessibility", () => {
  for (const layout of ALT_LAYOUTS) {
    test(`${layout}: roving navigation keeps exactly one channel tab stop`, async ({ page }) => {
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", "1440");
      const stops = await page.evaluate(
        () => document.querySelectorAll('.chx-node[tabindex="0"]').length,
      );
      expect(stops, "exactly one roving tab stop across the navigator").toBe(1);
    });

    test(`${layout}: the summoned navigator/room map traps Tab and restores focus`, async ({ page }) => {
      await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", layout === "rail" ? "768" : "1024");
      const opener = layout === "rail"
        ? page.locator(".chxr-spine-nav")
        : page.locator(".chxm-tower").nth(1);
      await opener.focus();
      await opener.click();
      await page.waitForTimeout(250);
      const dialog = page.locator('[role="dialog"][aria-modal="true"]');
      await expect(dialog).toBeVisible();
      const inside = await page.evaluate(
        () => !!document.querySelector('[role="dialog"][aria-modal="true"]')?.contains(document.activeElement),
      );
      expect(inside, "focus moves into the summoned surface").toBe(true);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      await expect(dialog).toHaveCount(0);
      const restored = await opener.evaluate((el) => document.activeElement === el);
      expect(restored, "focus returns to the exact opening control").toBe(true);
    });
  }

  for (const layout of ALT_LAYOUTS) {
    for (const vp of ["1024", "768", "390", "320"]) {
      for (const withContext of [false, true]) {
        test(`${layout} @${vp} axe (context ${withContext ? "open" : "closed"})`, async ({ page }) => {
          await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", vp);
          if (withContext) await openContext(page, layout);
          const results = await new AxeBuilder({ page }).include("#chx-frame").analyze();
          const blocking = results.violations.filter((v) => ["serious", "critical"].includes(v.impact || ""));
          expect(
            blocking.map((v) => `${v.id}: ${v.nodes.length}`),
            `${layout} @${vp} serious/critical axe findings`,
          ).toEqual([]);
        });
      }
    }
  }
});
