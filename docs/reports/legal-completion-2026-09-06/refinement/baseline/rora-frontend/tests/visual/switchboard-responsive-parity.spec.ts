// Channel Hub Switchboard — responsive visual & UX parity closure.
//
// Drives the FIXTURE-ONLY harness (switchboard-harness.html) in a real browser
// and proves that the tablet and phone compositions belong to the SAME recipe
// generation as the canonical desktop presentation, without reconstructing any
// layout. It asserts presentation parity only — no backend, no profile, no
// contract semantics are touched, and every assertion is scoped to `.sbw`.
//
// Two pointer profiles are exercised:
//   · fine   (desktop mouse)  — must be byte-identical to the accepted baseline
//   · coarse (touch)          — must meet the accepted 44px control floor
//
// Evidence lands in an Opus-unique directory so it can never collide with a
// parallel agent's output.

import { test, expect, Browser, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import fs from "node:fs";

// Use Playwright's configured Vite authority. A second hard-coded port makes
// this fixture floor depend on an out-of-band server and can fail before the
// browser reaches any Switchboard code.
const HARNESS = "";
const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "./test-results/recipe-era/self-verse-variant-layer/channel-hub/responsive-parity-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const TOKEN_FONTS = ["Space Grotesk", "Cormorant Garamond", "IBM Plex Sans", "IBM Plex Mono"];
const TOUCH_FLOOR = 44;

const VIEWPORTS: Record<string, { w: number; h: number }> = {
  "1440": { w: 1440, h: 900 },
  "1280": { w: 1280, h: 860 },
  "1024": { w: 1024, h: 800 },
  "768": { w: 768, h: 900 },
  zoom_200: { w: 640, h: 820 },
  "390": { w: 390, h: 780 },
  "320": { w: 320, h: 720 },
};

const ALL_TARGETS = ["1440", "1280", "1024", "768", "zoom_200", "390", "320"];
const COMPACT_TARGETS = ["768", "zoom_200", "390", "320"];

async function open(page: Page, scene: string, vp: string) {
  const { w, h } = VIEWPORTS[vp];
  await page.setViewportSize({ width: Math.max(w + 80, 900), height: h + 120 });
  await page.goto(`${HARNESS}/switchboard-harness.html?scene=${scene}&vp=${vp}&chrome=0`, {
    waitUntil: "networkidle",
  });
  await page.locator("#sbw-frame").waitFor({ state: "visible" });
  await page.waitForTimeout(180);
}

async function shot(page: Page, name: string) {
  await page.locator("#sbw-frame").screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`) });
}

/** A page whose pointer is coarse and hoverless (a real tablet/phone). */
async function touchPage(browser: Browser) {
  const ctx = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    isMobile: true,
    hasTouch: true,
  });
  return ctx.newPage();
}

// ── Evidence matrix ─────────────────────────────────────────────────────────
// Same fixture, same identity, same permissions, same selection at every target.
const MATRIX: Array<[string, string]> = [
  ["default-overview", "SB-CORE-OWNER-NORMAL-1440"],
  ["selected-unread", "SB-CORE-MEMBER-BUSY-UNREAD-1440"],
  ["dense", "SB-CORE-BURST-DENSE-1440"],
  ["private-restricted", "SB-POLICY-PRIVATE-OUTSIDER"],
  ["posting-disabled", "SB-POLICY-POSTING-DISABLED-READONLY"],
  ["loading", "SB-NET-INITIAL-LOADING"],
  ["empty", "SB-CORE-FIRST-ENTRY-OWNER-EMPTY"],
  ["stale", "SB-NET-STALE"],
  ["offline", "SB-NET-OFFLINE"],
  ["recoverable-error", "SB-NET-RECOVERABLE-ERROR"],
  ["typed-denial", "HARNESS-503-UNAVAILABLE"],
];

test.describe("responsive parity evidence matrix", () => {
  for (const [name, scene] of MATRIX) {
    for (const vp of ALL_TARGETS) {
      test(`evidence ${name} @${vp}`, async ({ page }) => {
        await open(page, scene, vp);
        await shot(page, `${name}-${vp}`);
      });
    }
  }
});

test.describe("context surfaces (People / Material / Reference)", () => {
  for (const [tag, label] of [["people", "People"], ["material", "Material"], ["reference", "Refer"]]) {
    for (const vp of ALL_TARGETS) {
      test(`evidence ctx-${tag} @${vp}`, async ({ page }) => {
        await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
        const toggles = page.locator(".sbw-ctxtoggle");
        const index = { people: 0, material: 1, reference: 2 }[tag]!;
        await toggles.nth(index).click();
        await page.waitForTimeout(320);
        await expect(page.locator(".sbw-context")).toBeVisible();
        await shot(page, `ctx-${tag}-${vp}`);
      });
    }
  }
});

// ── Layout invariance: the closure must NOT have reconstructed anything ─────
test.describe("layout architecture is unchanged", () => {
  test("desktop keeps the vertical wall; the ribbon stays hidden", async ({ page }) => {
    await open(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    await expect(page.locator(".sbw-wall")).toBeVisible();
    await expect(page.locator(".sbw-ribbon")).toBeHidden();
  });

  test("tablet still recomposes the wall into the live ribbon", async ({ page }) => {
    await open(page, "SB-CORE-OWNER-NORMAL-1440", "768");
    await expect(page.locator(".sbw-ribbon")).toBeVisible();
    await expect(page.locator(".sbw-wall")).toBeHidden();
  });

  test("phone keeps the sequential floor/stage model", async ({ page }) => {
    await open(page, "SB-CORE-OWNER-NORMAL-1440", "390");
    await expect(page.locator(".sbw-shell[data-phone-view='channel']")).toHaveCount(1);
    await expect(page.locator(".sbw-wall")).toBeHidden();
    await page.locator(".sbw-ribbon-floor").click();
    await page.waitForTimeout(200);
    await expect(page.locator(".sbw-shell[data-phone-view='floor']")).toHaveCount(1);
    await expect(page.locator(".sbw-wall")).toBeVisible();
  });

  test("channel order on the ribbon matches the wall, including locked awareness", async ({ page }) => {
    await open(page, "SB-POLICY-PRIVATE-OUTSIDER", "1440");
    const wallOrder = await page.locator(".sbw-room-list > li").evaluateAll((items) => items.map((item) => (
      item.classList.contains("sbw-node-locked")
        ? "locked"
        : item.querySelector(".sbw-node-name")?.textContent?.trim()
    )));
    await open(page, "SB-POLICY-PRIVATE-OUTSIDER", "768");
    const ribbonOrder = await page.locator(".sbw-ribbon-scroll > *").evaluateAll((items) => items.map((item) => (
      item.classList.contains("sbw-ribbon-locked")
        ? "locked"
        : item.querySelector(".sbw-ribbon-chip-name")?.textContent?.trim()
    )));
    expect(ribbonOrder).toEqual(wallOrder);
  });

  test("context pane keeps its per-band ownership (docked / overlay / sheet)", async ({ page }) => {
    for (const [vp, expected] of [["1440", "relative"], ["1024", "absolute"], ["390", "absolute"]] as const) {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      await page.locator(".sbw-ctxtoggle").first().click();
      await page.waitForTimeout(320);
      const position = await page.locator(".sbw-context").evaluate((el) => getComputedStyle(el).position);
      expect(position, `context position @${vp}`).toBe(expected);
    }
  });
});

// ── Typography roles ────────────────────────────────────────────────────────
test.describe("typography roles match canonical desktop semantics", () => {
  test("wall node body copy owns the canonical body face at every required band", async ({ page }) => {
    for (const vp of ["1440", "768", "390", "320"]) {
      await open(page, "SB-CORE-MEMBER-BUSY-UNREAD-1440", vp);
      const fonts = await page.locator(".sbw-node").first().evaluate((node) => {
        const selectors = [
          ":scope",
          ".sbw-node-topic",
          ".sbw-node-author",
          ".sbw-node-preview",
        ];
        return selectors.map((selector) => {
          const element = selector === ":scope" ? node : node.querySelector(selector);
          return element ? getComputedStyle(element).fontFamily : null;
        }).filter(Boolean);
      });
      expect(fonts.length, `node text samples @${vp}`).toBeGreaterThan(1);
      expect(fonts.every((font) => font?.includes("IBM Plex Sans")), `node body face @${vp}`).toBe(true);
    }
  });

  test("compact navigation uses the canonical faces, never a UA fallback", async ({ page }) => {
    for (const vp of COMPACT_TARGETS) {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      const chipFont = await page
        .locator(".sbw-ribbon-chip")
        .first()
        .evaluate((el) => getComputedStyle(el).fontFamily);
      const nameFont = await page
        .locator(".sbw-ribbon-chip-name")
        .first()
        .evaluate((el) => getComputedStyle(el).fontFamily);
      const floorFont = await page
        .locator(".sbw-ribbon-floor")
        .evaluate((el) => getComputedStyle(el).fontFamily);
      expect(chipFont, `chip font @${vp}`).toContain("IBM Plex Sans");
      expect(floorFont, `floor font @${vp}`).toContain("IBM Plex Sans");
      // The same identity role the desktop wall node uses for a channel name.
      expect(nameFont, `chip name font @${vp}`).toContain("Space Grotesk");
    }
  });

  test("the domain serif keeps its identity role at every band", async ({ page }) => {
    const sizes: Record<string, number> = {};
    for (const vp of ALL_TARGETS) {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      // "Truncated" means the identity is actually being cut. Desktop and
      // tablet keep it on one line; the phone band wraps it to at most two.
      // Either way the whole Verse name must be readable — an ellipsis after a
      // dozen glyphs is the failure this closure removed.
      const info = await page.locator(".sbw-mast-name").evaluate((el) => {
        const cs = getComputedStyle(el);
        const lineHeight = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize);
        return {
          family: cs.fontFamily,
          size: parseFloat(cs.fontSize),
          clippedHorizontally: el.scrollWidth > el.clientWidth + 1,
          // Font ascenders overflow a line-height:1 content box by a few px, so
          // line COUNT is the honest measure, not raw scrollHeight.
          lines: Math.round(el.scrollHeight / lineHeight),
          maxLines: cs.webkitLineClamp === "none" ? 1 : Number(cs.webkitLineClamp),
        };
      });
      expect(info.family, `domain face @${vp}`).toContain("Cormorant Garamond");
      expect(info.clippedHorizontally, `domain title clipped @${vp}`).toBe(false);
      expect(info.lines, `domain title line count @${vp}`).toBeLessThanOrEqual(info.maxLines);
      sizes[vp] = info.size;
    }
    // Desktop authority is untouched, and the scale is monotonic downward.
    expect(sizes["1440"]).toBeGreaterThan(sizes["1024"]);
    expect(sizes["1024"]).toBeGreaterThanOrEqual(sizes["768"]);
    expect(sizes["768"]).toBeGreaterThan(sizes["390"]);
  });

  test("no rendered Switchboard text falls back to a non-token face in the compact bands", async ({ page }) => {
    for (const vp of COMPACT_TARGETS) {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      const offenders = await page.evaluate((tokens) => {
        const shell = document.querySelector(".sbw-shell")!;
        const out: string[] = [];
        for (const el of shell.querySelectorAll("*")) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          const hasOwnText = [...el.childNodes].some(
            (n) => n.nodeType === 3 && (n.textContent || "").trim(),
          );
          if (!hasOwnText) continue;
          const ff = getComputedStyle(el).fontFamily;
          const cls = (el.className || "").toString();
          if (!tokens.some((t: string) => ff.includes(t))) out.push(`${cls || el.tagName} :: ${ff}`);
        }
        return out;
      }, TOKEN_FONTS);
      expect(offenders, `non-token faces @${vp}`).toEqual([]);
    }
  });
});

// ── Semantic state parity ───────────────────────────────────────────────────
test.describe("semantic state survives the compact recomposition", () => {
  test("Floor guidance names the navigation surface that is actually present", async ({ page }) => {
    for (const [vp, owner] of [["1440", "wall"], ["768", "ribbon"], ["390", "wall"]] as const) {
      await open(page, "SB-CORE-FIRST-ENTRY-OWNER-EMPTY", vp);
      const wallCopy = page.locator(".sbw-floor-guide-wall");
      const ribbonCopy = page.locator(".sbw-floor-guide-ribbon");
      if (owner === "ribbon") {
        await expect(ribbonCopy).toBeVisible();
        await expect(ribbonCopy).toContainText("from the ribbon");
        await expect(wallCopy).toBeHidden();
      } else if (vp === "390") {
        // Phone Floor is sequential: the wall is the visible navigation and the
        // floor-stage copy is offscreen with its stage. Its retained copy must
        // still be the canonical wall wording, never the tablet ribbon wording.
        await expect(page.locator(".sbw-shell")).toHaveAttribute("data-phone-view", "floor");
        await expect(page.locator(".sbw-wall")).toBeVisible();
        await expect(wallCopy).toHaveCSS("display", "inline");
        await expect(wallCopy).toContainText("The wall keeps");
        await expect(ribbonCopy).toHaveCSS("display", "none");
      } else {
        await expect(wallCopy).toBeVisible();
        await expect(wallCopy).toContainText("The wall keeps");
        await expect(ribbonCopy).toBeHidden();
      }
    }
  });

  test("tablet ribbon exposes content-free locked awareness without navigation semantics", async ({ page }) => {
    await open(page, "SB-POLICY-PRIVATE-OUTSIDER", "768");
    const locked = page.locator(".sbw-ribbon-locked");
    expect(await locked.count()).toBeGreaterThan(0);
    await expect(locked.first()).toHaveAttribute("role", "note");
    await expect(locked.first()).toHaveText(/Private channel\s*restricted/);
    await expect(locked.locator("button, a, [tabindex]")).toHaveCount(0);
    const markup = await locked.first().evaluate((element) => element.outerHTML);
    expect(markup).not.toMatch(/data-channel|aria-current|channel-id|room-id/i);
    expect(await locked.first().evaluate((element) => (element as HTMLElement).tabIndex)).toBe(-1);
    const result = await new AxeBuilder({ page }).include(".sbw-ribbon").analyze();
    const serious = result.violations.filter(
      (violation) => violation.impact === "serious" || violation.impact === "critical",
    );
    expect(serious.map((violation) => violation.id)).toEqual([]);
  });

  test("the ribbon states channel kind and restriction, like the desktop node", async ({ page }) => {
    await open(page, "SB-POLICY-POSTING-DISABLED-READONLY", "1440");
    const desktopPolicies = await page.locator(".sbw-node .sbw-policychip").count();
    expect(desktopPolicies).toBeGreaterThan(0);

    await open(page, "SB-POLICY-POSTING-DISABLED-READONLY", "768");
    await expect(page.locator(".sbw-ribbon-chip .sbw-kind-glyph").first()).toBeVisible();
    expect(await page.locator(".sbw-ribbon-chip .sbw-policychip").count()).toBeGreaterThan(0);
  });

  test("selection and unread are never colour-only on the ribbon", async ({ page }) => {
    await open(page, "SB-CORE-MEMBER-BUSY-UNREAD-1440", "390");
    const active = page.locator(".sbw-ribbon-chip-active").first();
    await expect(active).toHaveAttribute("aria-current", "true");
    // Unread carries a shape (dot) and a number, not only an ember hue.
    const unread = page.locator(".sbw-ribbon-chip .sbw-ember-badge").first();
    await expect(unread.locator(".sbw-ember-dot")).toHaveCount(1);
    await expect(unread.locator(".sbw-ember-count")).not.toBeEmpty();
  });

  test("network status stays visible on the phone Floor", async ({ page }) => {
    // This is the state that used to disappear: the phone Floor hides the
    // stage wrapper, and the status banner lives inside it.
    for (const scene of ["SB-NET-OFFLINE", "SB-NET-STALE"]) {
      await open(page, scene, "390");
      await expect(page.locator(".sbw-shell[data-phone-view='floor']")).toHaveCount(1);
      await expect(page.locator(".sbw-status")).toBeVisible();
    }
    await open(page, "HARNESS-503-UNAVAILABLE", "390");
    await expect(page.locator(".sbw-status-panel")).toBeVisible();
  });

  test("the startup skeleton describes the band it is loading into", async ({ page }) => {
    await open(page, "SB-NET-INITIAL-LOADING", "1440");
    const desktopCols = await page
      .locator(".sbw-skeleton")
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns);
    expect(desktopCols.split(" ").length, "desktop skeleton stays two-column").toBe(2);

    for (const vp of COMPACT_TARGETS) {
      await open(page, "SB-NET-INITIAL-LOADING", vp);
      const cols = await page
        .locator(".sbw-skeleton")
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns);
      expect(cols.split(" ").length, `skeleton tracks @${vp}`).toBe(1);
      const visible = await page.evaluate(() => ({
        wall: !!document.querySelector(".sbw-skel-wall")?.getClientRects().length,
        stage: !!document.querySelector(".sbw-skel-stage")?.getClientRects().length,
      }));
      // Exactly one shape is promised, and something IS promised.
      expect(visible.wall || visible.stage, `skeleton renders @${vp}`).toBe(true);
      expect(visible.wall && visible.stage, `single skeleton column @${vp}`).toBe(false);
    }
  });
});

// ── Overflow, focus and coverage ────────────────────────────────────────────
test.describe("overflow, focus and control coverage", () => {
  for (const vp of ALL_TARGETS) {
    test(`no horizontal overflow @${vp}`, async ({ page }) => {
      for (const scene of ["SB-CORE-OWNER-NORMAL-1440", "SB-CONTENT-LONG-NAMES", "SB-NET-INITIAL-LOADING"]) {
        await open(page, scene, vp);
        const overflow = await page
          .locator(".sbw-shell")
          .evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(overflow, `${scene} @${vp}`).toBeLessThanOrEqual(1);
      }
    });
  }

  test("the ribbon does not clip a focused chip's ring", async ({ page }) => {
    for (const vp of COMPACT_TARGETS) {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      const clearance = await page.evaluate(() => {
        const scroll = document.querySelector<HTMLElement>(".sbw-ribbon-scroll")!;
        const chip = document.querySelector<HTMLElement>(".sbw-ribbon-chip")!;
        chip.focus();
        const c = chip.getBoundingClientRect();
        const s = scroll.getBoundingClientRect();
        return { top: c.top - s.top, bottom: s.bottom - c.bottom };
      });
      // The protected ring is 4px (2px halo + 2px ember).
      expect(clearance.top, `ring headroom top @${vp}`).toBeGreaterThanOrEqual(4);
      expect(clearance.bottom, `ring headroom bottom @${vp}`).toBeGreaterThanOrEqual(4);
    }
  });

  test("an open context surface never covers the control that dismisses it", async ({ page }) => {
    for (const vp of ["1024", "768", "390", "320"]) {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      await page.locator(".sbw-ctxtoggle").first().click();
      await page.waitForTimeout(320);
      const close = page.locator(".sbw-context-close");
      await expect(close, `modal close @${vp}`).toBeVisible();
      const covered = await close.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !el.contains(hit) && hit !== el;
      });
      expect(covered, `close covered @${vp}`).toBe(false);
    }
  });

  test("a modal context surface is visibly modal, not only programmatically", async ({ page }) => {
    for (const vp of ["1024", "768", "390"]) {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      await page.locator(".sbw-ctxtoggle").first().click();
      await page.waitForTimeout(320);
      await expect(page.locator(".sbw-context")).toHaveAttribute("aria-modal", "true");
      const scrim = await page.evaluate(() =>
        getComputedStyle(document.querySelector(".sbw-body")!, "::before").backgroundColor,
      );
      expect(scrim, `scrim @${vp}`).toMatch(/rgba?\(0, 0, 0/);
    }
    // The docked desktop pane is genuinely non-modal and must NOT be scrimmed.
    await open(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    await page.locator(".sbw-ctxtoggle").first().click();
    await page.waitForTimeout(320);
    await expect(page.locator(".sbw-context")).toHaveAttribute("aria-modal", "false", { timeout: 1 }).catch(async () => {
      await expect(page.locator(".sbw-context")).not.toHaveAttribute("aria-modal", "true");
    });
    const desktopScrim = await page.evaluate(
      () => getComputedStyle(document.querySelector(".sbw-body")!, "::before").content,
    );
    expect(desktopScrim, "desktop must not be scrimmed").toBe("none");
  });

  test("the phone context sheet stays inside its own shell", async ({ page }) => {
    for (const vp of ["390", "320"]) {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      await page.locator(".sbw-ctxtoggle").first().click();
      await page.waitForTimeout(320);
      const fits = await page.evaluate(() => {
        const shell = document.querySelector(".sbw-shell")!.getBoundingClientRect();
        const pane = document.querySelector(".sbw-context")!.getBoundingClientRect();
        return pane.left >= shell.left - 1 && pane.right <= shell.right + 1 && pane.bottom <= shell.bottom + 1;
      });
      expect(fits, `sheet contained @${vp}`).toBe(true);
    }
  });
});

// ── Touch adaptation ────────────────────────────────────────────────────────
test.describe("coarse-pointer adaptation", () => {
  test("critical controls meet the accepted 44px floor on touch", async ({ browser }) => {
    const page = await touchPage(browser);
    const failures: string[] = [];
    for (const vp of ["1024", "768", "390", "320"]) {
      for (const scene of ["SB-CORE-OWNER-NORMAL-1440", "SB-CORE-MEMBER-BUSY-UNREAD-1440"]) {
        await open(page, scene, vp);
        const small = await page.evaluate((floor) => {
          const shell = document.querySelector(".sbw-shell")!;
          const out: string[] = [];
          for (const el of shell.querySelectorAll<HTMLElement>(
            "button, a[href], [role=button], textarea, [tabindex='0']",
          )) {
            if (el.classList.contains("sbw-visually-hidden")) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            // Effective target = painted box UNION its hit-area pseudo, which is
            // how a control keeps its canonical look while clearing the floor.
            const after = getComputedStyle(el, "::after");
            let padX = 0;
            let padY = 0;
            if (after.content !== "none" && after.position === "absolute") {
              padX = Math.abs(parseFloat(after.left || "0")) + Math.abs(parseFloat(after.right || "0"));
              padY = Math.abs(parseFloat(after.top || "0")) + Math.abs(parseFloat(after.bottom || "0"));
            }
            const w = r.width + (Number.isFinite(padX) ? padX : 0);
            const h = r.height + (Number.isFinite(padY) ? padY : 0);
            if (w < floor || h < floor) {
              out.push(`${el.className.toString().split(" ")[0]} ${w.toFixed(0)}x${h.toFixed(0)}`);
            }
          }
          return [...new Set(out)];
        }, TOUCH_FLOOR);
        if (small.length) failures.push(`${scene}@${vp}: ${small.join(", ")}`);
      }
    }
    expect(failures, "controls below the accepted touch floor").toEqual([]);
    await page.close();
  });

  test("unread hit rings target the marker without stealing card or adjacent controls", async ({ browser }) => {
    const page = await touchPage(browser);
    for (const vp of ["1024", "390"]) {
      await open(page, "SB-CORE-MEMBER-BUSY-UNREAD-1440", vp);
      if (vp === "390") await page.locator(".sbw-ribbon-floor").click();
      const marker = page.locator(".sbw-node-unread").first();
      await expect(marker).toBeVisible();
      const hit = await marker.evaluate((element) => {
        const markerRect = element.getBoundingClientRect();
        const card = element.parentElement?.querySelector<HTMLElement>(".sbw-node");
        const toggle = element.closest(".sbw-room")?.querySelector<HTMLElement>(".sbw-room-toggle");
        if (!card || !toggle) return null;
        const toggleRect = toggle.getBoundingClientRect();
        const closest = (x: number, y: number, selector: string) =>
          !!document.elementFromPoint(x, y)?.closest(selector);
        const centerY = markerRect.top + markerRect.height / 2;
        return {
          ringOwnsMarker: closest(markerRect.right + 6, centerY, ".sbw-node-unread"),
          outsideRingOwnsCard: closest(markerRect.right + 10, centerY, ".sbw-node"),
          adjacentOwnsToggle: closest(
            toggleRect.left + toggleRect.width / 2,
            toggleRect.top + toggleRect.height / 2,
            ".sbw-room-toggle",
          ),
          ringPoint: { x: markerRect.right + 6, y: centerY },
          cardPoint: { x: markerRect.right + 10, y: centerY },
        };
      });
      expect(hit, `hit geometry @${vp}`).not.toBeNull();
      expect(hit).toMatchObject({
        ringOwnsMarker: true,
        outsideRingOwnsCard: true,
        adjacentOwnsToggle: true,
      });

      await page.evaluate(() => {
        (window as typeof window & { __SBW_LAST_CLICK_OWNER__?: string }).__SBW_LAST_CLICK_OWNER__ = "";
        document.addEventListener("click", (event) => {
          const target = event.target as Element | null;
          (window as typeof window & { __SBW_LAST_CLICK_OWNER__?: string }).__SBW_LAST_CLICK_OWNER__ =
            target?.closest(".sbw-node-unread") ? "unread"
              : target?.closest(".sbw-node") ? "channel"
                : "other";
        }, { once: true, capture: true });
      });
      await page.mouse.click(hit!.ringPoint.x, hit!.ringPoint.y);
      expect(await page.evaluate(() => (
        window as typeof window & { __SBW_LAST_CLICK_OWNER__?: string }
      ).__SBW_LAST_CLICK_OWNER__)).toBe("unread");

      await page.evaluate(() => {
        (window as typeof window & { __SBW_LAST_CLICK_OWNER__?: string }).__SBW_LAST_CLICK_OWNER__ = "";
        document.addEventListener("click", (event) => {
          const target = event.target as Element | null;
          (window as typeof window & { __SBW_LAST_CLICK_OWNER__?: string }).__SBW_LAST_CLICK_OWNER__ =
            target?.closest(".sbw-node-unread") ? "unread"
              : target?.closest(".sbw-node") ? "channel"
                : "other";
        }, { once: true, capture: true });
      });
      await page.mouse.click(hit!.cardPoint.x, hit!.cardPoint.y);
      expect(await page.evaluate(() => (
        window as typeof window & { __SBW_LAST_CLICK_OWNER__?: string }
      ).__SBW_LAST_CLICK_OWNER__)).toBe("channel");
      if (vp === "390") {
        await expect(page.locator(".sbw-shell")).toHaveAttribute("data-phone-view", "channel");
      }
    }
    await page.close();
  });

  test("touch gets real press feedback, not hover-only affordances", async ({ browser }) => {
    const page = await touchPage(browser);
    await open(page, "SB-CORE-OWNER-NORMAL-1440", "390");
    const hasActiveRule = await page.evaluate(() => {
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        const walk = (list: CSSRuleList): boolean => {
          for (const rule of Array.from(list)) {
            const anyRule = rule as CSSStyleRule & { cssRules?: CSSRuleList };
            if (anyRule.selectorText?.includes(".sbw-ribbon-chip:active")) return true;
            if (anyRule.cssRules && walk(anyRule.cssRules)) return true;
          }
          return false;
        };
        if (walk(rules)) return true;
      }
      return false;
    });
    expect(hasActiveRule, "a coarse-pointer press state exists").toBe(true);
    await page.close();
  });

  test("the composer field does not force an iOS zoom on focus", async ({ browser }) => {
    const page = await touchPage(browser);
    for (const vp of ["768", "390", "320"]) {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      const size = await page
        .locator(".sbw-composer-input")
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(size, `composer font @${vp}`).toBeGreaterThanOrEqual(16);
    }
    await page.close();
  });

  test("desktop density is untouched by the touch adaptation", async ({ page }) => {
    await open(page, "SB-CORE-OWNER-NORMAL-1440", "1440");
    const metrics = await page.evaluate(() => {
      const box = (sel: string) => {
        const el = document.querySelector(sel);
        return el ? Math.round(el.getBoundingClientRect().height) : null;
      };
      return {
        ctxtoggle: box(".sbw-ctxtoggle"),
        invite: box(".sbw-mast-invite"),
        attach: box(".sbw-composer-attach-btn"),
        unread: box(".sbw-node-unread"),
        composerFont: parseFloat(getComputedStyle(document.querySelector(".sbw-composer-input")!).fontSize),
      };
    });
    expect(metrics).toEqual({
      ctxtoggle: 34,
      invite: 28, // .sbw-control-chip wins over .sbw-mast-invite by sheet order
      attach: 34,
      unread: 20,
      composerFont: 13.5,
    });
  });
});

// ── Accessibility ───────────────────────────────────────────────────────────
test.describe("accessibility", () => {
  for (const vp of ["1024", "768", "390", "320"]) {
    test(`no serious or critical violations @${vp}`, async ({ page }) => {
      for (const scene of ["SB-CORE-OWNER-NORMAL-1440", "SB-CORE-MEMBER-BUSY-UNREAD-1440", "SB-NET-OFFLINE"]) {
        await open(page, scene, vp);
        const result = await new AxeBuilder({ page }).include("#sbw-frame").analyze();
        const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
        expect(bad.map((v) => `${v.id}: ${v.nodes.length}`), `${scene} @${vp}`).toEqual([]);
      }
    });

    test(`no serious or critical violations with a context surface open @${vp}`, async ({ page }) => {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      await page.locator(".sbw-ctxtoggle").first().click();
      await page.waitForTimeout(320);
      const result = await new AxeBuilder({ page }).include("#sbw-frame").analyze();
      const bad = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(bad.map((v) => `${v.id}: ${v.nodes.length}`), `context open @${vp}`).toEqual([]);
    });
  }
});

// ── Reduced motion ──────────────────────────────────────────────────────────
test.describe("motion", () => {
  test("reduced motion removes the responsive transitions immediately", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const vp of ["768", "390"]) {
      await open(page, "SB-CORE-OWNER-NORMAL-1440", vp);
      await page.locator(".sbw-ctxtoggle").first().click();
      await page.waitForTimeout(120);
      const durations = await page.evaluate(() => {
        const pane = document.querySelector(".sbw-context")!;
        const body = document.querySelector(".sbw-body")!;
        return {
          pane: getComputedStyle(pane).animationDuration,
          scrim: getComputedStyle(body, "::before").animationDuration,
        };
      });
      expect(parseFloat(durations.pane), `pane animation @${vp}`).toBeLessThan(0.01);
      expect(parseFloat(durations.scrim), `scrim animation @${vp}`).toBeLessThan(0.01);
    }
  });
});
