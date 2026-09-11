import { expect, test, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import fs from "node:fs";
import path from "node:path";

import { openReader, WORKS as READER_WORKS } from "./reader-stabilization.fixture";
import { openShowcase, WORKS as SHOWCASE_WORKS } from "./showcase-polish.fixture";

const EVIDENCE = path.resolve(
  process.cwd(),
  "../docs/reports/empty-state-activation-evidence/frames",
);
fs.mkdirSync(EVIDENCE, { recursive: true });

const TARGETS = [
  { key: "desktop", width: 1440, height: 900 },
  { key: "tablet", width: 768, height: 1024 },
  { key: "phone", width: 390, height: 844 },
] as const;

const READER_LAYOUTS = {
  ink_archive: "reader.layout.ink_archive.v1",
  reading_room: "reader.layout.reading_room.v1",
  broadsheet: "reader.layout.broadsheet.v1",
} as const;

const SHOWCASE_LAYOUTS = {
  home_rail: "showcase.layout.homeRail.v1",
  promenade: "showcase.layout.promenade.v1",
  cabinet: "showcase.layout.cabinet.v1",
} as const;

const CHANNEL_LAYOUTS = {
  switchboard: "channel_hub.layout.switchboard.v1",
  stage_rail: "channel_hub.layout.stage_forward_rail.v1",
  community_map: "channel_hub.layout.community_map.v1",
} as const;

const OWNER_ZERO_SHEET = [
  ["Reader · Ink Archive", "reader-ink_archive-owner-zero-desktop.png"],
  ["Reader · Reading Room", "reader-reading_room-owner-zero-desktop.png"],
  ["Reader · Broadsheet", "reader-broadsheet-owner-zero-desktop.png"],
  ["Showcase · Home Rail", "showcase-home_rail-owner-zero-desktop.png"],
  ["Showcase · Promenade", "showcase-promenade-owner-zero-desktop.png"],
  ["Showcase · Cabinet", "showcase-cabinet-owner-zero-desktop.png"],
  ["Channel Hub · Switchboard", "channel-hub-switchboard-owner-zero-desktop.png"],
  ["Channel Hub · Stage Forward Rail", "channel-hub-stage_rail-owner-zero-desktop.png"],
  ["Channel Hub · Community Map", "channel-hub-community_map-owner-zero-desktop.png"],
] as const;

async function noBlockingAxe(page: Page, root: string) {
  const results = await new AxeBuilder({ page }).include(root).analyze();
  return results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .flatMap((violation) => violation.nodes.map((node) => (
      `${violation.id}:${node.target.join(" ")}:${node.html}`
    )));
}

async function noDocumentOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
}

async function openChannel(page: Page, layoutId: string, actor: "owner" | "visitor", state: "zero" | "one" | "two", target: typeof TARGETS[number]) {
  await page.setViewportSize({ width: Math.max(target.width + 80, 900), height: target.height + 160 });
  const scene = state === "zero"
    ? actor === "owner" ? "SB-CORE-FIRST-ENTRY-OWNER-EMPTY" : "SB-CORE-FIRST-ENTRY-VISITOR-SPARSE"
    : state === "one"
      ? actor === "owner" ? "CHX-FIRST-OWNER-ONE" : "CHX-FIRST-VISITOR-ONE"
      : actor === "owner" ? "CHX-FIRST-OWNER-TWO" : "CHX-FIRST-VISITOR-TWO";
  await page.goto(
    `/channel-hub-layouts-harness.html?layout=${encodeURIComponent(layoutId)}&scene=${scene}&vp=${target.width}&chrome=0`,
    { waitUntil: "networkidle" },
  );
  await page.locator("#chx-frame").waitFor({ state: "visible" });
  await page.waitForTimeout(220);
}

test.describe("empty-state activation contract", () => {
  test.setTimeout(12 * 60_000);

  test("Reader: nine first-run/near-zero postures per actor are honest and captured", async ({ page }) => {
    for (const [layout, layoutId] of Object.entries(READER_LAYOUTS)) {
      for (const actor of ["owner", "visitor"] as const) {
        for (const state of ["zero", "one"] as const) {
          for (const target of TARGETS) {
            await openReader(page, target, actor, {
              layoutKey: layoutId,
              emptyWorks: state === "zero",
              emptyResources: true,
              worksOverride: state === "one" ? [READER_WORKS[0]] : undefined,
            });
            const first = page.locator('[data-role="reader-first-run"]');
            if (state === "zero") {
              await expect(first).toHaveCount(1);
              await expect(page.locator('[data-role="reader-setup"]')).toHaveCount(0);
              await expect(page.locator('[data-role="verse-task-toast"]')).toHaveCount(0);
              await expect(first.locator("button")).toHaveCount(actor === "owner" ? 1 : 0);
              await expect(page.getByRole("button", { name: /^(New work|New|Share)$/i })).toHaveCount(0);
            } else {
              await expect(first).toHaveCount(0);
              await expect(page.locator("[data-work-id], .rd-work").first()).toBeVisible();
            }
            expect(await noDocumentOverflow(page), `${layout}/${actor}/${state}/${target.key} overflow`).toBe(true);
            await page.locator('[data-reader-surface="true"]').screenshot({
              path: path.join(EVIDENCE, `reader-${layout}-${actor}-${state}-${target.key}.png`),
            });
          }
        }
      }
      await openReader(page, TARGETS[0], "owner", { layoutKey: layoutId, emptyWorks: true, emptyResources: true });
      expect(await noBlockingAxe(page, '[data-reader-surface="true"]'), `${layout} owner zero axe`).toEqual([]);
      await openReader(page, TARGETS[2], "visitor", { layoutKey: layoutId, emptyWorks: true, emptyResources: true });
      expect(await noBlockingAxe(page, '[data-reader-surface="true"]'), `${layout} visitor zero axe`).toEqual([]);
    }
  });

  test("Showcase: nine first-run/near-zero postures per actor are honest and captured", async ({ page }) => {
    for (const [layout, layoutId] of Object.entries(SHOWCASE_LAYOUTS)) {
      for (const actor of ["owner", "visitor"] as const) {
        for (const state of ["zero", "one"] as const) {
          for (const target of TARGETS) {
            await openShowcase(page, target, {
              role: actor,
              onboarding: true,
              resources: [],
              works: state === "zero" ? [] : [SHOWCASE_WORKS[0]],
              layoutKey: layoutId,
            });
            const first = page.locator('[data-role="collection-empty"]').first();
            if (state === "zero") {
              await expect(first).toBeVisible();
              await expect(page.locator('[data-role="showcase-setup"]')).toHaveCount(0);
              await expect(first.locator("button")).toHaveCount(actor === "owner" ? 1 : 0);
              await expect(page.getByRole("button", { name: /^(New work|Share wall|Share this wall)$/i })).toHaveCount(0);
            } else {
              await expect(page.locator("[data-work-id]").first()).toBeVisible();
            }
            expect(await noDocumentOverflow(page), `${layout}/${actor}/${state}/${target.key} overflow`).toBe(true);
            await page.locator(".sw").first().screenshot({
              path: path.join(EVIDENCE, `showcase-${layout}-${actor}-${state}-${target.key}.png`),
            });
          }
        }
      }
      await openShowcase(page, TARGETS[0], { role: "owner", onboarding: true, resources: [], works: [], layoutKey: layoutId });
      expect(await noBlockingAxe(page, ".sw"), `${layout} owner zero axe`).toEqual([]);
      await openShowcase(page, TARGETS[2], { role: "visitor", onboarding: true, resources: [], works: [], layoutKey: layoutId });
      expect(await noBlockingAxe(page, ".sw"), `${layout} visitor zero axe`).toEqual([]);
    }
  });

  test("Channel Hub: nine first-run/near-zero postures per actor are honest and captured", async ({ page }) => {
    for (const [layout, layoutId] of Object.entries(CHANNEL_LAYOUTS)) {
      for (const actor of ["owner", "visitor"] as const) {
        for (const state of ["zero", "one"] as const) {
          for (const target of TARGETS) {
            await openChannel(page, layoutId, actor, state, target);
            const first = page.locator('#chx-frame [data-role="channel-hub-first-run"]');
            if (state === "zero") {
              await expect(first).toHaveCount(1);
              await expect(first.locator("button")).toHaveCount(actor === "owner" ? 1 : 0);
            } else {
              await expect(first).toHaveCount(0);
              await expect(page.locator("#chx-frame")).toContainText(/Synthetic fixture (line|topic)/);
            }
            const frameOverflow = await page.locator("#chx-frame").evaluate((node) => node.scrollWidth <= node.clientWidth + 1);
            expect(frameOverflow, `${layout}/${actor}/${state}/${target.key} frame overflow`).toBe(true);
            await page.locator("#chx-frame").screenshot({
              path: path.join(EVIDENCE, `channel-hub-${layout}-${actor}-${state}-${target.key}.png`),
            });
          }
        }
      }
      await openChannel(page, layoutId, "owner", "zero", TARGETS[0]);
      expect(await noBlockingAxe(page, "#chx-frame"), `${layout} owner zero axe`).toEqual([]);
      await openChannel(page, layoutId, "visitor", "zero", TARGETS[2]);
      expect(await noBlockingAxe(page, "#chx-frame"), `${layout} visitor zero axe`).toEqual([]);
    }
  });

  test("owner zero comparison sheet contains all nine native layouts", async ({ page }) => {
    const cards = OWNER_ZERO_SHEET.map(([label, filename]) => {
      const image = fs.readFileSync(path.join(EVIDENCE, filename)).toString("base64");
      return `<figure><img src="data:image/png;base64,${image}" alt=""><figcaption>${label}</figcaption></figure>`;
    }).join("");
    await page.setViewportSize({ width: 1800, height: 1900 });
    await page.setContent(`
      <style>
        * { box-sizing: border-box; }
        body { margin: 0; background: #11100f; color: #f4efe6; font-family: Inter, system-ui, sans-serif; }
        main { width: 1800px; padding: 48px; }
        h1 { margin: 0 0 30px; font: 600 34px/1.1 Georgia, serif; letter-spacing: .02em; }
        .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 22px; }
        figure { margin: 0; min-width: 0; overflow: hidden; border: 1px solid #49443d; background: #1c1a17; }
        img { display: block; width: 100%; height: 330px; object-fit: cover; object-position: top center; background: #090909; }
        figcaption { min-height: 58px; padding: 16px 18px; font-size: 17px; letter-spacing: .035em; }
      </style>
      <main id="sheet">
        <h1>First-run owner states · nine layout recipes</h1>
        <div class="grid">${cards}</div>
      </main>
    `, { waitUntil: "load" });
    await expect(page.locator("figure")).toHaveCount(9);
    await page.locator("#sheet").screenshot({
      path: path.resolve(EVIDENCE, "..", "owner-zero-nine-up.png"),
    });
  });

  test("all nine layouts resume gracefully with two items for both actors", async ({ page }) => {
    for (const layoutId of Object.values(READER_LAYOUTS)) {
      for (const actor of ["owner", "visitor"] as const) {
        await openReader(page, TARGETS[0], actor, {
          layoutKey: layoutId,
          emptyWorks: false,
          emptyResources: true,
          worksOverride: READER_WORKS.slice(0, 2),
        });
        await expect(page.locator('[data-role="reader-first-run"]')).toHaveCount(0);
        await expect(page.getByText(String(READER_WORKS[0].reader.title), { exact: true }).first()).toBeVisible();
        await expect(page.getByText(String(READER_WORKS[1].reader.title), { exact: true }).first()).toBeVisible();
        expect(await noDocumentOverflow(page)).toBe(true);
      }
    }

    for (const layoutId of Object.values(SHOWCASE_LAYOUTS)) {
      for (const actor of ["owner", "visitor"] as const) {
        await openShowcase(page, TARGETS[0], {
          role: actor,
          onboarding: true,
          resources: [],
          works: SHOWCASE_WORKS.slice(0, 2),
          layoutKey: layoutId,
        });
        await expect(page.locator('[data-role="collection-empty"]')).toHaveCount(0);
        expect(await page.locator(`[data-work-id="${SHOWCASE_WORKS[0].id}"]`).count()).toBeGreaterThan(0);
        expect(await page.locator(`[data-work-id="${SHOWCASE_WORKS[1].id}"]`).count()).toBeGreaterThan(0);
        expect(await noDocumentOverflow(page)).toBe(true);
      }
    }

    for (const layoutId of Object.values(CHANNEL_LAYOUTS)) {
      for (const actor of ["owner", "visitor"] as const) {
        await openChannel(page, layoutId, actor, "two", TARGETS[0]);
        await expect(page.locator('#chx-frame [data-role="channel-hub-first-run"]')).toHaveCount(0);
        await expect(page.locator("#chx-frame")).toContainText(/Synthetic fixture (line|topic)/);
        const frameFits = await page.locator("#chx-frame").evaluate((node) => node.scrollWidth <= node.clientWidth + 1);
        expect(frameFits).toBe(true);
      }
    }
  });
});
