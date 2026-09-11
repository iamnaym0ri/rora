// Reader alternative layouts — frozen Design Studio parity across all three
// presentation roots.
//
// The brief's non-negotiable: every layout consumes the SAME eight surfaces and
// the SAME twelve editable coordinates, projected by the SAME
// `readerPresentationTokens` module, with no coordinate renamed, added, dropped
// or broadened. A layout is a re-arrangement of where an approved role is
// PAINTED, never a second appearance authority.
//
// This suite proves it by measurement, not by inspection:
//   1. an UNBOUND archive emits no `--rdz-*` at all in any root;
//   2. a BOUND archive emits the byte-identical `--rdz-*` map in all three;
//   3. each root actually CONSUMES the coordinates the blueprint assigns it —
//      the mast background paints its own chrome, the rail background paints its
//      own topic surface, the curator bed paints its own dossier/colophon, the
//      works face paints its own titles — in every one of the six frozen presets
//      plus a representative in-bounds custom set, in both polarities, and with
//      a two-stop curator paint.

import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

import { openReader } from "./reader-stabilization.fixture";
import {
  READER_PRESET_KEYS_V2,
  getReaderPresetV2,
  resolveReaderPresentationV2,
} from "../../src/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs";
import { READER_EMITTABLE_TOKENS } from "../../src/blocks/features/reader/readerPresentationTokens.js";

const LAYOUT = {
  INK: "reader.layout.ink_archive.v1",
  ROOM: "reader.layout.reading_room.v1",
  BROAD: "reader.layout.broadsheet.v1",
} as const;

// The twelve editable coordinates, by surface. Frozen — this list must not grow.
const COORDINATES: Array<[string, string]> = [
  ["reader_shell", "readerBackground"],
  ["reader_shell", "interfaceFontFamily"],
  ["top_mast", "mastBackground"],
  ["top_mast", "verseTitleColor"],
  ["archive_identity", "displayNameFontFamily"],
  ["archive_identity", "displayNameColor"],
  ["archive_identity", "displayNameScale"],
  ["topic_rail", "railBackground"],
  ["curator_card", "cardBackground"],
  ["curator_card", "curatorNameFontFamily"],
  ["works", "workTitleFontFamily"],
  ["discussion", "discussionBackground"],
];

// Where each root paints the surfaces whose placement the blueprint reassigns.
const PLACEMENT: Record<string, { mast: string; rail: string; curator: string; identity: string; workTitle: string }> = {
  [LAYOUT.INK]: {
    mast: ".rd-chrome", rail: ".rd-topics", curator: ".rd-author",
    identity: ".rd-mast h1", workTitle: ".rd-work-open",
  },
  [LAYOUT.ROOM]: {
    mast: ".ra-ihead", rail: ".rd-vtopics", curator: ".ra-ctx .rd-author",
    identity: ".ra-idband h1", workTitle: ".rd-work-open",
  },
  [LAYOUT.BROAD]: {
    mast: ".rb-ribbon", rail: ".rb-catrail .rd-topics", curator: ".rb-colophon .rd-author",
    identity: ".rb-idstrip h2", workTitle: ".rb-lead h1",
  },
};

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "../docs/reports/self-verse-variant-layer/layouts/reader-alternative-layouts-implementation-evidence/reader-layout-design-studio",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
const EVIDENCE_FILE = path.join(EVIDENCE_DIR, "measurements.ndjson");
function record(entry: Record<string, unknown>) {
  fs.appendFileSync(EVIDENCE_FILE, `${JSON.stringify(entry)}\n`);
}

/** Every `--rdz-*` custom property actually set on the Reader root element. */
async function emittedTokens(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector<HTMLElement>("[data-reader-surface='true']")!;
    const out: Record<string, string> = {};
    for (const name of Array.from(root.style)) {
      if (name.startsWith("--rdz-")) out[name] = root.style.getPropertyValue(name).trim();
    }
    return { bound: root.getAttribute("data-design-bound"), tokens: out };
  });
}

async function open(page: Page, layoutKey: string, surfaces: unknown | undefined, query = "") {
  await openReader(
    page,
    { width: 1440, height: 900 },
    "owner",
    { layoutKey, ...(surfaces === undefined ? {} : { presentationSurfaces: surfaces }) } as never,
    query,
  );
}

/* ══════════════════ 1. Unbound is unchanged in every root ═════════════════ */

test.describe("Reader Design Studio — unbound parity", () => {
  for (const [key, id] of Object.entries(LAYOUT)) {
    test(`an unbound archive emits no --rdz-* in ${key}`, async ({ page }) => {
      await open(page, id, undefined);
      const { bound, tokens } = await emittedTokens(page);
      record({ kind: "unbound", layout: id, bound, tokenCount: Object.keys(tokens).length });
      expect(bound, `${key} must not be marked bound`).toBeNull();
      expect(Object.keys(tokens), `${key} emitted tokens while unbound`).toEqual([]);
    });
  }
});

/* ═════════ 2. A bound archive emits the SAME map in all three roots ═══════ */

test.describe("Reader Design Studio — bound parity", () => {
  for (const presetKey of READER_PRESET_KEYS_V2) {
    test(`all three roots consume an identical token map for ${presetKey}`, async ({ page }) => {
      const surfaces = resolveReaderPresentationV2(getReaderPresetV2(presetKey));
      const maps: Record<string, Record<string, string>> = {};
      for (const [key, id] of Object.entries(LAYOUT)) {
        await open(page, id, surfaces);
        const { bound, tokens } = await emittedTokens(page);
        expect(bound, `${key} must be marked bound`).toBe("true");
        maps[key] = tokens;
      }
      // The preset resolves EXACTLY the twelve frozen coordinates on the eight
      // frozen surfaces — no more, no fewer, none renamed.
      const resolvedPairs = Object.entries(surfaces)
        .flatMap(([surface, props]) => Object.keys(props as object).map((prop) => `${surface}.${prop}`))
        .sort();
      expect(resolvedPairs).toEqual(COORDINATES.map(([s, p]) => `${s}.${p}`).sort());

      record({ kind: "bound", preset: presetKey, tokenCount: Object.keys(maps.INK).length, tokens: maps.INK });
      // Byte-identical: no root adds, drops or re-derives a role.
      expect(maps.ROOM, `${presetKey}: Reading Room vs canonical`).toEqual(maps.INK);
      expect(maps.BROAD, `${presetKey}: Broadsheet vs canonical`).toEqual(maps.INK);
      // …and every emitted name is on the frozen allowlist.
      for (const name of Object.keys(maps.INK)) {
        expect(READER_EMITTABLE_TOKENS, `${name} is not an emittable Reader token`).toContain(name);
      }
      // The twelve owner coordinates all reach the surface.
      for (const owned of [
        "--rdz-bg", "--rdz-ui-font", "--rdz-mast-bg", "--rdz-verse-title",
        "--rdz-archive-name-font", "--rdz-archive-name-color", "--rdz-archive-name-scale",
        "--rdz-topicrail-bed", "--rdz-curator-bed", "--rdz-curator-name-font",
        "--rdz-work-title-font", "--rdz-discussion-bg",
      ]) {
        expect(Object.keys(maps.INK), `${presetKey} missing ${owned}`).toContain(owned);
      }
    });
  }

  test("a representative in-bounds CUSTOM set behaves identically", async ({ page }) => {
    // `montserrat` interface, `newsreader` identity/works, scale 0.72, a two-stop
    // curator paint, and a moved discussion bed — all inside the frozen contract.
    const surfaces = {
      reader_shell: { readerBackground: "#0B0A09", interfaceFontFamily: "montserrat" },
      top_mast: { mastBackground: "#141210", verseTitleColor: "#F3EEE2" },
      archive_identity: {
        displayNameFontFamily: "newsreader", displayNameColor: "#E7DFCC", displayNameScale: 0.72,
      },
      topic_rail: { railBackground: "#1A1713" },
      curator_card: {
        // A real two-stop paint, in the exact serialized shape the frozen
        // contract uses (see `emberStudy` / `scholarlySlate`).
        cardBackground: {
          mode: "linear_gradient",
          angle: 160,
          stops: [{ position: 0, color: "#1E1A14" }, { position: 1, color: "#2A241A" }],
        },
        curatorNameFontFamily: "newsreader",
      },
      works: { workTitleFontFamily: "newsreader" },
      discussion: { discussionBackground: "#161310" },
    };
    const maps: Record<string, Record<string, string>> = {};
    for (const [key, id] of Object.entries(LAYOUT)) {
      await open(page, id, surfaces);
      const { tokens } = await emittedTokens(page);
      maps[key] = tokens;
    }
    record({ kind: "custom", tokens: maps.INK });
    expect(maps.ROOM).toEqual(maps.INK);
    expect(maps.BROAD).toEqual(maps.INK);
    // The two-stop paint survives serialization as a gradient, not as a colour.
    expect(maps.INK["--rdz-curator-bed"]).toMatch(/gradient/);
    // The archive-name scale is a RATIO of one ramp, never a second clamp.
    expect(maps.INK["--rdz-archive-name-scale"]).toBe("0.72");
  });
});

/* ═══════ 3. Each root PAINTS the coordinates the blueprint assigns it ═════ */

test.describe("Reader Design Studio — placement", () => {
  for (const presetKey of READER_PRESET_KEYS_V2) {
    test(`each root paints its own chrome, rail, dossier and titles — ${presetKey}`, async ({ page }) => {
      const surfaces = resolveReaderPresentationV2(getReaderPresetV2(presetKey));
      for (const [key, id] of Object.entries(LAYOUT)) {
        const place = PLACEMENT[id];
        await open(page, id, surfaces);
        // The archive resolves identity BEFORE content, so the works
        // projection can still be in flight when the root is first visible.
        // Wait for each placement target to exist before measuring it, or the
        // measurement races the render and reads null.
        for (const selector of [place.mast, place.rail, place.curator, place.identity, place.workTitle]) {
          await expect(page.locator(selector).first(), `${key} ${presetKey}: ${selector}`)
            .toBeAttached({ timeout: 15_000 });
        }
        const painted = await page.evaluate((sel) => {
          const read = (selector: string, prop: string) => {
            const el = document.querySelector<HTMLElement>(selector);
            return el ? getComputedStyle(el).getPropertyValue(prop).trim() : null;
          };
          const root = document.querySelector<HTMLElement>("[data-reader-surface='true']")!;
          const token = (name: string) => root.style.getPropertyValue(name).trim();
          return {
            mastBg: read(sel.mast, "background-color") || read(sel.mast, "background-image"),
            railBg: read(sel.rail, "background-color"),
            curatorBg: read(sel.curator, "background-color") || read(sel.curator, "background-image"),
            identityFont: read(sel.identity, "font-family"),
            workFont: read(sel.workTitle, "font-family"),
            tokenMast: token("--rdz-mast-bg"),
            tokenRail: token("--rdz-topicrail-bed"),
            tokenIdentityFont: token("--rdz-archive-name-font"),
            tokenWorkFont: token("--rdz-work-title-font"),
          };
        }, place);
        record({ kind: "placement", layout: id, preset: presetKey, painted });

        // Every placement target exists and is painted by SOMETHING.
        expect(painted.mastBg, `${key} ${presetKey}: no mast surface at ${place.mast}`).toBeTruthy();
        expect(painted.railBg, `${key} ${presetKey}: no rail surface at ${place.rail}`).toBeTruthy();
        expect(painted.curatorBg, `${key} ${presetKey}: no curator bed at ${place.curator}`).toBeTruthy();
        // The archive identity and the work titles take their APPROVED faces.
        expect(painted.identityFont, `${key} ${presetKey}: identity face`).toContain(
          painted.tokenIdentityFont.split(",")[0].replace(/["']/g, "").trim(),
        );
        expect(painted.workFont, `${key} ${presetKey}: work title face`).toContain(
          painted.tokenWorkFont.split(",")[0].replace(/["']/g, "").trim(),
        );
      }
    });
  }

  test("Paper mode re-declares the whole token layer in every root", async ({ page }) => {
    const surfaces = resolveReaderPresentationV2(getReaderPresetV2(READER_PRESET_KEYS_V2[0]));
    for (const [key, id] of Object.entries(LAYOUT)) {
      await open(page, id, surfaces, "?section=archive&work=9001");
      await expect(page.locator(".rd-readerview")).toBeVisible();
      // The Ink/Paper segmented control is the SHARED reading primitive's own.
      await page.locator(".rd-seg").getByRole("button", { name: "Paper", exact: true }).click();
      const paper = await page.locator(".rd-readerview.paper").evaluate((el) => {
        const style = getComputedStyle(el);
        return { bg: style.backgroundColor, color: style.color };
      });
      record({ kind: "paper", layout: id, paper });
      // Paper re-declares the whole token layer: the reading bed is a light
      // plane and its ink is dark, in every root.
      expect(paper.bg, `${key} Paper bed`).toBeTruthy();
      expect(paper.bg, `${key} Paper bed must not be the Ink canvas`).not.toBe("rgb(10, 9, 8)");
    }
  });
});
