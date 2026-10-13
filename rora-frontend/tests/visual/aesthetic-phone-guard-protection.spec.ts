// Phone protection checks — phone-landscape preservation closure (2026-10-10).
//
// Not a regression test. Runs the SAME steps, fixtures and viewports against
// two source trees (untouched R2 and this branch) and records, per state:
//
//   protect--<tag>--<state>.png       screenshot
//   protect--<tag>--<state>.dom.html  <body> with script/style/link removed
//   protect-manifest--<tag>.json      marker attributes, stylesheet reach,
//                                     device probe, step notes, page errors
//
// scripts/aestheticProtectionDiff.mjs then compares the two trees: pixels,
// DOM text, and on this branch that no element carries `data-aesthetic-large`
// and no rule of verse-aesthetic-large.css matches any element.
//
// Groups:
//   landscape   phones held in landscape (600–1099px wide, so the untouched
//               classification renders the TABLET branch for them)
//   rotate      portrait → landscape → portrait transitions, both ways
//   zoom        CSS-pixel outcomes of page zoom on a phone (screen override is
//               honoured by Chromium only) and phone user agents on a wider
//               viewport (a phone that reports a zoomed screen)
//   portrait    DOM snapshots of portrait phone states (pixels are covered by
//               aesthetic-phone-guard-capture.spec.ts)
//
// Fixtures: landscape, rotate and zoom use the large-screen mock (the Phase 7
// phone mock plus the live predefined Aesthetic payload), because a real
// phone held in landscape receives that payload and the tablet branch renders
// its regions; under the phone-only mock the tablet branch renders just the
// dock and an empty main region. Portrait uses the phone mock, matching the
// phone guard captures.
//
// Output: AES_CAPTURE_DIR/<AES_CAPTURE_LABEL>/<project>/

import { test, expect, Browser, BrowserContextOptions, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stabilizeForScreenshot } from "./helpers";
import { mockAestheticPhonePhase7 } from "./aestheticPhonePhase7Mock";
import { mockAestheticLargeScreen } from "./aestheticLargeScreenMock";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LABEL = process.env.AES_CAPTURE_LABEL || "scratch";
const OUT_ROOT = process.env.AES_CAPTURE_DIR || path.resolve(HERE, "../../test-results/aesthetic-captures");
const PHONE_ROOT = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';
const ANY_ROOT = `.verse-surface, ${PHONE_ROOT}`;
const CLOSE_TABLET_UI = "rora:aesthetic-tablet-close-ui";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1";
const ANDROID_PHONE_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36";

const LANDSCAPE_PHONES = [
  { width: 667, height: 375, tag: "landscape-667x375" },
  { width: 800, height: 360, tag: "landscape-800x360" },
  { width: 844, height: 390, tag: "landscape-844x390" },
  { width: 915, height: 412, tag: "landscape-915x412" },
  { width: 932, height: 430, tag: "landscape-932x430" },
];

type Entry = {
  project: string;
  group: string;
  tag: string;
  state: string;
  png: string;
  dom: string;
  marker: { root: string | null; body: string | null; tabletBodyClass: boolean; phoneRoot: boolean };
  sheet: { present: boolean; rules: number; matchedElements: number; matchedRules: string[]; unparsed: string[] };
  probe: Record<string, unknown>;
  note: string;
  errors: string[];
};

function outDir(project: string) {
  const dir = path.join(OUT_ROOT, LABEL, project);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function contextOptions(project: string, viewport: { width: number; height: number }, extra: BrowserContextOptions = {}): BrowserContextOptions {
  // Firefox's driver rejects `isMobile`; touch + viewport still select the band.
  return { viewport, hasTouch: true, isMobile: project !== "firefox", deviceScaleFactor: 2, ...extra };
}

// Runs in the page. Over-approximates each rule of the new stylesheet
// (dynamic pseudo-classes and pseudo-elements are removed, which can only
// widen a selector) and counts the elements it would match.
function collectPageState() {
  const clone = document.body.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("script, style, link, noscript, template").forEach((node) => node.remove());
  const dom = clone.outerHTML;

  const root = document.querySelector(".rora-verse-runtime");
  const marker = {
    root: root ? root.getAttribute("data-aesthetic-large") : null,
    body: document.body.getAttribute("data-aesthetic-large"),
    tabletBodyClass: document.body.classList.contains("is-aesthetic-tablet-ui"),
    phoneRoot: Boolean(document.querySelector('.rora-verse-runtime.is-phone[data-archetype="aesthetic"]')),
  };

  const sheet = { present: false, rules: 0, matchedElements: 0, matchedRules: [] as string[], unparsed: [] as string[] };
  const owner = Array.from(document.querySelectorAll("style, link[rel='stylesheet']")).find((node) =>
    /verse-aesthetic-large\.css/.test(node.getAttribute("data-vite-dev-id") || node.getAttribute("href") || "")
    || /verse-aesthetic-large/.test(((node as HTMLStyleElement).textContent || "").slice(0, 400))
  ) as HTMLStyleElement | HTMLLinkElement | undefined;
  const dynamicInNot = /:not\(\s*:{1,2}(?:hover|active|focus-visible|focus-within|focus|visited|link|target|placeholder-shown)\s*\)/g;
  const dynamic = /:{1,2}(?:hover|active|focus-visible|focus-within|focus|visited|link|target|placeholder-shown|placeholder|before|after|selection|marker|backdrop|first-line|first-letter|-webkit-[\w-]+|-moz-[\w-]+)(?![\w-])/g;
  const walk = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        sheet.rules += 1;
        const widened = rule.selectorText.replace(dynamicInNot, "").replace(dynamic, "").replace(/:(is|where)\(\s*,?\s*\)/g, "");
        try {
          const count = document.querySelectorAll(widened || "*").length;
          if (count > 0) {
            sheet.matchedElements += count;
            if (sheet.matchedRules.length < 20) sheet.matchedRules.push(rule.selectorText);
          }
        } catch {
          sheet.unparsed.push(rule.selectorText);
        }
      } else if ("cssRules" in rule && (rule as CSSGroupingRule).cssRules) {
        walk((rule as CSSGroupingRule).cssRules);
      }
    }
  };
  if (owner && owner.sheet) {
    sheet.present = true;
    walk(owner.sheet.cssRules);
  }

  const probe = {
    inner: `${window.innerWidth}x${window.innerHeight}`,
    screen: `${window.screen.width}x${window.screen.height}`,
    maxTouchPoints: navigator.maxTouchPoints,
    anyCoarse: window.matchMedia("(any-pointer: coarse)").matches,
    fineHover: window.matchMedia("(pointer: fine) and (hover: hover)").matches,
    phoneUA: /\b(iPhone|iPod)\b/.test(navigator.userAgent) || (/\bAndroid\b/.test(navigator.userAgent) && /\bMobile\b/.test(navigator.userAgent)),
    path: window.location.pathname,
  };
  return { dom, marker, sheet, probe };
}

class Recorder {
  entries: Entry[] = [];
  errors: string[] = [];
  constructor(private page: Page, private project: string, private group: string, private tag: string) {
    page.on("pageerror", (error) => this.errors.push(`pageerror: ${error.message}`));
  }

  async snap(state: string, note = "") {
    const dir = outDir(this.project);
    const base = `protect--${this.tag}--${state}`;
    try {
      await stabilizeForScreenshot(this.page);
      await this.page.waitForTimeout(350);
      await this.page.screenshot({ path: path.join(dir, `${base}.png`), animations: "disabled" });
      const info = await this.page.evaluate(collectPageState);
      fs.writeFileSync(path.join(dir, `${base}.dom.html`), info.dom);
      this.entries.push({
        project: this.project, group: this.group, tag: this.tag, state,
        png: `${base}.png`, dom: `${base}.dom.html`,
        marker: info.marker, sheet: info.sheet, probe: info.probe,
        note, errors: this.errors.splice(0, this.errors.length),
      });
    } catch (error) {
      this.entries.push({
        project: this.project, group: this.group, tag: this.tag, state, png: "", dom: "",
        marker: { root: null, body: null, tabletBodyClass: false, phoneRoot: false },
        sheet: { present: false, rules: 0, matchedElements: 0, matchedRules: [], unparsed: [] },
        probe: {}, note: `snapshot failed: ${String((error as Error)?.message || error).split("\n")[0]}`,
        errors: this.errors.splice(0, this.errors.length),
      });
    }
  }

  // Runs a step; a failure is recorded on the next snapshot, never skipped
  // silently. Both trees run the same step list.
  async step(label: string, fn: () => Promise<void>) {
    try {
      await fn();
      return "";
    } catch (error) {
      return `${label}: ${String((error as Error)?.message || error).split("\n")[0].slice(0, 160)}`;
    }
  }

  write() {
    const file = path.join(outDir(this.project), `protect-manifest--${this.tag}.json`);
    fs.writeFileSync(file, JSON.stringify(this.entries, null, 2));
  }
}

async function freshGoto(page: Page, url: string) {
  // A same-URL goto is a reload that keeps history.state (route state).
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto(url, { waitUntil: "commit" });
  await page.waitForLoadState("domcontentloaded");
  await page.waitForLoadState("networkidle").catch(() => {});
  await expect(page.locator(ANY_ROOT).first()).toBeVisible({ timeout: 120_000 });
  await page.waitForTimeout(600);
}

async function closeTabletUi(page: Page) {
  await page.evaluate((name) => window.dispatchEvent(new Event(name)), CLOSE_TABLET_UI).catch(() => {});
  await page.waitForTimeout(250);
}

async function longPress(page: Page, selector: string) {
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded({ timeout: 3000 });
  const box = await target.boundingBox();
  if (!box) throw new Error("no box for long-press target");
  const init = { pointerType: "touch", isPrimary: true, bubbles: true, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
  await target.dispatchEvent("pointerdown", init);
  await page.waitForTimeout(700);
  await target.dispatchEvent("pointerup", init);
  await page.waitForTimeout(300);
}

async function landscapeFlow(browser: Browser, project: string, vp: { width: number; height: number; tag: string }) {
  const context = await browser.newContext(contextOptions(project, vp));
  const page = await context.newPage();
  const rec = new Recorder(page, project, "landscape", vp.tag);
  try {
    await mockAestheticLargeScreen(page);
    await freshGoto(page, "/verse/aesthetics/feed");
    await rec.snap("feed");

    let note = await rec.step("discovery", async () => {
      await page.locator(".aest-tablet-feed-fab").first().click({ timeout: 4000 });
      await page.waitForTimeout(400);
    });
    await rec.snap("discovery-open", note);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    await rec.snap("discovery-after-escape");
    await closeTabletUi(page);

    note = await rec.step("hideMenu", () => longPress(page, "article.feed-card"));
    await rec.snap("hide-menu", note);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    await rec.snap("hide-menu-after-escape");
    await closeTabletUi(page);

    note = await rec.step("trackerRail", async () => {
      await page.locator(".aest-tablet-tracker-rail__button").first().click({ timeout: 4000 });
      await page.waitForTimeout(400);
    });
    await rec.snap("tracker-rail", note);
    await closeTabletUi(page);

    note = await rec.step("postFocus", async () => {
      await page.locator("article.feed-card").first().click({ timeout: 4000 });
      await page.waitForTimeout(800);
    });
    await rec.snap("post-focus", note);

    // Dock: R2's dock labels. The branch must render R2's dock here.
    for (const [label, state] of [["Explore", "dock-explore"], ["Chats", "dock-messages"], ["Boards", "dock-boards"], ["Profile", "dock-profile"]]) {
      await freshGoto(page, "/verse/aesthetics/feed");
      note = await rec.step(state, async () => {
        await page.locator(`.aest-tablet-bottom-dock button[aria-label='${label}']`).first().click({ timeout: 4000 });
        await page.waitForTimeout(900);
      });
      await rec.snap(state, note);
    }
  } finally {
    rec.write();
    await context.close();
  }
}

async function rotateFlow(browser: Browser, project: string, start: "portrait" | "landscape") {
  const portrait = { width: 390, height: 844 };
  const landscape = { width: 844, height: 390 };
  const tag = `rotate-from-${start}`;
  const context = await browser.newContext(contextOptions(project, start === "portrait" ? portrait : landscape));
  const page = await context.newPage();
  const rec = new Recorder(page, project, "rotate", tag);
  const turn = async (size: { width: number; height: number }) => {
    await page.setViewportSize(size);
    await expect(page.locator(ANY_ROOT).first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(900);
  };
  try {
    await mockAestheticLargeScreen(page);
    await freshGoto(page, "/verse/aesthetics/feed");
    await rec.snap(`0-${start}-feed`);
    if (start === "portrait") {
      await turn(landscape);
      await rec.snap("1-landscape-feed");
      const note = await rec.step("dockExplore", async () => {
        await page.locator(".aest-tablet-bottom-dock button[aria-label='Explore']").first().click({ timeout: 4000 });
        await page.waitForTimeout(800);
      });
      await rec.snap("2-landscape-explore", note);
      await turn(portrait);
      await rec.snap("3-portrait-after");
      await turn(landscape);
      await rec.snap("4-landscape-again");
    } else {
      await turn(portrait);
      await rec.snap("1-portrait-feed");
      await turn(landscape);
      await rec.snap("2-landscape-again");
      const note = await rec.step("discovery", async () => {
        await page.locator(".aest-tablet-feed-fab").first().click({ timeout: 4000 });
        await page.waitForTimeout(400);
      });
      await rec.snap("3-landscape-discovery", note);
      await turn(portrait);
      await rec.snap("4-portrait-with-drawer-state");
    }
  } finally {
    rec.write();
    await context.close();
  }
}

async function zoomState(browser: Browser, project: string, tag: string, options: BrowserContextOptions) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const rec = new Recorder(page, project, "zoom", tag);
  try {
    await mockAestheticLargeScreen(page);
    await freshGoto(page, "/verse/aesthetics/feed");
    await rec.snap("feed");
    const note = await rec.step("postFocus", async () => {
      await page.locator(`article.feed-card, ${PHONE_ROOT} [data-role="feed-card"]`).first().click({ timeout: 4000 });
      await page.waitForTimeout(800);
    });
    await rec.snap("post-focus", note);
  } finally {
    rec.write();
    await context.close();
  }
}

async function portraitDom(browser: Browser, project: string, vp: { width: number; height: number; tag: string }) {
  const context = await browser.newContext(contextOptions(project, vp));
  const page = await context.newPage();
  const rec = new Recorder(page, project, "portrait", vp.tag);
  try {
    await mockAestheticPhonePhase7(page, { unreadCount: 3 });
    await freshGoto(page, "/verse/aesthetics/feed");
    await rec.snap("feed");
    const note = await rec.step("postFocus", async () => {
      await page.locator(`${PHONE_ROOT} [data-role="feed-card"]`).first().click({ timeout: 4000 });
      await page.waitForTimeout(800);
    });
    await rec.snap("post-focus", note);
    for (const surface of ["explore", "messages", "profile", "boards", "tracker", "activity", "settings"]) {
      await freshGoto(page, `/verse/aesthetics/${surface}`);
      await rec.snap(surface);
    }
  } finally {
    rec.write();
    await context.close();
  }
}

test.describe("aesthetic phone protection", () => {
  test.describe.configure({ mode: "default" });

  for (const vp of LANDSCAPE_PHONES) {
    test(`protect ${vp.tag}`, async ({ browser }, testInfo) => {
      test.setTimeout(Number(process.env.AES_CAPTURE_TIMEOUT_MS) || 300_000);
      await landscapeFlow(browser, testInfo.project.name, vp);
    });
  }

  for (const start of ["portrait", "landscape"] as const) {
    test(`protect rotate-from-${start}`, async ({ browser }, testInfo) => {
      test.setTimeout(Number(process.env.AES_CAPTURE_TIMEOUT_MS) || 300_000);
      await rotateFlow(browser, testInfo.project.name, start);
    });
  }

  test("protect zoom and phone user agents", async ({ browser }, testInfo) => {
    test.setTimeout(Number(process.env.AES_CAPTURE_TIMEOUT_MS) || 300_000);
    const project = testInfo.project.name;
    if (project === "chromium") {
      // Firefox ignores Playwright's `screen` option (it reports the viewport),
      // so the zoomed-viewport states are Chromium-only.
      await zoomState(browser, project, "zoom-out-50-landscape-1688x780", contextOptions(project, { width: 1688, height: 780 }, { screen: { width: 390, height: 844 } }));
      await zoomState(browser, project, "zoom-in-115-landscape-734x339", contextOptions(project, { width: 734, height: 339 }, { screen: { width: 390, height: 844 } }));
      await zoomState(browser, project, "zoom-out-80-landscape-1055x488", contextOptions(project, { width: 1055, height: 488 }, { screen: { width: 390, height: 844 } }));
    }
    await zoomState(browser, project, "iphone-ua-1024x768", contextOptions(project, { width: 1024, height: 768 }, { userAgent: IPHONE_UA }));
    await zoomState(browser, project, "android-phone-ua-1180x820", contextOptions(project, { width: 1180, height: 820 }, { userAgent: ANDROID_PHONE_UA }));
  });

  for (const vp of [{ width: 390, height: 844, tag: "portrait-390x844" }, { width: 599, height: 900, tag: "portrait-edge-599x900" }]) {
    test(`protect ${vp.tag}`, async ({ browser }, testInfo) => {
      test.setTimeout(Number(process.env.AES_CAPTURE_TIMEOUT_MS) || 300_000);
      await portraitDom(browser, testInfo.project.name, vp);
    });
  }
});

// Control: proves the stylesheet-reach measurement detects reach. On the
// target tablet the same measurement must find matches; on R2 the sheet is
// absent. Written to control-manifest--*.json, which the protection diff does
// not compare.
test.describe("aesthetic phone protection — control", () => {
  test("control target tablet 820x1180", async ({ browser }, testInfo) => {
    test.setTimeout(Number(process.env.AES_CAPTURE_TIMEOUT_MS) || 300_000);
    const project = testInfo.project.name;
    const context = await browser.newContext(contextOptions(project, { width: 820, height: 1180 }));
    const page = await context.newPage();
    try {
      await mockAestheticLargeScreen(page);
      await freshGoto(page, "/verse/aesthetics/feed");
      const info = await page.evaluate(collectPageState);
      const file = path.join(outDir(project), "control-manifest--tablet-820x1180.json");
      fs.writeFileSync(file, JSON.stringify({ marker: info.marker, sheet: { ...info.sheet, matchedRules: info.sheet.matchedRules.slice(0, 5) }, probe: info.probe }, null, 2));
    } finally {
      await context.close();
    }
  });
});
