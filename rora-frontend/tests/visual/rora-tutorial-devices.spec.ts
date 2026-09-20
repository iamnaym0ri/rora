import { expect, test, type Browser, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

// The Rora tutorial on every device class it has to serve: small and large
// phones, a phone on its side, tablets both ways up, laptops and a 2560 screen
// (root zoom). Every step of the story is walked on populated fixtures and
// measured: the card stays on screen, never covers what it lights (a target
// too big to sit beside is lit down to the card, never under it), keeps its
// words readable without scrolling and its primary action in reach (44px on
// touch), and the page never scrolls sideways. The first-steps list that
// follows must not sit on the dock or on a tablet's edge buttons.
//
// TUTORIAL_DEVICE_SHOTS=<dir> also saves a screenshot per device and step.
// TUTORIAL_DEVICE_METRICS=<file> appends one JSON line per step.

type Device = {
  name: string;
  width: number;
  height: number;
  touch: boolean;
  kind: "phone" | "tablet" | "desktop";
};

const DEVICES: Device[] = [
  { name: "phone-320x568", width: 320, height: 568, touch: true, kind: "phone" },
  { name: "phone-360x740", width: 360, height: 740, touch: true, kind: "phone" },
  { name: "phone-375x667", width: 375, height: 667, touch: true, kind: "phone" },
  { name: "phone-390x844", width: 390, height: 844, touch: true, kind: "phone" },
  { name: "phone-430x932", width: 430, height: 932, touch: true, kind: "phone" },
  { name: "phone-landscape-844x390", width: 844, height: 390, touch: true, kind: "tablet" },
  { name: "tablet-768x1024", width: 768, height: 1024, touch: true, kind: "tablet" },
  { name: "tablet-820x1180", width: 820, height: 1180, touch: true, kind: "tablet" },
  { name: "tablet-1024x768", width: 1024, height: 768, touch: true, kind: "tablet" },
  { name: "tablet-1366x1024", width: 1366, height: 1024, touch: true, kind: "tablet" },
  { name: "desktop-1280x720", width: 1280, height: 720, touch: false, kind: "desktop" },
  { name: "desktop-1440x900", width: 1440, height: 900, touch: false, kind: "desktop" },
  { name: "desktop-1920x1080", width: 1920, height: 1080, touch: false, kind: "desktop" },
  { name: "desktop-2560x1440", width: 2560, height: 1440, touch: false, kind: "desktop" },
];

const STEPS = [
  "what-is-a-verse", "why-verses", "verse-hub", "your-verses", "library", "make-a-verse",
  "a-profile-for-each-place", "why-subaccounts", "overview", "feed", "profile", "messages", "finale",
];

const SHOTS = process.env.TUTORIAL_DEVICE_SHOTS || "";
const METRICS = process.env.TUTORIAL_DEVICE_METRICS || "";

async function mockTutorialApis(page: Page) {
  await mockAuthenticatedApi(page, { useDefaultTabletFeed: true, usePinnedWorkbenchFixture: true, useDefaultTabletMessages: true });
  const pixel = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  const profile = {
    core: { userId: 1001, username: "visual_user", name: "Visual User", bio: "Taking the tour.", profilePicture: pixel, profileVisibility: "public" },
    banner: { bannerPicture: null, backgroundImage: null },
    presence: { status: "online", lastActiveAt: "2026-09-19T10:00:00.000Z" },
    viewerRelation: "self",
    friends: { totalCount: 3, friends: [] },
    publicCounts: { subaccountCount: 2, joinedVerseCount: 2, contentCount: 4 },
    subaccounts: [],
    content: { items: [], hasMore: false, nextCursor: null },
    savedContent: { items: [], hasMore: false, nextCursor: null },
    activity: {},
  };
  await page.route("**/rora/main/profile/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ userId: 1001, canonicalUsername: "visual_user", isPrivate: false }) });
    }
    if (path.endsWith("/activity")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(profile) });
  });
  await page.route("**/rora/main/onboarding*", async (route) => {
    if (route.request().method().toUpperCase() === "PATCH") {
      return route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        version: 1,
        tutorial: { status: "unseen", runId: null, stepId: null, eligible: true, version: 1 },
        // The two done steps were celebrated long ago: nothing pops up over the list.
        checklist: { dismissed: false, finished: false, celebrated: ["join-verse", "setup-profile"] },
        tasks: {
          "join-verse": { done: true },
          "create-verse": { done: false },
          "add-friend": { done: false },
          "invite-to-verse": { done: false },
          "setup-profile": { done: true },
        },
      }),
    });
  });
  // Animated wallpapers never settle; a still frame keeps screenshots honest.
  await page.route("**/*.gif", (route) => route.fulfill({
    status: 200,
    contentType: "image/png",
    body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"),
  }));
}

async function measureStep(page: Page) {
  return page.evaluate(() => {
    const rectOf = (node: Element | null) => {
      if (!node) return null;
      const r = node.getBoundingClientRect();
      return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const tour = document.querySelector(".rora-tour");
    const card = document.querySelector(".rora-tour-card") as HTMLElement | null;
    const main = document.querySelector(".rora-tour-card__main") as HTMLElement | null;
    const hole = document.querySelector(".rora-tour__hole");
    const anchor = tour?.getAttribute("data-tour-anchor") || null;
    const shown = (n: Element) => {
      const r = n.getBoundingClientRect();
      return r.width > 4 && r.height > 4;
    };
    const target = anchor ? Array.from(document.querySelectorAll(`[data-tutorial-anchor="${anchor}"]`)).find(shown) || null : null;
    // A page made of several boxes is one target: the members of its group.
    const members = anchor && !target
      ? Array.from(document.querySelectorAll(`[data-tutorial-group="${anchor}"]`)).filter(shown).map((n) => rectOf(n)!)
      : [];
    const buttons = card ? Array.from(card.querySelectorAll("button")).map((b) => ({ label: (b.textContent || b.getAttribute("aria-label") || "").trim(), ...rectOf(b)! })) : [];
    return {
      anchor,
      placement: card?.getAttribute("data-placement") || null,
      fit: tour?.getAttribute("data-tour-fit") || null,
      centered: tour?.classList.contains("is-centered") || false,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      card: rectOf(card),
      cardScrolls: main ? main.scrollHeight > main.clientHeight + 1 : false,
      hole: tour?.classList.contains("is-centered") ? null : rectOf(hole),
      target: rectOf(target),
      members,
      buttons,
      docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
}

async function openDevice(browser: Browser, device: Device) {
  const context = await browser.newContext({
    viewport: { width: device.width, height: device.height },
    hasTouch: device.touch,
    isMobile: device.touch,
    deviceScaleFactor: device.kind === "desktop" ? 1 : 2,
  });
  const page = await context.newPage();
  await mockTutorialApis(page);
  return { context, page };
}

// A control that never turns up fails here, by name, instead of running out
// the whole test's clock.
const PRESS_TIMEOUT_MS = 20_000;

async function press(page: Page, device: Device, name: string) {
  const button = page.getByRole("button", { name, exact: true });
  if (device.touch) await button.tap({ timeout: PRESS_TIMEOUT_MS });
  else await button.click({ timeout: PRESS_TIMEOUT_MS });
}

/** What the first-steps list looks like right now, for a failure message. */
async function describeFirstSteps(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector(".rora-checklist");
    const float = document.querySelector(".rora-checklist__float") as HTMLElement | null;
    return {
      open: root?.getAttribute("data-open") ?? "no list",
      panel: Boolean(document.querySelector(".rora-checklist-panel, .rora-checklist-sheet")),
      button: Boolean(document.querySelector(".rora-checklist-fab")),
      floatStyle: float?.getAttribute("style") ?? null,
      controls: Array.from(document.querySelectorAll(".rora-checklist button")).map((b) => b.getAttribute("aria-label") || (b.textContent || "").trim()),
      tour: Boolean(document.querySelector(".rora-tour")),
      celebration: document.querySelector(".rora-celebration")?.getAttribute("data-celebration") ?? null,
      pageVisible: document.visibilityState,
      path: window.location.pathname,
    };
  });
}

for (const device of DEVICES) {
  test(`tour fits ${device.name}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const { context, page } = await openDevice(browser, device);
    const problems: string[] = [];
    try {
      await page.goto("/app");
      await waitForAppReady(page, ".main-shell-root");
      await expect(page.locator('.rora-tour[data-tour-step="welcome"][data-tour-phase="ready"]')).toBeVisible({ timeout: 20000 });
      await page.waitForTimeout(500);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${device.name}-00-welcome.png` });
      // The welcome is a card like any other: on screen, words not scrolling,
      // its invitation in reach.
      {
        const m = await measureStep(page);
        const v = m.viewport;
        const c = m.card!;
        if (c.left < -1 || c.top < -1 || c.right > v.width + 1 || c.bottom > v.height + 1) {
          problems.push(`welcome: card off screen ${JSON.stringify(c)} in ${v.width}x${v.height}`);
        }
        if (m.cardScrolls) problems.push("welcome: the words scroll inside the card");
        const invite = m.buttons.find((b) => b.label === "Show me around");
        if (!invite) problems.push("welcome: no invitation");
        else {
          if (invite.bottom > v.height || invite.top < 0) problems.push("welcome: the invitation is off screen");
          if (device.touch && invite.height < 44) problems.push(`welcome: the invitation is ${invite.height}px tall on touch`);
        }
        const skip = m.buttons.find((b) => b.label === "Skip for now");
        if (!skip || skip.bottom > v.height) problems.push("welcome: no way to skip on screen");
        if (m.docOverflowX) problems.push("welcome: page scrolls sideways");
      }
      await press(page, device, "Show me around");

      for (const [index, stepId] of STEPS.entries()) {
        await expect(page.locator(`.rora-tour[data-tour-step="${stepId}"][data-tour-phase="ready"]`)).toBeVisible({ timeout: 20000 });
        await expect(page.locator(".rora-tour-card")).toHaveAttribute("data-ready", "true");
        await page.waitForTimeout(600);
        const m = await measureStep(page);
        if (METRICS) {
          const fs = await import("node:fs");
          fs.appendFileSync(METRICS, `${JSON.stringify({ device: device.name, step: stepId, ...m })}\n`);
        }
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${device.name}-${String(index + 1).padStart(2, "0")}-${stepId}.png` });

        const v = m.viewport;
        const c = m.card!;
        if (c.left < -1 || c.top < -1 || c.right > v.width + 1 || c.bottom > v.height + 1) {
          problems.push(`${stepId}: card off screen ${JSON.stringify(c)} in ${v.width}x${v.height}`);
        }
        if (m.hole && m.fit === "over") {
          // A whole page: lit entire, the card floating over a corner of it.
          const h = m.hole;
          for (const part of m.members) {
            const inside = part.left >= h.left - 1 && part.top >= h.top - 1
              && Math.min(part.right, v.width - 4) <= h.right + 1 && Math.min(part.bottom, v.height - 4) <= h.bottom + 1;
            if (!inside) problems.push(`${stepId}: the light slices the page (${JSON.stringify(part)} outside ${JSON.stringify(h)})`);
          }
          if (m.members.length === 0) problems.push(`${stepId}: a whole-page step with no page parts`);
          const covered = Math.max(0, Math.min(c.right, h.right) - Math.max(c.left, h.left)) * Math.max(0, Math.min(c.bottom, h.bottom) - Math.max(c.top, h.top));
          const share = covered / (h.width * h.height);
          if (share > 0.55) problems.push(`${stepId}: the card hides ${Math.round(share * 100)}% of the page it is about`);
        } else if (m.hole) {
          const h = m.hole;
          const overlap = c.left < h.right - 2 && c.right > h.left + 2 && c.top < h.bottom - 2 && c.bottom > h.top + 2;
          if (overlap) problems.push(`${stepId}: card covers its target (${m.placement})`);
        }
        if (m.fit === "covered") problems.push(`${stepId}: no room to show ${m.anchor} beside the card`);
        if (m.cardScrolls) problems.push(`${stepId}: the words scroll inside the card`);
        const primary = m.buttons.find((b) => /Next|Show my first steps/.test(b.label));
        if (!primary) problems.push(`${stepId}: no primary action`);
        else {
          if (primary.bottom > v.height || primary.top < 0) problems.push(`${stepId}: primary action off screen`);
          if (device.touch && primary.height < 44) problems.push(`${stepId}: primary action ${primary.height}px tall on touch`);
        }
        if (m.docOverflowX) problems.push(`${stepId}: page scrolls sideways`);
        if (stepId !== "finale") {
          await press(page, device, "Next");
        }
      }
      await press(page, device, "Show my first steps");
      await expect(page.locator(".rora-tour")).toHaveCount(0);
      await page.waitForTimeout(600);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${device.name}-13-first-steps.png` });
      const list = device.kind === "phone" ? page.locator(".rora-checklist-sheet") : page.locator(".rora-checklist-panel");
      await expect(list).toBeVisible();
      // Nothing the list stands on may be hidden under it: the dock, and on a
      // tablet the edge buttons that open its drawers.
      const collisions = await page.evaluate((phone) => {
        if (phone) return [];
        const list = document.querySelector(".rora-checklist.is-floating .rora-checklist__float") as HTMLElement | null;
        if (!list) return ["no floating list"];
        const a = list.getBoundingClientRect();
        const hits: string[] = [];
        const chrome = [
          ...document.querySelectorAll(".main-bottom-dock-inner"),
          ...document.querySelectorAll("button[class*='tablet-fab'], button[class*='tablet-actions-fab']"),
        ];
        for (const node of chrome) {
          const b = node.getBoundingClientRect();
          if (b.width < 4 || b.height < 4 || !(node as HTMLElement).checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true })) continue;
          if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) {
            hits.push(`${(node as HTMLElement).className.toString().split(" ")[0]} ${Math.round(b.left)},${Math.round(b.top)}-${Math.round(b.right)},${Math.round(b.bottom)} vs list ${Math.round(a.left)},${Math.round(a.top)}-${Math.round(a.right)},${Math.round(a.bottom)}`);
          }
        }
        return hits;
      }, device.kind === "phone");
      for (const hit of collisions) problems.push(`first steps: the list covers ${hit}`);

      // Closed, the list is a round button: on screen, finger-sized on touch,
      // clear of the dock, the phone's top bar and a tablet's edge buttons.
      try {
        if (device.kind === "phone") {
          const close = page.locator(".rora-checklist-sheet").getByRole("button", { name: /close/i }).first();
          await close.tap({ timeout: PRESS_TIMEOUT_MS });
        } else {
          await press(page, device, "Minimise your first steps");
        }
      } catch (error) {
        const seen = await describeFirstSteps(page).catch((reason) => `unreadable: ${reason}`);
        throw new Error(`first steps: the list could not be folded away — ${JSON.stringify(seen)}\n${error}`);
      }
      const fab = page.locator(".rora-checklist-fab");
      await expect(fab).toBeVisible();
      await page.waitForTimeout(450);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${device.name}-14-first-steps-button.png` });
      const fabProblems = await page.evaluate((touch) => {
        const node = document.querySelector(".rora-checklist-fab") as HTMLElement;
        const a = node.getBoundingClientRect();
        const out: string[] = [];
        if (a.left < 0 || a.top < 0 || a.right > window.innerWidth || a.bottom > window.innerHeight) out.push("the button is off screen");
        if (Math.abs(a.width - a.height) > 1) out.push("the button is not round");
        if (touch && a.width < 44) out.push(`the button is ${Math.round(a.width)}px on touch`);
        const chrome = [
          ...document.querySelectorAll(".main-bottom-dock-inner, .main-shell-root.is-phone .main-mobile-topbar"),
          ...document.querySelectorAll("button[class*='tablet-fab'], button[class*='tablet-actions-fab']"),
        ];
        for (const item of chrome) {
          const b = item.getBoundingClientRect();
          if (b.width < 4 || b.height < 4 || !(item as HTMLElement).checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true })) continue;
          if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) {
            out.push(`the button covers ${(item as HTMLElement).className.toString().split(" ")[0]}`);
          }
        }
        return out;
      }, device.touch);
      for (const hit of fabProblems) problems.push(`first steps: ${hit}`);
    } finally {
      await context.close();
    }
    expect(problems, problems.join("\n")).toEqual([]);
  });
}
