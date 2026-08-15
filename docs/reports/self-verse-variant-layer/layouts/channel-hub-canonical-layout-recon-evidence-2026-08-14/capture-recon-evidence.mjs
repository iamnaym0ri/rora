// Read-only Channel Hub layout-recon capture probe.
//
// This script drives repository-owned fixture harnesses only. It does not call
// application APIs, mutate product state, or enter the production bundle.

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "../../../../../rora-frontend/node_modules/playwright/index.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = "http://127.0.0.1:4173";
const BASE_SCENE = "SB-CORE-OWNER-NORMAL-1440";
const TARGETS = Object.freeze({
  "1440": { width: 1440, height: 900 },
  "1280": { width: 1280, height: 860 },
  "1024": { width: 1024, height: 800 },
  "768": { width: 768, height: 900 },
  "390": { width: 390, height: 780 },
  "320": { width: 320, height: 720 },
  zoom_200: { width: 640, height: 820 },
});

const captures = [];

async function settle(page) {
  await page.evaluate(() => document.fonts?.ready);
  await page.addStyleTag({
    content: ".sbwh-watermark,.ctxh-watermark,.ph-scenes{display:none!important}",
  });
  await page.waitForTimeout(220);
}

async function openSwitchboard(page, target, scene = BASE_SCENE) {
  const size = TARGETS[target];
  await page.setViewportSize({
    width: Math.max(size.width + 80, 900),
    height: size.height + 120,
  });
  await page.goto(`${BASE}/switchboard-harness.html?scene=${scene}&vp=${target}&chrome=0`, {
    waitUntil: "networkidle",
  });
  await page.locator("#sbw-frame").waitFor({ state: "visible" });
  await settle(page);
}

async function captureFrame(page, filename, proves) {
  await page.locator("#sbw-frame").screenshot({ path: path.join(HERE, filename) });
  captures.push({ filename, proves });
}

async function captureProfile(page, { scene, width, height, filename, proves }) {
  await page.setViewportSize({ width, height });
  await page.goto(`${BASE}/profile-harness.html?scene=${scene}`, { waitUntil: "networkidle" });
  await page.locator(".chp-panel").waitFor({ state: "visible" });
  await settle(page);
  await page.locator(".chp-panel").screenshot({ path: path.join(HERE, filename) });
  captures.push({ filename, proves });
}

async function openPeople(page) {
  await page.getByRole("button", { name: "People panel" }).click();
  await page.locator(".sbw-context").waitFor({ state: "visible" });
  await page.waitForTimeout(280);
}

async function goFloor(page) {
  await page.evaluate(() => document.querySelector(".sbw-ribbon-floor")?.click());
  await page.locator(".sbw-shell").waitFor({ state: "visible" });
  await page.waitForTimeout(160);
}

async function geometry(page, target) {
  return page.evaluate((targetKey) => {
    const selectors = {
      shell: ".sbw-shell",
      mast: ".sbw-mast",
      mastIdentity: ".sbw-mast-lead",
      contextIsland: ".sbw-ctxisland",
      body: ".sbw-body",
      wall: ".sbw-wall",
      ribbon: ".sbw-ribbon",
      stageWrap: ".sbw-stagewrap",
      stage: ".sbw-stage",
      stageMast: ".sbw-stage-mast",
      messageScroll: ".sbw-stage-scroll",
      composer: ".sbw-stage-foot",
      firstChannelCard: ".sbw-node",
      firstMessage: ".sbw-msg",
    };
    const round = (value) => Math.round(value * 100) / 100;
    const record = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        x: round(rect.x), y: round(rect.y), width: round(rect.width), height: round(rect.height),
        display: style.display, position: style.position, overflowX: style.overflowX,
        overflowY: style.overflowY, zIndex: style.zIndex,
      };
    };
    const regions = Object.fromEntries(Object.entries(selectors).map(([key, selector]) => [key, record(selector)]));
    const shell = document.querySelector(".sbw-shell");
    const body = document.querySelector(".sbw-body");
    const visibleControls = [...document.querySelectorAll(".sbw-shell button,.sbw-shell textarea,.sbw-shell [tabindex='0']")]
      .filter((element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden")
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return { width: rect.width, height: rect.height, selector: element.className || element.tagName };
      });
    return {
      target: targetKey,
      cssPixelCondition: targetKey === "zoom_200" ? "640px equivalent certified 200% target" : `${targetKey}px`,
      phoneView: shell?.getAttribute("data-phone-view") || null,
      designBound: shell?.getAttribute("data-design-bound") || "false",
      regions,
      bodyGridColumns: body ? getComputedStyle(body).gridTemplateColumns : null,
      bodyGridRows: body ? getComputedStyle(body).gridTemplateRows : null,
      shellOverflow: shell ? {
        horizontal: round(shell.scrollWidth - shell.clientWidth),
        vertical: round(shell.scrollHeight - shell.clientHeight),
      } : null,
      documentOverflow: {
        horizontal: round(document.documentElement.scrollWidth - document.documentElement.clientWidth),
        vertical: round(document.documentElement.scrollHeight - document.documentElement.clientHeight),
      },
      visibleControlMinimum: visibleControls.length ? {
        width: round(Math.min(...visibleControls.map((entry) => entry.width))),
        height: round(Math.min(...visibleControls.map((entry) => entry.height))),
      } : null,
    };
  }, target);
}

async function contextGeometry(page) {
  return page.evaluate(() => {
    const element = document.querySelector(".sbw-context");
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const round = (value) => Math.round(value * 100) / 100;
    return {
      role: element.getAttribute("role"),
      modal: element.getAttribute("data-modal"),
      ariaModal: element.getAttribute("aria-modal"),
      position: style.position,
      x: round(rect.x), y: round(rect.y), width: round(rect.width), height: round(rect.height),
      maxHeight: style.maxHeight, overflowY: style.overflowY, zIndex: style.zIndex,
    };
  });
}

async function computedRoleLedger(page) {
  return page.evaluate(() => {
    const samples = {
      verseTitle: ".sbw-mast-name",
      wallHeading: ".sbw-wall-title",
      roomSignage: ".sbw-room-name",
      channelTitle: ".sbw-node-name",
      channelTopic: ".sbw-node-topic",
      stageTitle: ".sbw-stage-mast-name",
      messageAuthor: ".sbw-msg-author",
      messageBody: ".sbw-msg-text",
      metadata: ".sbw-msg-time",
      composerInput: ".sbw-composer-input",
      contextToggle: ".sbw-ctxtoggle",
    };
    const roles = {};
    for (const [role, selector] of Object.entries(samples)) {
      const element = document.querySelector(selector);
      if (!element) { roles[role] = null; continue; }
      const style = getComputedStyle(element);
      roles[role] = {
        selector,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        letterSpacing: style.letterSpacing,
        textTransform: style.textTransform,
        color: style.color,
      };
    }
    const root = document.querySelector(".sbw-shell");
    const rootStyle = getComputedStyle(root);
    const tokenNames = [
      "--sbw-bg", "--sbw-wall", "--sbw-stage", "--sbw-panel", "--sbw-elevated", "--sbw-sunken",
      "--sbw-text", "--sbw-text-dim", "--sbw-text-mute", "--sbw-text-faint",
      "--sbw-line", "--sbw-line-soft", "--sbw-line-strong", "--sbw-workspace-frame",
      "--sbw-ember", "--sbw-ember-dim", "--sbw-ember-wash", "--sbw-live", "--sbw-gold",
      "--sbw-rose", "--sbw-iris", "--sbw-danger", "--sbw-focus", "--sbw-shadow", "--sbw-shadow-lift",
      "--sbw-r-xs", "--sbw-r-sm", "--sbw-r-md", "--sbw-r-lg", "--sbw-r-pill",
      "--sbw-mast-h", "--sbw-wall-w", "--sbw-context-w", "--sbw-control-island-w", "--sbw-stage-measure",
      "--sbw-motion-fast", "--sbw-motion", "--sbw-ease", "--sbw-touch-min",
    ];
    return {
      roles,
      tokens: Object.fromEntries(tokenNames.map((name) => [name, rootStyle.getPropertyValue(name).trim()])),
    };
  });
}

await fs.mkdir(HERE, { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

const measurements = [];
for (const target of Object.keys(TARGETS)) {
  await openSwitchboard(page, target);
  const row = await geometry(page, target);
  await openPeople(page);
  row.contextOpen = await contextGeometry(page);
  measurements.push(row);
}

await openSwitchboard(page, "1440");
const computed1440 = await computedRoleLedger(page);
await openSwitchboard(page, "390");
const computed390 = await computedRoleLedger(page);

await openSwitchboard(page, "1440");
await goFloor(page);
await captureFrame(page, "01-desktop-default-overview-1440.png", "Populated canonical Floor overview with vertical wall and desktop mast.");

await openSwitchboard(page, "1440");
await page.locator(".sbw-composer-input").focus();
await captureFrame(page, "02-desktop-active-conversation-composer-1440.png", "Selected conversation, message history, and focused composer in the desktop grid.");

await openSwitchboard(page, "1440");
await openPeople(page);
await captureFrame(page, "03-desktop-context-people-docked-1440.png", "People context as the >=1300px docked third column and its mast island trigger.");

await openSwitchboard(page, "1280");
await captureFrame(page, "04-compact-desktop-selected-1280.png", "Selected conversation at the compact visual-contract boundary with wall retained.");

await openSwitchboard(page, "1024");
await captureFrame(page, "05-tablet-landscape-selected-1024.png", "Wall-plus-stage tablet/compact-desktop arrangement with floating-context capacity.");

await openSwitchboard(page, "768");
await captureFrame(page, "06-tablet-portrait-ribbon-selected-768.png", "Tablet portrait live ribbon replacing the wall while retaining the selected stage.");

await openSwitchboard(page, "768");
await openPeople(page);
await captureFrame(page, "07-tablet-context-overlay-768.png", "Modal context overlay, background isolation, and retained tablet ribbon.");

await openSwitchboard(page, "390");
await goFloor(page);
await captureFrame(page, "08-phone-floor-390.png", "Sequential phone Floor/home state with channel wall visible and stage hidden.");

await openSwitchboard(page, "390");
await captureFrame(page, "09-phone-active-channel-390.png", "Sequential phone channel state with conversation and composer visible.");

await openSwitchboard(page, "390");
await openPeople(page);
await captureFrame(page, "10-phone-context-sheet-390.png", "Phone People context as a bounded bottom sheet over the channel state.");

await openSwitchboard(page, "320");
await captureFrame(page, "11-small-phone-active-channel-320.png", "Small-phone selected channel, condensed context labels, message gutter, and composer fit.");

await captureProfile(page, {
  scene: "self", width: 1440, height: 900,
  filename: "12-owner-self-profile-view-1440.png",
  proves: "Self profile view with server-authorized Edit action, media, identity, facts, and music.",
});
await captureProfile(page, {
  scene: "editClean", width: 1440, height: 960,
  filename: "13-profile-edit-inspector-1440.png",
  proves: "Desktop profile edit model: live preview, tabbed inspector, single inspector scroll owner, and save bar.",
});
await captureProfile(page, {
  scene: "editClean", width: 390, height: 844,
  filename: "14-profile-edit-stacked-390.png",
  proves: "Narrow profile edit model: Preview/Edit segment, accordion editor, and reachable save bar.",
});

await openSwitchboard(page, "1440", "SB-NET-INITIAL-LOADING");
await captureFrame(page, "15-loading-skeleton-1440.png", "Canonical mast plus bounded wall/stage skeleton state.");

await openSwitchboard(page, "1440", "SB-NET-OFFLINE");
await captureFrame(page, "16-offline-known-content-1440.png", "Offline status banner and preserved wall/stage geometry; this fixture has no cached wall rows despite its cached-view copy.");

await openSwitchboard(page, "zoom_200");
await captureFrame(page, "17-zoom-200-equivalent-channel-640.png", "Certified 200% equivalent: a 640 CSS-pixel shell adopts the compact stacked-mast, ribbon-plus-stage composition (not the <620 sequential phone model).");

await fs.writeFile(path.join(HERE, "geometry-ledger.json"), `${JSON.stringify({
  generatedFrom: "repository-owned fixture harnesses at current HEAD",
  baseScene: BASE_SCENE,
  targets: measurements,
}, null, 2)}\n`);
await fs.writeFile(path.join(HERE, "computed-visual-ledger.json"), `${JSON.stringify({
  generatedFrom: "computed styles in Chromium against the unbound canonical fixture",
  desktop1440: computed1440,
  phone390: computed390,
}, null, 2)}\n`);
await fs.writeFile(path.join(HERE, "capture-index.json"), `${JSON.stringify({ captures }, null, 2)}\n`);

await browser.close();
console.log(`captured ${captures.length} images and ${measurements.length} geometry targets in ${HERE}`);
