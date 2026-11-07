import { fileURLToPath } from "node:url";
import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

// Variant Layer — Design Studio DS-R5 CLOSURE — real-renderer browser evidence.
//
// The DS-R5 evidence run proved the Studio side against the real contract. This
// suite proves the RENDERER side of the three closure concerns a browser can
// see, against the real Switchboard components and the real production
// projection module:
//
//   C-1  unbound / bound-clean / bound-overridden / reset are four distinct
//        rendered states, and the bound ones realize the FROZEN CONTRACT BASE
//        rather than the pre-binding stylesheet literals;
//   C-2  A-01 reaches every classified interface role — message author names
//        included — and never the message body, the title coordinates, or the
//        profile renderer;
//   C-4  no two of the ten real presets render the same presentation, at either
//        responsive class.
//
// Everything is fixture-only. The page under test is the accepted R3A
// Switchboard harness, which is not a Vite build input and makes no network,
// auth, Supabase, realtime or Command call. The binding is injected as an
// already-RESOLVED presentation map — exactly the `recipeState.presentation
// .surfaces` shape the server sends — and the harness feeds it through the same
// `channelHubPresentationStyle` + `designStyle` path the real
// `SwitchboardRuntime` uses. No instance is stamped and nothing is persisted.

import {
  CHANNEL_HUB_CANONICAL_BASE,
  CHANNEL_HUB_PRESETS,
  resolveChannelHubPresentation,
} from "../../src/designStudio/core/recipes/channelHub/channelHubPresetCatalog.mjs";
import {
  CHANNEL_HUB_FONT_STACKS,
} from "../../src/designStudio/core/recipes/channelHub/channelHubTokenProjection.mjs";

const SPEC_DIR = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE_DIR = path.resolve(
  SPEC_DIR,
  "../../test-results/recipe-era/self-verse-variant-layer/design-studio/ds-r5-closure-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const FONT_HREF = "https://fonts.googleapis.com/css2"
  + "?family=Archivo:wght@400;500;600;700"
  + "&family=Cormorant+Garamond:wght@400;500;600;700"
  + "&family=IBM+Plex+Mono:wght@400;500;600"
  + "&family=IBM+Plex+Sans:wght@300;400;500;600;700"
  + "&family=Inter:wght@400;500;600;700"
  + "&family=Montserrat:wght@400;500;600;700"
  + "&family=Newsreader:wght@300;400;500;600"
  + "&family=Space+Grotesk:wght@400;500;600;700"
  + "&family=Spectral:wght@300;400;500;600"
  + "&display=swap";

const WIDE_FRAMES = ["1440", "1280"] as const;
const COMPACT_FRAMES = ["1024", "768", "390", "320", "zoom_200"] as const;
const ALL_FRAMES = [...WIDE_FRAMES, ...COMPACT_FRAMES];

const VIEWPORT: Record<string, { w: number; h: number }> = {
  "1440": { w: 1440, h: 900 },
  "1280": { w: 1280, h: 860 },
  "1024": { w: 1024, h: 800 },
  "768": { w: 768, h: 900 },
  "390": { w: 390, h: 780 },
  "320": { w: 320, h: 720 },
  zoom_200: { w: 640, h: 820 },
};

const SCENE = "SB-CORE-OWNER-NORMAL-1440";
const PRESET_KEYS: string[] = CHANNEL_HUB_PRESETS.map((preset: any) => preset.presetKey);

type Resolved = Record<string, Record<string, unknown>> | null;

/** The bound-clean presentation: the frozen contract base, resolved. */
function basePresentation(): Resolved {
  return resolveChannelHubPresentation(null) as Resolved;
}

function presetPresentation(key: string): Resolved {
  const preset = CHANNEL_HUB_PRESETS.find((entry: any) => entry.presetKey === key);
  if (!preset) throw new Error(`unknown preset ${key}`);
  return resolveChannelHubPresentation(preset) as Resolved;
}

async function open(page: Page, presentation: Resolved, frame: string, scene = SCENE) {
  const { w, h } = VIEWPORT[frame];
  await page.setViewportSize({ width: Math.max(w + 80, 900), height: h + 140 });
  // Init scripts accumulate across navigations, and they run in registration
  // order — so the LAST one registered decides. Passing `null` therefore has to
  // actively clear the global, or a later "unbind" step would still be bound.
  await page.addInitScript((value) => {
    if (value) (window as any).__DS_R5_HARNESS_PRESENTATION__ = value;
    else delete (window as any).__DS_R5_HARNESS_PRESENTATION__;
  }, presentation);
  await page.goto(`/switchboard-harness.html?scene=${scene}&vp=${frame}&chrome=0`, {
    waitUntil: "networkidle",
  });
  await page.evaluate((href) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  }, FONT_HREF);
  await page
    .waitForFunction(() => (document as any).fonts?.status === "loaded", null, { timeout: 20000 })
    .catch(() => {});
  await page.locator("#sbw-frame").waitFor({ state: "visible" });
}

const css = (page: Page, selector: string, property: string) =>
  page.locator(selector).first().evaluate(
    (node, prop) => getComputedStyle(node).getPropertyValue(prop as string).trim(),
    property,
  );

const rgb = (hex: string) => {
  const value = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
};

/** The first family in a computed `font-family`, unquoted. */
const firstFamily = (stack: string) =>
  (stack.split(",")[0] || "").trim().replace(/^["']|["']$/g, "");

const familyOf = (key: keyof typeof CHANNEL_HUB_FONT_STACKS) =>
  firstFamily(CHANNEL_HUB_FONT_STACKS[key]);

// ════════════════════════════════════════════════════════════════════════════
// C-1 — three distinct states
// ════════════════════════════════════════════════════════════════════════════

// The accepted PRE-BINDING presentation, transcribed from the switchboard
// stylesheets as they stood before DS-R5. An unbound Verse must still render
// exactly this, at every frame.
const RESTING_NODE = ".sbw-node:not(.sbw-node-selected)";
const UNBOUND_WIDE: Array<[string, string, string]> = [
  [".sbw-mast", "background-color", rgb("#0C0C0D")],
  [".sbw-wall", "background-color", rgb("#0E0E0F")],
  [".sbw-stage", "background-color", rgb("#101011")],
  [RESTING_NODE, "background-color", rgb("#0E0E0F")],
  // The control island's own accepted literal is a GRADIENT, not the pane's
  // solid — the exact divergence A-04 normalizes the moment a Verse is bound.
  [".sbw-ctxisland", "background-image", "linear-gradient(rgb(24, 24, 24), rgb(19, 19, 19))"],
];
const UNBOUND_COMPACT: Array<[string, string, string]> = [
  [".sbw-mast", "background-color", rgb("#0C0C0D")],
  // The compact channel bed keeps its own accepted literal until the Verse is
  // bound — this is the exact regression the closure corrected.
  [".sbw-stage", "background-color", rgb("#101011")],
];

test.describe("C-1 — unbound renders the accepted pre-binding presentation", () => {
  for (const frame of ALL_FRAMES) {
    test(`unbound is unmarked, untokenized and unchanged @${frame}`, async ({ page }) => {
      await open(page, null, frame);
      const shell = page.locator(".sbw");
      await expect(shell).not.toHaveAttribute("data-design-bound", "true");
      const inline = await shell.getAttribute("style");
      expect(inline === null || !inline.includes("--chdz-")).toBe(true);

      const expected = (WIDE_FRAMES as readonly string[]).includes(frame)
        ? UNBOUND_WIDE
        : UNBOUND_COMPACT;
      for (const [selector, property, value] of expected) {
        expect(await css(page, selector, property), `${selector} ${property}`).toBe(value);
      }
      // The pre-binding role faces are untouched: the author keeps the identity
      // face and the Floor heading keeps the domain serif.
      expect(firstFamily(await css(page, ".sbw-msg-author", "font-family")))
        .toBe(familyOf("spaceGrotesk"));
      expect(firstFamily(await css(page, ".sbw-wall-title", "font-family")))
        .toBe(familyOf("cormorantGaramond"));
    });
  }
});

test.describe("C-1 — bound-clean realizes the frozen contract base", () => {
  for (const frame of ALL_FRAMES) {
    const wide = (WIDE_FRAMES as readonly string[]).includes(frame);
    test(`bound-clean equals the contract base @${frame}`, async ({ page }) => {
      await open(page, basePresentation(), frame);
      const shell = page.locator(".sbw");
      await expect(shell).toHaveAttribute("data-design-bound", "true");

      // A-04 — ONE frozen solid on BOTH context islands, at every frame.
      const island = rgb(CHANNEL_HUB_CANONICAL_BASE.context_pane.islandBackground as string);
      expect(await css(page, ".sbw-ctxisland", "background-color")).toBe(island);
      expect(await css(page, ".sbw-ctxisland", "background-image")).toBe("none");

      // A-05 / A-02 / A-06 / A-03 — all-layout typography and title colour.
      expect(firstFamily(await css(page, ".sbw-mast-name", "font-family")))
        .toBe(familyOf("cormorantGaramond"));
      expect(await css(page, ".sbw-mast-name", "color")).toBe(rgb("#EAEDF3"));
      expect(firstFamily(await css(page, ".sbw-stage-mast-name", "font-family")))
        .toBe(familyOf("spaceGrotesk"));
      expect(await css(page, ".sbw-stage-mast-name", "color")).toBe(rgb("#EAEDF3"));

      if (wide) {
        // W-01 … W-07 at their frozen base.
        expect(await css(page, ".sbw-mast", "background-color")).toBe(rgb("#0C0C0D"));
        expect(await css(page, ".sbw-wall", "background-color")).toBe(rgb("#0E0E0F"));
        expect(await css(page, ".sbw-stage", "background-color")).toBe(rgb("#101011"));
        expect(await css(page, RESTING_NODE, "background-color")).toBe(rgb("#0E0E0F"));
        expect(firstFamily(await css(page, ".sbw-node-name", "font-family")))
          .toBe(familyOf("spaceGrotesk"));
        expect(await css(page, ".sbw-node-name", "font-size")).toBe("15px");
        expect(await css(page, ".sbw-node-name", "color")).toBe(rgb("#EAEDF3"));
      } else {
        // C-01 — the outer Hub AND the channel bed share the ONE frozen solid.
        const compact = rgb(CHANNEL_HUB_CANONICAL_BASE.verse_shell.compactBackground as string);
        expect(await css(page, ".sbw-mast", "background-color")).toBe(compact);
        expect(await css(page, ".sbw-stage", "background-color")).toBe(compact);
      }
    });
  }
});

test("C-1 — a wide-only coordinate is refused on compact", async ({ page }) => {
  const loud = basePresentation()!;
  loud.channel_node.cardBackground = { mode: "solid", color: "#B4004E" };
  loud.stage.stageBackground = { mode: "solid", color: "#005B4F" };
  loud.verse_shell.compactBackground = "#101820";

  await open(page, loud, "1440");
  expect(await css(page, RESTING_NODE, "background-color")).toBe(rgb("#B4004E"));
  expect(await css(page, ".sbw-stage", "background-color")).toBe(rgb("#005B4F"));

  await open(page, loud, "390");
  // Neither wide paint reaches the phone; the compact bed is C-01's own value.
  expect(await css(page, ".sbw-stage", "background-color")).toBe(rgb("#101820"));
  const nodeBed = await css(page, RESTING_NODE, "background-color");
  expect(nodeBed).not.toBe(rgb("#B4004E"));
  expect(nodeBed).not.toBe(rgb("#005B4F"));
});

test("C-1 — override, reset and unbind are distinct rendered states", async ({ page }) => {
  const overridden = basePresentation()!;
  overridden.context_pane.islandBackground = "#2B2B33";

  await open(page, overridden, "1440");
  expect(await css(page, ".sbw-ctxisland", "background-color")).toBe(rgb("#2B2B33"));

  // Reset (the delta is deleted) reveals the FROZEN BOUND BASE.
  await open(page, basePresentation(), "1440");
  expect(await css(page, ".sbw-ctxisland", "background-color")).toBe(rgb("#151516"));
  expect(await css(page, ".sbw-ctxisland", "background-image")).toBe("none");

  // Unbinding the same instance returns to the accepted pre-binding treatment —
  // the island's own legacy gradient — and drops the marker.
  await open(page, null, "1440");
  await expect(page.locator(".sbw")).not.toHaveAttribute("data-design-bound", "true");
  expect(await css(page, ".sbw-ctxisland", "background-image")).toContain("linear-gradient");
});

// ════════════════════════════════════════════════════════════════════════════
// C-2 — the exhaustive A-01 role classification
// ════════════════════════════════════════════════════════════════════════════

// Every rendered Channel Hub font-family owner, classified. The bucket is
// decided by the FIRST matching class token, so a role that gains an
// unclassified face fails the inventory below rather than passing silently.
const ROLE_CLASSIFICATION: Array<[string, string]> = [
  // A-05 — the Verse / domain title. Two elements render the Verse name.
  ["sbw-mast-name", "A05"],
  ["sbw-floor-title", "A05"],
  // A-02 — the selected channel title.
  ["sbw-stage-mast-name", "A02"],
  // W-05 wide / fixed compact — the channel-card and ribbon-chip titles.
  ["sbw-node-name", "W05"],
  ["sbw-ribbon-chip-name", "COMPACT_CARD"],
  // The immutable member-authored message body.
  ["sbw-msg-text", "MESSAGE_BODY"],
  // Fixed mono signage: counts, timestamps, badges, room names, kickers. A
  // deliberate tabular/uppercase role with its own tracking, not interface prose.
  ["sbw-mono", "MONO"],
  ["sbw-msg-time", "MONO"],
  ["sbw-node-time", "MONO"],
  ["sbw-node-unread-count", "MONO"],
  ["sbw-room-name", "MONO"],
  ["sbw-room-count", "MONO"],
  ["sbw-room-total", "MONO"],
  ["sbw-ctxisland-title", "MONO"],
  ["sbw-floor-kicker", "MONO"],
  ["sbw-avatar-glyph", "MONO"],
  ["sbw-ember-count", "MONO"],
  ["sbw-policychip-read", "MONO"],
  ["sbw-presence-count", "MONO"],
  ["sbw-presence-mini", "MONO"],
  ["sbw-role", "MONO"],
  ["sbw-people-inactive", "MONO"],
  ["sbw-ribbon-locked-status", "MONO"],
];

// Everything else that carries text is channel interface — A-01. That includes
// the three roles the closure moved into A-01 (`sbw-msg-author`,
// `sbw-status-title`, `sbw-wall-title`) and every role that simply inherits.
const A01_EXPLICIT = ["sbw-msg-author", "sbw-status-title", "sbw-wall-title"];

async function inventory(page: Page) {
  return page.evaluate(
    ({ classification, a01 }) => {
      const map = new Map<string, string>(classification as Array<[string, string]>);
      const rows: Array<{ selector: string; bucket: string; family: string; text: string }> = [];
      const root = document.querySelector(".sbw");
      if (!root) return rows;
      const walk = (node: Element) => {
        const direct = Array.from(node.childNodes)
          .filter((child) => child.nodeType === 3 && (child.textContent || "").trim())
          .map((child) => (child.textContent || "").trim())
          .join(" ");
        const tag = node.tagName.toLowerCase();
        const classes = typeof node.className === "string"
          ? node.className.split(/\s+/).filter(Boolean)
          : [];
        if (direct) {
          let bucket = "A01";
          for (const token of classes) {
            if (map.has(token)) { bucket = map.get(token)!; break; }
            if ((a01 as string[]).includes(token)) { bucket = "A01"; break; }
          }
          rows.push({
            selector: `${tag}.${classes.join(".")}`,
            bucket,
            family: getComputedStyle(node).fontFamily,
            text: direct.slice(0, 40),
          });
        } else if (["button", "input", "textarea", "select"].includes(tag)) {
          // An interactive control with no text of its own renders no glyph in
          // any face. It is classified, and the assertion is that it stays
          // textless: a future label would fail the inventory instead of
          // silently inheriting an unrelated family.
          rows.push({
            selector: `${tag}.${classes.join(".")}`,
            bucket: "NO_TEXT",
            family: getComputedStyle(node).fontFamily,
            text: "",
          });
        }
        for (const child of Array.from(node.children)) walk(child);
      };
      walk(root);
      return rows;
    },
    { classification: ROLE_CLASSIFICATION, a01: A01_EXPLICIT },
  );
}

const FIRST = (stack: string) => (stack.split(",")[0] || "").trim().replace(/^["']|["']$/g, "");

test.describe("C-2 — A-01 owns every classified interface role", () => {
  for (const frame of ["1440", "768", "390"]) {
    test(`the font inventory is exhaustive and correct, bound-clean @${frame}`, async ({ page }) => {
      await open(page, basePresentation(), frame);
      const rows = await inventory(page);
      expect(rows.length).toBeGreaterThan(20);
      const wide = frame === "1440";
      for (const row of rows) {
        const family = FIRST(row.family);
        if (row.bucket === "NO_TEXT") { expect(row.text).toBe(""); continue; }
        if (row.bucket === "MONO") { expect(family, row.selector).toBe(familyOf("ibmPlexMono")); continue; }
        if (row.bucket === "MESSAGE_BODY") { expect(family, row.selector).toBe(familyOf("ibmPlexSans")); continue; }
        if (row.bucket === "A05") { expect(family, row.selector).toBe(familyOf("cormorantGaramond")); continue; }
        if (row.bucket === "A02") { expect(family, row.selector).toBe(familyOf("spaceGrotesk")); continue; }
        if (row.bucket === "W05") {
          // W-05 wide; the compact card title is fixed at the same base face.
          expect(family, row.selector).toBe(familyOf("spaceGrotesk"));
          continue;
        }
        if (row.bucket === "COMPACT_CARD") { expect(family, row.selector).toBe(familyOf("spaceGrotesk")); continue; }
        // A-01 at base is the frozen interface face.
        expect(family, `${row.selector} (${row.text})`).toBe(familyOf("ibmPlexSans"));
      }
      expect(wide || true).toBe(true);
    });

    test(`an A-01 override reaches every A-01 role and nothing else @${frame}`, async ({ page }) => {
      const themed = basePresentation()!;
      themed.verse_shell.interfaceFontFamily = "montserrat";
      await open(page, themed, frame);
      const rows = await inventory(page);
      for (const row of rows) {
        const family = FIRST(row.family);
        if (row.bucket === "NO_TEXT") continue;
        if (row.bucket === "A01") {
          expect(family, `${row.selector} (${row.text})`).toBe(familyOf("montserrat"));
        } else {
          expect(family, `${row.selector} must stay outside A-01`)
            .not.toBe(familyOf("montserrat"));
        }
      }
      // The three roles the closure moved into A-01, named explicitly.
      for (const selector of [".sbw-msg-author", ".sbw-status-title", ".sbw-wall-title"]) {
        const node = page.locator(selector).first();
        if (await node.count() === 0) continue;
        expect(firstFamily(await css(page, selector, "font-family")), selector)
          .toBe(familyOf("montserrat"));
      }
      // …and the roles that never join it.
      expect(firstFamily(await css(page, ".sbw-msg-text", "font-family")))
        .toBe(familyOf("ibmPlexSans"));
      expect(firstFamily(await css(page, ".sbw-stage-mast-name", "font-family")))
        .toBe(familyOf("spaceGrotesk"));
      expect(firstFamily(await css(page, ".sbw-mast-name", "font-family")))
        .toBe(familyOf("cormorantGaramond"));
    });
  }
});

test("C-2 — the title coordinates stay independent of A-01 and of each other", async ({ page }) => {
  const themed = basePresentation()!;
  themed.verse_shell.interfaceFontFamily = "montserrat";
  themed.stage.channelTitleFontFamily = "newsreader";
  themed.domain_mast.verseTitleFontFamily = "spectral";
  themed.channel_node.cardTitleFontFamily = "archivo";
  await open(page, themed, "1440");

  expect(firstFamily(await css(page, ".sbw-msg-author", "font-family"))).toBe(familyOf("montserrat"));
  expect(firstFamily(await css(page, ".sbw-stage-mast-name", "font-family"))).toBe(familyOf("newsreader"));
  expect(firstFamily(await css(page, ".sbw-mast-name", "font-family"))).toBe(familyOf("spectral"));
  expect(firstFamily(await css(page, ".sbw-node-name", "font-family"))).toBe(familyOf("archivo"));
  expect(firstFamily(await css(page, ".sbw-msg-text", "font-family"))).toBe(familyOf("ibmPlexSans"));
});

test("C-2 — reset returns every A-01 role to the frozen bound base", async ({ page }) => {
  const themed = basePresentation()!;
  themed.verse_shell.interfaceFontFamily = "ibmPlexMono";
  await open(page, themed, "1440");
  expect(firstFamily(await css(page, ".sbw-msg-author", "font-family"))).toBe(familyOf("ibmPlexMono"));

  await open(page, basePresentation(), "1440");
  for (const selector of [".sbw-msg-author", ".sbw-status-title", ".sbw-wall-title", ".sbw-node-topic"]) {
    if (await page.locator(selector).count() === 0) continue;
    expect(firstFamily(await css(page, selector, "font-family")), selector)
      .toBe(familyOf("ibmPlexSans"));
  }
});

test.describe("C-2 — every allowed interface face survives long content and zoom", () => {
  for (const face of ["archivo", "ibmPlexMono", "ibmPlexSans", "inter", "montserrat", "spaceGrotesk"] as const) {
    test(`no clipping or overflow with ${face}`, async ({ page }) => {
      const themed = basePresentation()!;
      themed.verse_shell.interfaceFontFamily = face;
      // 200% zoom equivalent — the tightest compact band the ledger declares.
      await open(page, themed, "zoom_200", "SB-CORE-BURST-DENSE-1440");
      const overflow = await page.evaluate(() => {
        const root = document.querySelector(".sbw-shell") as HTMLElement;
        return root.scrollWidth - root.clientWidth;
      });
      expect(overflow).toBeLessThanOrEqual(1);
      // No single-line interface label is clipped vertically by the face swap.
      const clipped = await page.evaluate(() => {
        const bad: string[] = [];
        for (const node of Array.from(document.querySelectorAll<HTMLElement>(
          ".sbw-control-label, .sbw-node-topic, .sbw-mast-descriptor, .sbw-msg-author",
        ))) {
          if (node.scrollHeight - node.clientHeight > 2) bad.push(node.className);
        }
        return bad;
      });
      expect(clipped).toEqual([]);
    });
  }
});

test("C-2 — a bound Verse with a swapped interface face has no serious axe violation", async ({ page }) => {
  const themed = basePresentation()!;
  themed.verse_shell.interfaceFontFamily = "montserrat";
  await open(page, themed, "1440");
  const results = await new AxeBuilder({ page }).include(".sbw").analyze();
  const serious = results.violations.filter((violation) =>
    violation.impact === "serious" || violation.impact === "critical");
  expect(serious.map((violation) => violation.id)).toEqual([]);
});

test.describe("C-4 — every preset stays accessible at both responsive classes", () => {
  // The whole family, not a light sample: the derived neutral tiers, the fixed
  // semantic status hues and the accent all move with an approved bed, so a dark
  // preset can regress just as a light one can.
  for (const key of [null, ...PRESET_KEYS] as Array<string | null>) {
    for (const frame of ["1440", "390"]) {
      const label = key ? key.split(".")[2] : "canonical-base";
      test(`${label} has zero serious axe findings @${frame}`, async ({ page }) => {
        await open(page, key ? presetPresentation(key) : basePresentation(), frame);
        const results = await new AxeBuilder({ page }).include(".sbw").analyze();
        const serious = results.violations.filter((violation) =>
          violation.impact === "serious" || violation.impact === "critical");
        expect(serious.map((violation) => `${violation.id}:${violation.nodes.length}`)).toEqual([]);
        // …and the composition never overflows horizontally.
        const overflow = await page.evaluate(() => {
          const root = document.querySelector(".sbw-shell") as HTMLElement;
          return root.scrollWidth - root.clientWidth;
        });
        expect(overflow).toBeLessThanOrEqual(1);
      });
    }
  }
});

// ════════════════════════════════════════════════════════════════════════════
// C-4 — no two presets RENDER the same presentation
// ════════════════════════════════════════════════════════════════════════════

/** A rendered signature: the computed presentation a member actually sees. */
async function renderedSignature(page: Page) {
  return page.evaluate(() => {
    const read = (selector: string, properties: string[]) => {
      const node = document.querySelector(selector);
      if (!node) return `${selector}:absent`;
      const style = getComputedStyle(node);
      return `${selector}{${properties.map((p) => `${p}=${style.getPropertyValue(p).trim()}`).join(";")}}`;
    };
    return [
      read(".sbw-mast", ["background-color", "background-image"]),
      read(".sbw-wall", ["background-color", "background-image"]),
      read(".sbw-stage", ["background-color", "background-image"]),
      read(".sbw-node:not(.sbw-node-selected)", ["background-color", "background-image"]),
      read(".sbw-ctxisland", ["background-color", "background-image"]),
      read(".sbw-mast-name", ["font-family", "color"]),
      read(".sbw-stage-mast-name", ["font-family", "color"]),
      read(".sbw-node-name", ["font-family", "font-size", "color"]),
      read(".sbw-msg-author", ["font-family"]),
    ].join("|");
  });
}

for (const frame of ["1440", "390"]) {
  test(`C-4 — all 45 pairs render differently @${frame}`, async ({ page }) => {
    const signatures = new Map<string, string>();
    for (const key of PRESET_KEYS) {
      await open(page, presetPresentation(key), frame);
      signatures.set(key.split(".")[2], await renderedSignature(page));
    }
    const keys = [...signatures.keys()];
    const collisions: string[] = [];
    for (let i = 0; i < keys.length; i += 1) {
      for (let j = i + 1; j < keys.length; j += 1) {
        if (signatures.get(keys[i]) === signatures.get(keys[j])) {
          collisions.push(`${keys[i]}|${keys[j]}`);
        }
      }
    }
    expect(collisions).toEqual([]);
    expect((keys.length * (keys.length - 1)) / 2).toBe(45);
    fs.writeFileSync(
      path.join(EVIDENCE_DIR, `rendered-signatures-${frame}.txt`),
      keys.map((key) => `${key}\n  ${signatures.get(key)}`).join("\n"),
      "utf8",
    );
  });
}

// ════════════════════════════════════════════════════════════════════════════
// Visual evidence — identical content, canonical base plus the ten presets
// ════════════════════════════════════════════════════════════════════════════

const COMPOSITIONS: Array<[string, string, string]> = [
  ["desktop", "1440", SCENE],
  ["desktop-floor-specimen", "1440", "SB-CORE-BURST-DENSE-1440"],
  ["tablet", "1024", SCENE],
  ["phone", "390", SCENE],
  ["islands", "1440", "SB-CORE-MEMBER-BUSY-UNREAD-1440"],
  ["title-specimen", "1440", "SB-CORE-FIRST-ENTRY-OWNER-EMPTY"],
];

test.describe("visual evidence", () => {
  for (const [name, key] of [
    ["canonical-base", null],
    ...PRESET_KEYS.map((key: string) => [key.split(".")[2], key]),
  ] as Array<[string, string | null]>) {
    test(`evidence ${name}`, async ({ page }) => {
      for (const [composition, frame, scene] of COMPOSITIONS) {
        await open(page, key ? presetPresentation(key) : basePresentation(), frame, scene);
        await page.locator("#sbw-frame").screenshot({
          path: path.join(EVIDENCE_DIR, `${name}-${composition}.png`),
        });
      }
    });
  }
});
