// Channel Hub — alternative layouts: state + responsive EVIDENCE matrix.
//
// Captures the blueprint's state catalog for Stage rail and Community map, plus
// canonical before/after frames, from the FIXTURE-ONLY harness. Every frame uses
// the same deterministic R1B fixture the canonical Switchboard evidence uses, so
// the three layouts can be compared 1:1 on identical data, identical identity
// and identical control truth.
//
// This suite captures; the assertions live in channel-hub-alt-layouts.spec.ts.

import { test, Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const EVIDENCE_DIR = path.resolve(
  process.cwd(),
  "./test-results/recipe-era/self-verse-variant-layer/layouts/alt-layout-evidence",
);
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

const LAYOUT: Record<string, string> = {
  switchboard: "channel_hub.layout.switchboard.v1",
  rail: "channel_hub.layout.stage_forward_rail.v1",
  map: "channel_hub.layout.community_map.v1",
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
const SPREAD = ["1440", "768", "390"];

// The blueprint's state catalog, expressed in the fixture scenes that carry it.
const STATES: Array<[string, string]> = [
  ["01-floor-home", "SB-CORE-FIRST-ENTRY-VISITOR-SPARSE"],
  ["02-selected-channel", "SB-CORE-OWNER-NORMAL-1440"],
  ["03-unread-elsewhere", "SB-CORE-MEMBER-BUSY-UNREAD-1440"],
  ["04-dense-long-list", "SB-CORE-BURST-DENSE-1440"],
  ["05-restricted-posting-off", "SB-POLICY-POSTING-DISABLED-READONLY"],
  ["06-empty-channel", "SB-CORE-FIRST-ENTRY-OWNER-EMPTY"],
  ["07-tombstone", "SB-CONTENT-REMOVED-RESTRICTED"],
  ["08-loading-skeleton", "SB-NET-INITIAL-LOADING"],
  ["09-stale", "SB-NET-STALE"],
  // Board 10 needs offline WITH cached rows. The shared offline fixture proves
  // the status only (recon D-3), so the harness composes the real case.
  ["10-offline-status-only", "SB-NET-OFFLINE"],
  ["10b-offline-with-cached-rows", "CHX-OFFLINE-WITH-CACHED-ROWS"],
  ["11-recoverable-error", "SB-NET-RECOVERABLE-ERROR"],
  ["12-typed-denial-403", "HARNESS-403-DENIED"],
  ["12b-unavailable-503", "HARNESS-503-UNAVAILABLE"],
  ["13-long-names", "SB-CONTENT-LONG-NAMES"],
  ["14-private-outsider", "SB-POLICY-PRIVATE-OUTSIDER"],
  ["15-attachment-media", "SB-CONTENT-ATTACHMENT-MEDIA"],
  ["16-mixed-kinds", "SB-CONTENT-MIXED-CHANNELS"],
  ["17-failed-send", "SB-NET-FAILED-SEND"],
];

async function open(page: Page, layout: string, scene: string, vp: string) {
  const { w, h } = VIEWPORTS[vp];
  await page.setViewportSize({ width: Math.max(w + 80, 900), height: h + 160 });
  await page.goto(
    `/channel-hub-layouts-harness.html?layout=${encodeURIComponent(LAYOUT[layout])}&scene=${scene}&vp=${vp}&chrome=0`,
    { waitUntil: "networkidle" },
  );
  await page.locator("#chx-frame").waitFor({ state: "visible" });
  await page.waitForTimeout(220);
}

async function shot(page: Page, name: string) {
  await page.locator("#chx-frame").screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`) });
}

test.describe("state catalog — every state at desktop, tablet and phone", () => {
  for (const layout of ["rail", "map"]) {
    for (const [name, scene] of STATES) {
      for (const vp of SPREAD) {
        test(`${layout} ${name} @${vp}`, async ({ page }) => {
          await open(page, layout, scene, vp);
          await shot(page, `${layout}-${name}-${vp}`);
        });
      }
    }
  }
});

test.describe("all seven targets for the load-bearing states", () => {
  const CORE: Array<[string, string]> = [
    ["default", "SB-CORE-FIRST-ENTRY-VISITOR-SPARSE"],
    ["selected", "SB-CORE-OWNER-NORMAL-1440"],
    ["offline", "SB-NET-OFFLINE"],
    ["restricted", "SB-POLICY-POSTING-DISABLED-READONLY"],
  ];
  for (const layout of ["rail", "map"]) {
    for (const [name, scene] of CORE) {
      for (const vp of ALL_TARGETS) {
        test(`${layout} ${name} @${vp}`, async ({ page }) => {
          await open(page, layout, scene, vp);
          await shot(page, `targets-${layout}-${name}-${vp}`);
        });
      }
    }
  }
});

test.describe("context surfaces in both alternatives", () => {
  for (const layout of ["rail", "map"]) {
    for (const [tag, index] of [["people", 0], ["material", 1], ["reference", 2]] as Array<[string, number]>) {
      for (const vp of SPREAD) {
        test(`${layout} context-${tag} @${vp}`, async ({ page }) => {
          await open(page, layout, "SB-CORE-OWNER-NORMAL-1440", vp);
          const triggers = page.locator(".chx-ctxtrigger");
          if (await triggers.count() > index) {
            await triggers.nth(index).click();
            await page.waitForTimeout(340);
          }
          await shot(page, `${layout}-context-${tag}-${vp}`);
        });
      }
    }
  }
});

test.describe("summoned navigation surfaces", () => {
  test("rail: summoned drawer @768", async ({ page }) => {
    await open(page, "rail", "SB-CORE-BURST-DENSE-1440", "768");
    await page.locator(".chxr-spine-nav").click();
    await page.waitForTimeout(280);
    await shot(page, "rail-summoned-drawer-768");
  });

  test("rail: navigator sheet @390", async ({ page }) => {
    await open(page, "rail", "SB-CORE-BURST-DENSE-1440", "390");
    await page.locator(".chxr-bar-btn").nth(1).click();
    await page.waitForTimeout(280);
    await shot(page, "rail-navigator-sheet-390");
  });

  test("map: room-map dialog @1024", async ({ page }) => {
    await open(page, "map", "SB-CORE-BURST-DENSE-1440", "1024");
    await page.locator(".chxm-tower").nth(1).click();
    await page.waitForTimeout(280);
    await shot(page, "map-roommap-dialog-1024");
  });

  test("map: room tabs browse another room without leaving the conversation @1440", async ({ page }) => {
    await open(page, "map", "SB-CORE-BURST-DENSE-1440", "1440");
    const tabs = page.locator(".chxm-roomtab");
    if (await tabs.count() > 1) {
      await tabs.nth(1).click();
      await page.waitForTimeout(220);
    }
    await shot(page, "map-roomtabs-browse-1440");
  });
});

test.describe("canonical Switchboard before/after frames", () => {
  for (const vp of ["1440", "768", "390"]) {
    test(`switchboard unchanged @${vp}`, async ({ page }) => {
      await open(page, "switchboard", "SB-CORE-OWNER-NORMAL-1440", vp);
      await shot(page, `canonical-switchboard-${vp}`);
    });
  }
});
