// Showcase alternative layouts — real-host certification over the canonical
// mocked Showcase endpoints. The roots may rearrange presentation only.

import AxeBuilder from "@axe-core/playwright";
import { expect, test, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { openShowcase } from "./showcase-polish.fixture";

const EVIDENCE_DIR = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  "../../../docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-implementation-evidence",
);
const MEASUREMENTS = path.join(EVIDENCE_DIR, "measurements.ndjson");
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.writeFileSync(MEASUREMENTS, "");
const LAYOUT = {
  HOME: "showcase.layout.homeRail.v1",
  PROMENADE: "showcase.layout.promenade.v1",
  CABINET: "showcase.layout.cabinet.v1",
} as const;
const TARGETS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "1280", width: 1280, height: 860 },
  { name: "1024", width: 1024, height: 820 },
  { name: "768", width: 768, height: 1024 },
  { name: "390", width: 390, height: 844 },
  { name: "320", width: 320, height: 690 },
  { name: "zoom200-640", width: 640, height: 512 },
];

function record(row: Record<string, unknown>) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  fs.appendFileSync(MEASUREMENTS, `${JSON.stringify(row)}\n`);
}

async function openLayout(page: Page, layoutKey: string | undefined, viewport = TARGETS[0], query = "") {
  await openShowcase(page, viewport, { role: "owner", onboarding: false, ...(layoutKey === undefined ? {} : { layoutKey }) }, query);
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector<HTMLElement>(".sw")!;
    const unbounded = Array.from(root.querySelectorAll<HTMLElement>("*"))
      .filter((node) => node.scrollWidth > node.clientWidth + 2 && getComputedStyle(node).overflowX === "visible")
      .map((node) => `${node.tagName}.${node.className}`.slice(0, 100));
    return {
      docClient: document.documentElement.clientWidth,
      docScroll: document.documentElement.scrollWidth,
      rootClient: root.clientWidth,
      rootScroll: root.scrollWidth,
      mains: root.querySelectorAll("main").length,
      scrollOwners: root.querySelectorAll("[data-showcase-scroll-owner]").length,
      roots: root.querySelectorAll("[data-showcase-layout-root]").length,
      unbounded,
    };
  });
}

test.describe("Showcase closed layout registry", () => {
  test("an absent key preserves canonical Home Rail", async ({ page }) => {
    await openLayout(page, undefined);
    await expect(page.locator('[data-showcase-layout-root="home-rail"]')).toHaveCount(1);
    await expect(page.locator(".sw-spine")).toBeVisible();
  });

  for (const [name, id, root] of [
    ["Home Rail", LAYOUT.HOME, "home-rail"],
    ["Exhibition Promenade", LAYOUT.PROMENADE, "promenade"],
    ["Catalogue Cabinet", LAYOUT.CABINET, "cabinet"],
  ] as const) {
    test(`${name} mounts exactly one presentation root`, async ({ page }) => {
      await openLayout(page, id);
      await expect(page.locator(`[data-showcase-layout-root="${root}"]`)).toHaveCount(1);
      await expect(page.locator("[data-showcase-layout-root]")).toHaveCount(1);
      await expect(page.locator(".sw")).toHaveAttribute("data-showcase-layout", id);
    });
  }

  test("present unknown and path-shaped keys fail closed", async ({ page }) => {
    for (const value of ["showcase.layout.unknown.v1", "../roots/ShowcaseCabinetRoot.jsx"]) {
      await openLayout(page, value);
      await expect(page.locator('[data-showcase-layout-root="unavailable"]')).toBeVisible();
      await expect(page.locator('[data-showcase-layout-root="home-rail"], [data-showcase-layout-root="promenade"], [data-showcase-layout-root="cabinet"]')).toHaveCount(0);
    }
  });
});

test("all three layouts issue the same single-runtime request ledger", async ({ browser }) => {
  const ledgers: Record<string, string[]> = {};
  for (const id of Object.values(LAYOUT)) {
    const page = await browser.newPage();
    const log = { urls: [] as string[] };
    await openShowcase(page, TARGETS[0], { role: "owner", onboarding: false, layoutKey: id }, "", log);
    await page.waitForTimeout(400);
    ledgers[id] = log.urls.slice().sort();
    expect(log.urls.filter((call) => call.includes("/showcase/runtime"))).toHaveLength(1);
    await page.close();
  }
  expect(ledgers[LAYOUT.PROMENADE]).toEqual(ledgers[LAYOUT.HOME]);
  expect(ledgers[LAYOUT.CABINET]).toEqual(ledgers[LAYOUT.HOME]);
  record({ kind: "request-ledgers", ledgers });
});

for (const [name, id, signature] of [
  ["promenade", LAYOUT.PROMENADE, ".sp-root"],
  ["cabinet", LAYOUT.CABINET, ".sc-root"],
] as const) {
  test.describe(`${name} geometry`, () => {
    for (const target of TARGETS) {
      test(`${target.name}: one root, main, and scroll owner with no document overflow`, async ({ page }) => {
        await openLayout(page, id, target);
        const measured = await geometry(page);
        record({ kind: "geometry", layout: id, target: target.name, ...measured });
        expect(measured.docScroll).toBeLessThanOrEqual(measured.docClient + 1);
        expect(measured.rootScroll).toBeLessThanOrEqual(measured.rootClient + 1);
        expect(measured.mains).toBe(1);
        expect(measured.scrollOwners).toBe(1);
        expect(measured.roots).toBe(1);
        expect(measured.unbounded).toEqual([]);
        await expect(page.locator(signature)).toBeVisible();
        if (target.name === "1440" || target.name === "390") {
          fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
          await page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}-${target.name}.png`), fullPage: true });
        }
      });
    }
  });
}

test("Promenade is art-first with a summoned Rooms model and aspect-honest panels", async ({ page }) => {
  await openLayout(page, LAYOUT.PROMENADE);
  await expect(page.locator(".sp-lintel")).toBeVisible();
  await expect(page.locator(".sp-room")).toBeVisible();
  await expect(page.locator(".sp-promenade")).toBeVisible();
  await expect(page.locator(".sw-spine, .sw-tabbar")).toHaveCount(0);
  const widths = await page.locator(".sp-panel").evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().width)));
  expect(new Set(widths).size).toBeGreaterThan(2);
  await page.getByRole("button", { name: "Rooms" }).click();
  const dialog = page.getByRole("dialog", { name: "Rooms" });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Rooms" })).toBeFocused();
  await page.getByRole("button", { name: "Rooms" }).click();
  await page.getByRole("dialog", { name: "Rooms" }).getByRole("button", { name: /Works/ }).click();
  await expect(page.locator("[data-showcase-destination-heading]")).toContainText("Works");
  await expect(page.locator("[data-showcase-destination-heading]")).toBeFocused();
});

test("Cabinet is index-first with provenance and structured records", async ({ page }) => {
  await openLayout(page, LAYOUT.CABINET);
  await expect(page.locator(".sc-mast")).toBeVisible();
  await expect(page.locator(".sc-index")).toBeVisible();
  await expect(page.locator(".sc-record.lead")).toHaveCount(1);
  await expect(page.locator(".sc-record-copy dl").first()).toBeVisible();
  await expect(page.locator(".sw-spine, .sw-tabbar")).toHaveCount(0);
});

for (const [name, id] of [["promenade", LAYOUT.PROMENADE], ["cabinet", LAYOUT.CABINET]] as const) {
  test(`${name} Work detail and browser Back restore deliberate focus`, async ({ page }) => {
    await openLayout(page, id);
    const trigger = page.locator('[data-work-id="8102"]').first();
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await expect(page.locator("[data-showcase-work-heading]")).toBeFocused();
    await page.goBack();
    await expect(page.locator('[data-role="showcase-workview"]')).toHaveCount(0);
    await expect(page.locator('[data-work-id="8102"]').first()).toBeFocused();
  });
}

test("compact Cabinet index dialog traps, escapes, and returns focus", async ({ page }) => {
  await openLayout(page, LAYOUT.CABINET, { name: "390", width: 390, height: 844 });
  const trigger = page.getByRole("button", { name: "Index" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Catalogue index" });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

for (const [name, id] of [["promenade", LAYOUT.PROMENADE], ["cabinet", LAYOUT.CABINET]] as const) {
  test(`${name} representative frames have no serious automatic accessibility violations`, async ({ page }) => {
    await openLayout(page, id);
    const results = await new AxeBuilder({ page }).include(".sw").analyze();
    const serious = results.violations.filter((violation) => ["serious", "critical"].includes(violation.impact || ""));
    record({ kind: "axe", layout: id, violations: serious.map(({ id: rule, impact, nodes }) => ({ rule, impact, nodes: nodes.length })) });
    expect(serious).toEqual([]);
  });
}
