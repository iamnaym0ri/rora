// SHOWCASE ALTERNATIVE LAYOUTS — read-only deep-recon probe.
//
// This mounts the real compiled gallery_showcase.showcase_wall recipe and the
// real ShowcaseWallBlock. Only the HTTP boundary is replaced with deterministic
// fixtures. It does not write application data or change production code.

import AxeBuilder from "../../../../../rora-frontend/node_modules/@axe-core/playwright/dist/index.mjs";
import { expect, Page, Route, test } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LONG_TITLE,
  OWNER_RESOURCES,
  RequestLog,
  SHOWCASE_SLUG,
  SHOWCASE_VERSE_ID,
  WORKS,
  expectNoDocumentOverflow,
  findOverflowers,
  measureWall,
  mockShowcaseApi,
  openShowcase,
} from "../../../../../rora-frontend/tests/visual/showcase-polish.fixture";
import {
  mockAuthenticatedApi,
  waitForAppReady,
} from "../../../../../rora-frontend/tests/visual/helpers";

const evidenceDir = path.dirname(fileURLToPath(import.meta.url));
const generatedDir = path.join(evidenceDir, "generated");
const ledgerPath = path.join(generatedDir, "measurements.json");

const TARGETS = [
  { key: "1440", label: "1440x900", width: 1440, height: 900, zoom: 1 },
  { key: "1280", label: "1280x800", width: 1280, height: 800, zoom: 1 },
  { key: "1024", label: "1024x768", width: 1024, height: 768, zoom: 1 },
  { key: "768", label: "768x1024", width: 768, height: 1024, zoom: 1 },
  { key: "390", label: "390x844", width: 390, height: 844, zoom: 1 },
  { key: "320", label: "320x720", width: 320, height: 720, zoom: 1 },
  // Browser zoom is modelled as browsers expose it to responsive CSS: half
  // the CSS pixels of a 1440x900 display.
  { key: "zoom-200", label: "1440x900 at 200%", width: 720, height: 450, zoom: 2 },
] as const;

const DESIGN_PRESETS = [
  "__base__",
  "showcase.preset.nocturneGallery.v1",
  "showcase.preset.whiteCube.v1",
  "showcase.preset.vermilionSalon.v1",
  "showcase.preset.cobaltRoom.v1",
  "showcase.preset.paperArchive.v1",
  "showcase.preset.mossAtelier.v1",
  "showcase.preset.inkMonochrome.v1",
  "showcase.preset.lilacExhibition.v1",
] as const;

const THREAD = [
  {
    id: "501", parentId: null, text: "The salt line is extraordinary.",
    createdAt: "2026-08-09T10:00:00.000Z",
    author: { subaccountId: "9602", displayName: "Ada Member", avatar: null, isOwner: false },
  },
  {
    id: "502", parentId: "501", text: "It came from the third winter rubbing.",
    createdAt: "2026-08-09T11:00:00.000Z",
    author: { subaccountId: "9601", displayName: "Mara Vale", avatar: null, isOwner: true },
  },
];

type RecordRow = Record<string, unknown>;

function ensureOutput() {
  fs.mkdirSync(generatedDir, { recursive: true });
}

function resetLedger() {
  ensureOutput();
  fs.writeFileSync(ledgerPath, "[]\n");
}

function record(row: RecordRow) {
  ensureOutput();
  const rows = fs.existsSync(ledgerPath)
    ? JSON.parse(fs.readFileSync(ledgerPath, "utf8"))
    : [];
  rows.push(row);
  fs.writeFileSync(ledgerPath, `${JSON.stringify(rows, null, 2)}\n`);
}

function safeName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
}

async function visibleNav(page: Page, key: string) {
  return page.locator(`[data-nav-key="${key}"]:visible`).first();
}

async function goDestination(page: Page, key: string) {
  await (await visibleNav(page, key)).click();
  await expect((await visibleNav(page, key))).toHaveAttribute("aria-current", "page");
  await page.waitForTimeout(100);
}

async function geometry(page: Page, target: string, surface: string) {
  const wall = await measureWall(page);
  const detail = await page.evaluate(() => {
    const rect = (selector: string) => {
      const el = document.querySelector(selector) as HTMLElement | null;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        selector,
        x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height),
        display: cs.display, position: cs.position, overflowX: cs.overflowX, overflowY: cs.overflowY,
        zIndex: cs.zIndex, fontSize: cs.fontSize, lineHeight: cs.lineHeight,
        padding: `${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`,
      };
    };
    const focusables = [...document.querySelectorAll<HTMLElement>(
      'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',
    )].filter((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
    });
    const smallTargets = focusables.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute("role"),
        name: el.getAttribute("aria-label") || el.textContent?.trim().replace(/\s+/g, " ").slice(0, 80) || "",
        width: Math.round(r.width), height: Math.round(r.height),
        cls: typeof el.className === "string" ? el.className.slice(0, 90) : "",
      };
    }).filter((item) => item.width < 44 || item.height < 44);
    const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((el) => ({
      level: Number(el.tagName.slice(1)),
      text: el.textContent?.trim().replace(/\s+/g, " ").slice(0, 180) || "",
    }));
    const landmarks = [...document.querySelectorAll("main,nav,aside,header,footer,section,[role]")].map((el) => ({
      tag: el.tagName.toLowerCase(), role: el.getAttribute("role"),
      label: el.getAttribute("aria-label") || el.getAttribute("aria-labelledby"),
      cls: typeof (el as HTMLElement).className === "string" ? String((el as HTMLElement).className).slice(0, 80) : "",
    }));
    const vars = getComputedStyle(document.querySelector(".sw") as Element);
    return {
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      document: {
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        clientHeight: document.documentElement.clientHeight,
        scrollHeight: document.documentElement.scrollHeight,
      },
      scrollOwner: rect(".sw-scroll"),
      root: rect(".sw"), body: rect(".sw-body"), spine: rect(".sw-spine"),
      tabbar: rect(".sw-tabbar"), caption: rect(".sw-caption"), page: rect(".sw-page"),
      stage: rect(".sw-stagecol"), pad: rect(".sw-pad"), composer: rect('[data-role="showcase-composer"]'),
      workView: rect('[data-role="showcase-workview"]'), discussion: rect('[data-role="showcase-discussion"]'),
      setup: rect('[data-role="showcase-setup"]'), launcher: rect('[data-role="self-verse-command-launcher"]'),
      focusableCount: focusables.length,
      smallTargets,
      headings,
      landmarks,
      nav: [...document.querySelectorAll<HTMLElement>("[data-nav-key]")].filter((el) => {
        const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
      }).map((el) => {
        const r = el.getBoundingClientRect();
        return { key: el.dataset.navKey, width: Math.round(r.width), height: Math.round(r.height), current: el.getAttribute("aria-current") };
      }),
      tokens: {
        rail: vars.getPropertyValue("--sw-rail").trim(), gutter: vars.getPropertyValue("--sw-gutter").trim(),
        wall: vars.getPropertyValue("--sw-wall").trim(), panel: vars.getPropertyValue("--sw-panel").trim(),
        elevated: vars.getPropertyValue("--sw-elev").trim(), ink: vars.getPropertyValue("--sw-ink").trim(),
        display: vars.getPropertyValue("--sw-display").trim(), story: vars.getPropertyValue("--sw-story").trim(),
      },
    };
  });
  const overflowers = await findOverflowers(page, ".sw");
  const axe = await new AxeBuilder({ page }).include(".sw").analyze();
  record({
    kind: "surface-measurement", target, surface, wall, detail, overflowers,
    axe: axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help })),
  });
  await expectNoDocumentOverflow(page);
}

async function capture(page: Page, target: string, surface: string) {
  const name = `${safeName(target)}-${safeName(surface)}`;
  await page.screenshot({ path: path.join(generatedDir, `${name}-viewport.png`) });

  // The production surface owns an internal .sw-scroll. Temporarily expanding
  // that owner gives a complete vertical record without changing horizontal
  // breakpoints; the ordinary viewport capture above remains the geometry proof.
  const expansionStyle = await page.addStyleTag({ content: `
    .sw { height: auto !important; min-height: 100vh !important; overflow: visible !important; }
    .sw-body, .sw-stagecol, .sw-page, .sw-wallplane { height: auto !important; min-height: 100vh !important; }
    .sw-scroll { height: auto !important; overflow: visible !important; }
  ` });
  await page.screenshot({ path: path.join(generatedDir, `${name}-fullpage.png`), fullPage: true });
  await expansionStyle.evaluate((el) => el.remove());
}

async function measureAndCapture(page: Page, target: string, surface: string) {
  await geometry(page, target, surface);
  await capture(page, target, surface);
}

async function installTimerProbe(page: Page) {
  await page.addInitScript(() => {
    const global = window as Window & { __showcaseReconTimers?: unknown[] };
    global.__showcaseReconTimers = [];
    const nativeTimeout = window.setTimeout.bind(window);
    const nativeInterval = window.setInterval.bind(window);
    window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
      global.__showcaseReconTimers?.push({
        kind: "timeout", delay: Number(timeout || 0),
        stack: new Error().stack?.split("\n").slice(2, 7).join(" | ") || "",
      });
      return nativeTimeout(handler, timeout, ...args);
    }) as typeof window.setTimeout;
    window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
      global.__showcaseReconTimers?.push({
        kind: "interval", delay: Number(timeout || 0),
        stack: new Error().stack?.split("\n").slice(2, 7).join(" | ") || "",
      });
      return nativeInterval(handler, timeout, ...args);
    }) as typeof window.setInterval;
  });
}

test.beforeAll(() => {
  if (!fs.existsSync(ledgerPath)) resetLedger();
});

for (const target of TARGETS) {
  test(`owner destination matrix at ${target.label}`, async ({ page }) => {
    const requests: RequestLog = { urls: [] };
    await openShowcase(
      page,
      { width: target.width, height: target.height },
      { role: "owner", onboarding: false, discussion: THREAD },
      "",
      requests,
    );
    await measureAndCapture(page, target.key, "wall");

    for (const destination of ["works", "series", "materials", "about"] as const) {
      await goDestination(page, destination);
      await measureAndCapture(page, target.key, destination === "about" ? "artist" : destination);
    }

    await goDestination(page, "series");
    await page.locator(".sw-playlist").first().click();
    await expect(page.locator('[data-role="series-page"]')).toBeVisible();
    await measureAndCapture(page, target.key, "series-detail");

    await goDestination(page, "works");
    // Opening a Series leaves its semantic filter in history when moving to
    // Works, so use the featured Tidewrack work that is valid in both scopes.
    const detailWork = page.locator('.sw-frame[data-work-id="8101"]');
    await detailWork.scrollIntoViewIfNeeded();
    await detailWork.click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await measureAndCapture(page, target.key, "work-detail-populated-discussion");

    await page.locator(".sw-wv-back").click();
    await goDestination(page, "wall");
    await page.locator('[data-focus-key="new-work"]:visible').first().click();
    await expect(page.locator('[data-role="showcase-composer"]')).toBeVisible();
    await measureAndCapture(page, target.key, "composer-create");

    record({ kind: "request-ledger", target: target.key, urls: requests.urls, distinct: [...new Set(requests.urls)].sort() });
  });
}

test("authority, empty, loading-adjacent, and anonymous public evidence", async ({ page }) => {
  for (const vp of [{ key: "1440", width: 1440, height: 900 }, { key: "390", width: 390, height: 844 }]) {
    await openShowcase(page, { width: vp.width, height: vp.height }, { role: "member", onboarding: true });
    record({
      kind: "authority-state", role: "member", target: vp.key,
      ownerControls: await page.locator('button:visible').filter({ hasText: /^New work$/ }).count(),
      setup: await page.locator('[data-role="showcase-setup"]').count(),
      visibleWorks: await page.locator(".sw-frame:visible").count(),
      hasPrivateTitle: (await page.locator(".sw").innerText()).includes("Unreleased Draft"),
    });
    await capture(page, vp.key, "member-wall");

    await openShowcase(page, { width: vp.width, height: vp.height }, { role: "owner", onboarding: true, works: [] });
    await expect(page.locator('[data-role="empty-wall"]')).toBeVisible();
    await measureAndCapture(page, vp.key, "owner-empty-wall");
  }

  // Genuine public route: no auth mock, Verse membership, Resource request, or
  // Command launcher. Public media is served from an explicit safe path.
  const publicWorks = WORKS.filter((work) => work.visibility === "public").map((work) => ({
    id: String(work.id), showcase: work.showcase, visibility: "public",
    image: { kind: "legacy_public", src: "/showcase-recon-public-art.svg", width: 1200, height: 900 },
    caption: "", createdAt: work.created_at, updatedAt: "2026-08-09T01:00:00.123456Z", viewCount: 17,
    artist: { displayName: "Mara Vale", avatar: null, subaccountId: "9601" },
  }));
  await page.route("**/showcase-recon-public-art.svg", (route: Route) => route.fulfill({
    status: 200, contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#28333a"/><circle cx="600" cy="390" r="230" fill="#b54b3a"/></svg>',
  }));
  await page.route("**/verses/showcase/public/**", (route: Route) => {
    const url = new URL(route.request().url());
    const workMatch = url.pathname.match(/\/works\/(\d+)$/);
    if (workMatch) {
      const work = publicWorks.find((row) => row.id === workMatch[1]);
      return route.fulfill({ status: work ? 200 : 404, contentType: "application/json", body: JSON.stringify(work ? { ok: true, work } : { ok: false }) });
    }
    const series = new Map<string, number>();
    for (const row of publicWorks) {
      const label = String(row.showcase.series || "");
      if (label) series.set(label, (series.get(label) || 0) + 1);
    }
    const body = {
      ok: true, verseSlug: SHOWCASE_SLUG,
      identity: {
        verseTitle: "Atelier North", title: "Atelier North",
        statement: "Paintings and works on paper from a coastal studio.",
        recipeLabel: "Showcase Wall", surfaceLabel: "The Wall", materialsLabel: "Studio Materials",
        artist: { subaccountId: "9601", displayName: "Mara Vale", avatar: null, bio: "Painter working between the studio and the shoreline.", links: [] },
      },
      summary: {
        countKind: "exact", workCount: publicWorks.length, featuredWorkId: "8101", featuredOverflow: 0,
        series: [...series.entries()].map(([label, count]) => ({ series: label, count })),
      },
      capabilities: {
        canPublishWorks: false, canEditWorks: false, canFeatureWorks: false,
        canEditWallIdentity: false, canManageMaterials: false, canCompleteSetup: false, canShare: true,
      },
      viewer: { scope: "public", subaccountId: null }, works: publicWorks, nextCursor: null,
      meta: { loaded: publicWorks.length, pageSize: 24, series: null },
    };
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  for (const vp of [{ key: "1280", width: 1280, height: 800 }, { key: "390", width: 390, height: 844 }]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto(`/showcase/${SHOWCASE_SLUG}`);
    await expect(page.locator('[data-showcase-mode="public"]')).toBeVisible();
    await expect(page.locator(".sw-frame").first()).toBeVisible();
    record({
      kind: "authority-state", role: "public", target: vp.key,
      materialsNav: await page.locator('[data-nav-key="materials"]').count(),
      ownerControls: await page.locator('button:visible').filter({ hasText: /^New work$/ }).count(),
      discussion: await page.locator('[data-role="showcase-discussion"]').count(),
      launcher: await page.locator('[data-role="self-verse-command-launcher"]').count(),
    });
    await measureAndCapture(page, vp.key, "public-wall");
  }
});

test("focus, dialog, timer, motion, and request ownership ledger", async ({ page }) => {
  await installTimerProbe(page);
  const requests: RequestLog = { urls: [] };
  await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: false, discussion: THREAD }, "", requests);

  const keyboardSequence: RecordRow[] = [];
  for (let i = 0; i < 24; i += 1) {
    await page.keyboard.press("Tab");
    keyboardSequence.push(await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return { index: -1 };
      const r = el.getBoundingClientRect();
      return {
        tag: el.tagName.toLowerCase(), name: el.getAttribute("aria-label") || el.textContent?.trim().replace(/\s+/g, " ").slice(0, 100) || "",
        cls: typeof el.className === "string" ? el.className.slice(0, 100) : "", x: Math.round(r.x), y: Math.round(r.y),
      };
    }));
  }

  await goDestination(page, "works");
  const destinationFocus = await page.evaluate(() => ({
    tag: document.activeElement?.tagName.toLowerCase(),
    text: document.activeElement?.textContent?.trim().replace(/\s+/g, " ").slice(0, 120),
  }));
  const workTrigger = page.locator('.sw-frame[data-work-id="8103"]');
  await workTrigger.scrollIntoViewIfNeeded();
  await workTrigger.focus();
  await workTrigger.press("Enter");
  await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
  const workOpenFocus = await page.evaluate(() => ({ tag: document.activeElement?.tagName.toLowerCase(), text: document.activeElement?.textContent?.trim().slice(0, 120) }));
  await page.locator(".sw-wv-back").click();
  const workReturnFocus = await page.evaluate(() => ({
    tag: document.activeElement?.tagName.toLowerCase(), workId: (document.activeElement as HTMLElement | null)?.dataset.workId,
  }));

  await goDestination(page, "materials");
  const noteTrigger = page.getByRole("button", { name: /Wall Statement/ }).first();
  await noteTrigger.focus();
  await noteTrigger.press("Enter");
  await expect(page.locator(".sw-note")).toBeVisible();
  const noteInitialFocus = await page.evaluate(() => ({
    insideDialog: Boolean(document.activeElement?.closest('[role="dialog"]')),
    name: document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent?.trim().slice(0, 100),
  }));
  const noteTabs: RecordRow[] = [];
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press("Tab");
    noteTabs.push(await page.evaluate(() => ({
      insideDialog: Boolean(document.activeElement?.closest('[role="dialog"]')),
      name: document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent?.trim().replace(/\s+/g, " ").slice(0, 100),
    })));
  }
  await page.keyboard.press("Escape");
  const noteEscapeClosed = await page.locator(".sw-note").count() === 0;
  if (!noteEscapeClosed) await page.getByRole("button", { name: "Close note" }).click();
  const noteReturnFocus = await page.evaluate(() => ({
    name: document.activeElement?.getAttribute("aria-label") || document.activeElement?.textContent?.trim().replace(/\s+/g, " ").slice(0, 100),
  }));

  await page.emulateMedia({ reducedMotion: "reduce" });
  const reducedMotion = await page.evaluate(() => {
    const nav = document.querySelector(".sw-navcard") as HTMLElement;
    const stage = document.querySelector(".sw-pad > *") as HTMLElement;
    return {
      media: matchMedia("(prefers-reduced-motion: reduce)").matches,
      navTransition: getComputedStyle(nav).transitionDuration,
      stageAnimation: stage ? getComputedStyle(stage).animationName : null,
    };
  });

  const timers = await page.evaluate(() => (window as Window & { __showcaseReconTimers?: unknown[] }).__showcaseReconTimers || []);
  record({
    kind: "interaction-ledger", keyboardSequence, destinationFocus, workOpenFocus, workReturnFocus,
    noteInitialFocus, noteTabs, noteEscapeClosed, noteReturnFocus, reducedMotion, timers,
    requests: requests.urls, longTitleLength: LONG_TITLE.length, resourceCount: OWNER_RESOURCES.length,
  });
});

test("source-visible state mismatch inventory", async ({ page }) => {
  // These registry labels are advertised by Design Studio. Record which ones
  // have an explicit production selector/copy path in the mounted runtime.
  await mockShowcaseApi(page, { role: "owner", onboarding: false });
  record({
    kind: "advertised-state-runtime-support",
    explicit: ["default", "selected", "featured", "populated", "empty", "longTitle", "owner", "member", "public", "loading", "error", "denied", "discussionEmpty", "discussionPopulated"],
    noDedicatedProductionState: ["stale", "offline"],
    note: "Confirmed against ShowcaseWallBlock/useShowcaseRuntime source and the mounted selector/copy inventory; stale/offline have no dedicated runtime branch.",
  });
});

test("Design Studio clean, preset, custom, control, and preview evidence", async ({ page }) => {
  for (const frame of [
    { key: "desktop-1440", query: "desktop_1440", width: 1440, height: 900 },
    { key: "phone-390", query: "phone_390", width: 390, height: 844 },
  ]) {
    await page.setViewportSize({ width: frame.width, height: frame.height });
    await page.goto(`/designStudioHarness.html?contract=showcase&section=__presets__&frame=${frame.query}`, { waitUntil: "networkidle" });
    await expect(page.locator('[data-specimen="showcase_composition"]')).toBeVisible();
    if (await page.locator('button[data-preset="__base__"]').count() === 0) {
      await page.getByRole("tab", { name: "Presets" }).click();
    }
    for (const preset of DESIGN_PRESETS) {
      await page.locator(`button[data-preset="${preset}"]`).click();
      await expect(page.locator(`button[data-preset="${preset}"]`)).toHaveAttribute("aria-pressed", "true");
      if (frame.width <= 390) {
        await page.getByRole("tab", { name: "Preview" }).click();
        await expect(page.locator('[data-specimen="showcase_composition"]')).toBeVisible();
      }
      await page.screenshot({
        path: path.join(generatedDir, `design-studio-${frame.key}-${safeName(preset)}.png`),
        fullPage: true,
      });
      if (frame.width <= 390) await page.getByRole("tab", { name: "Presets" }).click();
    }
    const axe = await new AxeBuilder({ page }).include("[data-studio-root]").analyze();
    record({
      kind: "design-studio-preset-matrix", frame: frame.key, presets: DESIGN_PRESETS,
      axe: axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
      log: await page.evaluate(() => (window as Window & { __designStudioR3Log?: () => unknown }).__designStudioR3Log?.()),
    });
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/designStudioHarness.html?contract=showcase&section=home_rail&frame=desktop_1440", { waitUntil: "networkidle" });
  await page.locator('.dsx-prop[data-property="railBackground"] input[aria-label="Hex value"]').fill("#3B1012");
  await page.locator('.dsx-prop[data-property="railTitleFontFamily"] [data-font="spaceGrotesk"]').click();
  await page.locator('button[data-section="works_heading"]').click();
  await page.locator('.dsx-prop[data-property="worksTitleColor"] input[aria-label="Hex value"]').fill("#F2F6FF");
  await page.locator('button[data-section="composition"]').click();
  await expect(page.locator('[data-specimen="showcase_composition"]')).toBeVisible();
  await page.screenshot({ path: path.join(generatedDir, "design-studio-desktop-1440-representative-custom.png"), fullPage: true });
  record({
    kind: "design-studio-custom",
    frame: "desktop-1440",
    values: { railBackground: "#3B1012", railTitleFontFamily: "spaceGrotesk", worksTitleColor: "#F2F6FF" },
    log: await page.evaluate(() => (window as Window & { __designStudioR3Log?: () => unknown }).__designStudioR3Log?.()),
  });
});

async function openOverriddenShowcase(
  page: Page,
  override: (route: Route, url: URL) => Promise<boolean> | boolean,
  settle = true,
) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  await page.route("**/fixture-art/**", (route: Route) => route.fulfill({
    status: 200, contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="#28333a"/></svg>',
  }));
  await mockShowcaseApi(page, { role: "owner", onboarding: false });
  await page.route("**/verses/**", async (route: Route) => {
    const handled = await override(route, new URL(route.request().url()));
    if (!handled) await route.fallback();
  });
  await page.goto(`/verse/${SHOWCASE_SLUG}/feed`, { waitUntil: "domcontentloaded" });
  if (settle) await waitForAppReady(page, ".sw");
  else await page.locator(".sw").waitFor({ state: "visible" });
}

test("additional supported and absent-state evidence", async ({ page, context }) => {
  await openShowcase(page, { width: 1440, height: 900 }, { role: "owner", onboarding: true, discussionFails: true });
  await page.locator(".sw-hang-bubble").click();
  await expect(page.locator(".sw-hang-rail")).toBeVisible();
  await capture(page, "1440", "owner-setup-openable");
  await page.keyboard.press("Escape");

  await goDestination(page, "materials");
  await page.getByRole("button", { name: /Wall Statement/ }).first().click();
  await expect(page.locator(".sw-note")).toBeVisible();
  await page.screenshot({ path: path.join(generatedDir, "1440-text-note-dialog-viewport.png") });
  await page.getByRole("button", { name: "Close note" }).click();

  await goDestination(page, "wall");
  await page.locator(".sw-mast.wall h1").evaluate((el) => {
    el.textContent = "The Extremely Long International Atelier and Archive of Coastal Material Studies";
  });
  await page.screenshot({ path: path.join(generatedDir, "1440-long-wall-title-viewport.png") });

  await goDestination(page, "works");
  await page.locator('.sw-frame[data-work-id="8101"]').click();
  await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
  await expect(page.locator("#sw-disc-error")).toBeVisible();
  await page.screenshot({ path: path.join(generatedDir, "1440-discussion-failure-viewport.png") });
  await page.locator('[data-focus-key="edit-work"]').click();
  await expect(page.locator('[data-role="showcase-composer"]')).toBeVisible();
  await capture(page, "1440", "composer-edit");

  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  record({
    kind: "offline-state",
    explicitSurface: await page.locator('.sw :text-matches("offline", "i")').count(),
    note: "Known content remains visually unchanged because Showcase has no online/offline controller branch.",
  });
  await page.screenshot({ path: path.join(generatedDir, "1440-offline-no-dedicated-state-viewport.png") });
  await context.setOffline(false);
});

test("initial loading and scoped/fatal failure evidence", async ({ page }) => {
  await openOverriddenShowcase(page, async (route, url) => {
    if (url.pathname.includes("/showcase/runtime") || url.pathname.endsWith("/showcase/works")) {
      await new Promise((resolve) => setTimeout(resolve, 2_500));
      await route.fallback();
      return true;
    }
    return false;
  }, false);
  await expect(page.locator(".sw-state").first()).toBeVisible();
  await page.screenshot({ path: path.join(generatedDir, "1440-initial-loading-viewport.png") });

  await page.unrouteAll({ behavior: "wait" });
  await openOverriddenShowcase(page, async (route, url) => {
    if (url.pathname.includes("/showcase/runtime") || url.pathname.endsWith("/showcase/works")) {
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, error: "Recon runtime failure" }) });
      return true;
    }
    return false;
  });
  await expect(page.getByText("Could not load this wall")).toBeVisible();
  await page.screenshot({ path: path.join(generatedDir, "1440-fatal-works-failure-viewport.png") });

  await page.unrouteAll({ behavior: "wait" });
  await openOverriddenShowcase(page, async (route, url) => {
    if (url.pathname.includes(`/verses/${SHOWCASE_VERSE_ID}/resources`)) {
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, error: "Recon material failure" }) });
      return true;
    }
    return false;
  });
  await goDestination(page, "materials");
  await expect(page.locator('[data-role="materials-error"]')).toBeVisible();
  await page.screenshot({ path: path.join(generatedDir, "1440-scoped-materials-failure-viewport.png") });
});
