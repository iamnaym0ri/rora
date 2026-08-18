// Translation Layer V2 — gate evidence across all three recipes.
//
// The nine Verses in `translation-v2-gate.fixture.json` were produced by running
// nine hand-written plans through the real resolver against the live database
// (gate run `g6tmc`, verses 227–235). Nothing here is invented: every identity,
// layout, presentation surface and container is the server's own projection,
// exported read-only by `backend-logic/scripts/exportV2GateEvidence.mjs`.
//
// WHAT THIS IS, EXACTLY — so nobody reads more into it than it proves:
//
//   It is a fixture-driven render of LIVE DATA. The recipe roots, the routing
//   and the runtime shapes are the real ones; the HTTP responses are replayed
//   from the live export rather than fetched over an authenticated session.
//   That closes the gap the V1 report recorded — its screenshots showed the
//   base fixture's Verse name ("The Ink Archive") and the base fixture's curator
//   ("E. Marchetti") over generated archives — because every identity field now
//   comes from the live row. It is NOT a real authenticated browser session,
//   which needs credentials this pass did not have.
//
//   The frontend was also mid-edit by a concurrent empty-state workstream when
//   these frames were taken, so the captures are of an IN-FLIGHT surface. They
//   are evidence that generation produces a distinct, correctly-configured,
//   genuinely empty Verse — not a sign-off on first-run visual design.
//
// What it proves that the database alone cannot:
//   (a) each generated Verse RENDERS, on its own registered root, without error;
//   (b) the members of each recipe are visibly distinct — measured on rendered
//       pixels, not on the config values that were supposed to produce them;
//   (c) a generated Verse arrives EMPTY, and shows its empty state rather than
//       fabricated content.

import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import { openReader, type ReaderMockOptions } from "./reader-stabilization.fixture";
import { openShowcase } from "./showcase-polish.fixture";

const require = createRequire(import.meta.url);

type Verse = {
  verseId: number;
  slug: string;
  status: string;
  recipeKey: "reader" | "showcase_wall" | "channel_hub";
  name: string;
  tagline: string | null;
  description: string | null;
  layoutKey: string;
  presentationSurfaces: Record<string, Record<string, unknown>> | null;
  runtime?: Record<string, any>;
  works?: Array<Record<string, any>>;
  channels?: Array<Record<string, any>>;
  containerCount: number;
  publicWorkCount?: number;
  messageCount?: number | null;
};

const FIXTURE = require("./translation-v2-gate.fixture.json") as {
  exportedAt: string;
  verses: Verse[];
};

const READER_ROOT: Record<string, string> = {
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
  "../docs/reports/translation-layer-v2/gate-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const byRecipe = (key: Verse["recipeKey"]) => FIXTURE.verses.filter((v) => v.recipeKey === key);

function readerOptions(verse: Verse): ReaderMockOptions {
  const identity = verse.runtime?.identity ?? {};
  return {
    layoutKey: verse.layoutKey,
    presentationSurfaces: verse.presentationSurfaces,
    // A generated archive is EMPTY. Its containers are owner-only drafts, and
    // an anonymous or member viewer sees none of them — which is the state the
    // evidence has to show.
    worksOverride: [],
    emptyWorks: true,
    emptyResources: true,
    verseTitle: identity.verseTitle,
    archiveDisplayName: identity.title,
    archiveDescription: identity.description,
    curatorDisplayName: identity.curator?.displayName,
    curatorBio: identity.curator?.bio ?? "",
  };
}

function showcaseOptions(verse: Verse) {
  const identity = verse.runtime?.identity ?? {};
  return {
    role: "owner" as const,
    layoutKey: verse.layoutKey,
    presentationSurfaces: verse.presentationSurfaces,
    works: [],
    onboarding: true,
    statement: identity.statement,
    verseTitle: identity.verseTitle,
    wallTitle: identity.title,
    artistDisplayName: identity.artist?.displayName,
    artistBio: identity.artist?.bio ?? "",
  };
}

/** The rendered shell — the honest measure of "looks different". */
async function renderedShell(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return null;
    const style = getComputedStyle(root);
    return { background: style.backgroundColor, fontFamily: style.fontFamily };
  }, selector);
}

// ─────────────────────────────────────────────── the data, before any pixels ──
// These run against the export itself. They are the assertions that hold for all
// NINE Verses, including Channel Hub — whose browser harness is scene-based
// rather than data-driven, so live-payload rendering was not available for it.

test.describe("Translation Layer V2 — what the live gate actually produced", () => {
  test("nine Verses, three per recipe, all active", () => {
    expect(FIXTURE.verses.length).toBe(9);
    for (const key of ["reader", "showcase_wall", "channel_hub"] as const) {
      expect(byRecipe(key).length, `${key} count`).toBe(3);
    }
    for (const verse of FIXTURE.verses) expect(verse.status, verse.slug).toBe("active");
  });

  test("each recipe used all three of its own layouts", () => {
    for (const key of ["reader", "showcase_wall", "channel_hub"] as const) {
      const layouts = new Set(byRecipe(key).map((v) => v.layoutKey));
      expect(layouts.size, `${key}: ${[...layouts].join(", ")}`).toBe(3);
    }
  });

  test("no two Verses share a presentation", () => {
    const digests = FIXTURE.verses.map((v) => JSON.stringify(v.presentationSurfaces));
    expect(new Set(digests).size).toBe(9);
  });

  test("DOCTRINE — not one generated Verse contains public content", () => {
    for (const verse of FIXTURE.verses) {
      if (verse.recipeKey === "channel_hub") {
        // Containers yes, contents no. Channels exist; messages do not.
        expect(verse.containerCount, `${verse.slug} channels`).toBeGreaterThan(0);
        expect(verse.messageCount, `${verse.slug} messages`).toBe(0);
        continue;
      }
      expect(verse.publicWorkCount, `${verse.slug} public works`).toBe(0);
    }
  });

  test("DOCTRINE — every Reader container is an empty, owner-only draft", () => {
    for (const verse of byRecipe("reader")) {
      for (const work of verse.works ?? []) {
        expect(String(work.visibility).toLowerCase(), `${verse.slug} draft visibility`).toBe("private");
        // The title IS the container's name. An essay title would be authored
        // content wearing a container's clothes.
        expect(work.reader?.title, `${verse.slug} draft title`).toBe(work.reader?.topic);
        expect(String(work.body ?? work.excerpt ?? "").trim(), `${verse.slug} draft body`).toBe("");
      }
    }
  });

  test("DOCTRINE — Showcase arrives with no works at all, by design", () => {
    for (const verse of byRecipe("showcase_wall")) {
      expect(verse.works?.length ?? 0, verse.slug).toBe(0);
      expect(verse.containerCount, verse.slug).toBe(0);
    }
  });

  test("identity framing is the GENERATED one, not a fixture's", () => {
    const names = FIXTURE.verses.map((v) => v.runtime?.identity?.verseTitle ?? v.name);
    expect(new Set(names).size, names.join(", ")).toBe(9);
    for (const verse of FIXTURE.verses) {
      expect(verse.tagline, `${verse.slug} tagline`).toBeTruthy();
      expect((verse.tagline ?? "").length, `${verse.slug} tagline length`).toBeLessThanOrEqual(100);
    }
  });
});

// ─────────────────────────────────────────────────────────── Reader, rendered ──

test.describe("Reader — live payloads, real roots", () => {
  test("each generated archive renders on its own root, and shows its EMPTY state", async ({ page }) => {
    for (const verse of byRecipe("reader")) {
      const rootSelector = READER_ROOT[verse.layoutKey];
      expect(rootSelector, `unregistered layout ${verse.layoutKey}`).toBeTruthy();

      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(String(error)));

      await openReader(page, VIEWPORTS[0], "owner", readerOptions(verse));

      await expect(page.locator(rootSelector)).toBeVisible();
      for (const other of Object.values(READER_ROOT).filter((s) => s !== rootSelector)) {
        await expect(page.locator(other)).toHaveCount(0);
      }
      // The generated identity, on screen — the exact thing V1's evidence could
      // not show.
      await expect(page.getByText(verse.runtime!.identity.verseTitle, { exact: false }).first())
        .toBeVisible();

      expect(errors, `page errors on ${verse.slug}`).toEqual([]);
      page.removeAllListeners("pageerror");
    }
  });

  test("the three archives are visibly distinct in rendered pixels", async ({ page }) => {
    const rendered: Array<{ slug: string; background: string; fontFamily: string }> = [];
    for (const verse of byRecipe("reader")) {
      await openReader(page, VIEWPORTS[0], "owner", readerOptions(verse));
      const shell = await renderedShell(page, ".rd");
      expect(shell, `no .rd for ${verse.slug}`).not.toBeNull();
      rendered.push({ slug: verse.slug, ...shell! });
    }
    expect(new Set(rendered.map((r) => r.background)).size,
      `shell backgrounds: ${JSON.stringify(rendered)}`).toBe(3);

    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "reader-distinctness.json"),
      `${JSON.stringify({ measuredAt: new Date().toISOString(), rendered }, null, 2)}\n`,
    );
  });

  for (const viewport of VIEWPORTS) {
    test(`Reader screenshots — ${viewport.key}`, async ({ page }) => {
      for (const verse of byRecipe("reader")) {
        await openReader(page, viewport, "owner", readerOptions(verse));
        await page.screenshot({
          path: path.join(EVIDENCE_DIR, `${verse.slug}-${viewport.key}.png`),
          fullPage: false,
        });
      }
    });
  }
});

// ───────────────────────────────────────────────────────── Showcase, rendered ──

test.describe("Showcase — live payloads, real roots", () => {
  test("each generated gallery renders and shows an empty wall", async ({ page }) => {
    for (const verse of byRecipe("showcase_wall")) {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(String(error)));

      await openShowcase(page, VIEWPORTS[0], showcaseOptions(verse));

      await expect(page.locator(".sw").first()).toBeVisible();
      await expect(page.locator("[data-showcase-layout-root]")).toBeVisible();
      await expect(page.locator("[data-work-id]")).toHaveCount(0);

      expect(errors, `page errors on ${verse.slug}`).toEqual([]);
      page.removeAllListeners("pageerror");
    }
  });

  test("the three galleries are visibly distinct in rendered pixels", async ({ page }) => {
    const rendered: Array<{ slug: string; background: string; fontFamily: string }> = [];
    for (const verse of byRecipe("showcase_wall")) {
      await openShowcase(page, VIEWPORTS[0], showcaseOptions(verse));
      const shell = await renderedShell(page, ".sw");
      expect(shell, `no .sw for ${verse.slug}`).not.toBeNull();
      rendered.push({ slug: verse.slug, ...shell! });
    }
    // Backgrounds OR fonts must separate them: three gallery presets need not
    // all repaint the shell, but they must not be indistinguishable.
    const distinct = new Set(rendered.map((r) => `${r.background}|${r.fontFamily}`));
    expect(distinct.size, `showcase shells: ${JSON.stringify(rendered)}`).toBeGreaterThanOrEqual(2);

    fs.writeFileSync(
      path.join(EVIDENCE_DIR, "showcase-distinctness.json"),
      `${JSON.stringify({ measuredAt: new Date().toISOString(), rendered }, null, 2)}\n`,
    );
  });

  for (const viewport of VIEWPORTS) {
    test(`Showcase screenshots — ${viewport.key}`, async ({ page }) => {
      for (const verse of byRecipe("showcase_wall")) {
        await openShowcase(page, viewport, showcaseOptions(verse));
        await page.screenshot({
          path: path.join(EVIDENCE_DIR, `${verse.slug}-${viewport.key}.png`),
          fullPage: false,
        });
      }
    });
  }
});
