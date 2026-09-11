// Translation Layer V1 — Phase 3 gate, browser evidence.
//
// The three Verses in `translation-gate.fixture.json` were produced by running
// three hand-written plans through the real resolver against the live database.
// Nothing here is invented: the works, curator, layout and presentation are the
// server's own projections, exported read-only by
// `backend-logic/scripts/exportTranslationGateEvidence.mjs`.
//
// What this proves, which the database alone cannot:
//   (a) each archive RENDERS, on its own registered root, without error;
//   (b) the three are visibly distinct — measured on rendered pixels, not on
//       the config values that were supposed to produce them;
//   (c) none of them shows the empty state.
//
// It uses the ordinary Reader fixture harness — same routes, same runtime
// shapes, same role model — so a surface that derived its own permissions or
// its own presentation would still be caught.

import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import { openReader, type ReaderMockOptions } from "./reader-stabilization.fixture";

const require = createRequire(import.meta.url);
const FIXTURE = require("./translation-gate.fixture.json") as {
  exportedAt: string;
  archives: Array<{
    verseId: number;
    slug: string;
    name: string;
    layoutKey: string;
    archiveDisplayName: string;
    tagline: string;
    curator: { displayName: string; bio: string };
    presentationSurfaces: Record<string, Record<string, unknown>> | null;
    works: Array<Record<string, unknown>>;
  }>;
};

const ROOT_FOR_LAYOUT: Record<string, string> = {
  "reader.layout.ink_archive.v1": ".rd-ink",
  "reader.layout.reading_room.v1": ".rd-reading-room",
  "reader.layout.broadsheet.v1": ".rd-broadsheet",
};

const VIEWPORTS = [
  { key: "desktop", width: 1440, height: 960 },
  { key: "tablet", width: 900, height: 1100 },
  { key: "phone", width: 390, height: 844 },
];

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "../docs/reports/translation-layer-v1/gate-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

function optionsFor(archive: (typeof FIXTURE.archives)[number]): ReaderMockOptions {
  return {
    layoutKey: archive.layoutKey,
    presentationSurfaces: archive.presentationSurfaces,
    worksOverride: archive.works,
    archiveDisplayName: archive.archiveDisplayName,
    curatorBio: archive.curator.bio,
  };
}

/** The rendered shell background — the honest measure of "looks different". */
async function renderedShell(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector(".rd");
    if (!root) return null;
    const style = getComputedStyle(root);
    return {
      background: style.backgroundColor,
      fontFamily: style.fontFamily,
    };
  });
}

test.describe("Translation Layer V1 — Phase 3 gate evidence", () => {
  test("every generated archive renders on its own root, populated", async ({ page }) => {
    expect(FIXTURE.archives.length).toBe(3);

    for (const archive of FIXTURE.archives) {
      const rootSelector = ROOT_FOR_LAYOUT[archive.layoutKey];
      expect(rootSelector, `unregistered layout ${archive.layoutKey}`).toBeTruthy();

      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(String(error)));

      await openReader(page, VIEWPORTS[0], "owner", optionsFor(archive));

      // (a) it rendered, on the RIGHT root, and only that root.
      await expect(page.locator(rootSelector)).toBeVisible();
      const otherRoots = Object.values(ROOT_FOR_LAYOUT).filter((s) => s !== rootSelector);
      for (const other of otherRoots) {
        await expect(page.locator(other)).toHaveCount(0);
      }

      // (c) no empty state — the archive has real works in it.
      await expect(page.getByText("No works published yet")).toHaveCount(0);
      const titles = archive.works.map((work) => (work.reader as { title: string }).title);
      await expect(page.getByText(titles[0], { exact: false }).first()).toBeVisible();

      expect(errors, `page errors on ${archive.slug}`).toEqual([]);
      page.removeAllListeners("pageerror");
    }
  });

  test("the three archives are visibly distinct in rendered pixels", async ({ page }) => {
    const rendered: Array<{ slug: string; background: string; fontFamily: string }> = [];

    for (const archive of FIXTURE.archives) {
      await openReader(page, VIEWPORTS[0], "owner", optionsFor(archive));
      const shell = await renderedShell(page);
      expect(shell, `no .rd for ${archive.slug}`).not.toBeNull();
      rendered.push({ slug: archive.slug, ...shell! });
    }

    // Measured on what the browser actually painted, so a presentation that
    // failed to project would fail here even though the config differed.
    const backgrounds = new Set(rendered.map((entry) => entry.background));
    expect(backgrounds.size, `shell backgrounds: ${JSON.stringify(rendered)}`).toBe(3);

    const fonts = new Set(rendered.map((entry) => entry.fontFamily));
    expect(fonts.size, `interface fonts: ${JSON.stringify(rendered)}`).toBeGreaterThanOrEqual(2);

    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "rendered-distinctness.json"),
      `${JSON.stringify({ measuredAt: new Date().toISOString(), rendered }, null, 2)}\n`,
    );
  });

  for (const viewport of VIEWPORTS) {
    test(`screenshots — ${viewport.key}`, async ({ page }) => {
      for (const archive of FIXTURE.archives) {
        await openReader(page, viewport, "owner", optionsFor(archive));
        await expect(page.locator(ROOT_FOR_LAYOUT[archive.layoutKey])).toBeVisible();
        await page.screenshot({
          path: path.join(EVIDENCE_DIR, `${archive.slug}-${viewport.key}.png`),
          fullPage: viewport.key !== "phone",
        });
      }
    });
  }
});
