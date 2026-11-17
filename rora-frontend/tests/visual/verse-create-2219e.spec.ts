// Release 2.2.19e: Create Verse menu and drafts, the address check, the assembly progress screen and the
// completion page, on a phone and on a desktop window. Screenshots go to the test output folder for review.
import { expect, test, type Page, type Route } from "@playwright/test";

import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

function assembled(request: { name: string; slug: string }) {
  return {
    verseId: 901,
    slug: request.slug,
    navigateTo: `/verse/${request.slug}`,
    recipeKey: "reader",
    recipeLabel: "Reader",
    choices: {
      recipe: { label: "Reader", reason: "Your description is about writing that people sit down and read." },
      layout: { label: "Reading Room", summary: "A calm front page with longer pieces one tap away." },
      preset: { label: "Quiet Ledger", description: "Soft surfaces and steady type, so long reads stay comfortable." },
    },
    adjustments: ["Made body text a little brighter against the dark background."],
    summary: {
      name: request.name,
      tagline: "A quiet home for field notes and essays.",
      scaffold: [{ label: "Front page" }, { label: "Essays" }, { label: "Field notes" }, { label: "About" }],
    },
  };
}

async function mockCreate(page: Page, { progress = null as null | ((n: number) => unknown), generate = null as null | ((route: Route) => Promise<void>) } = {}) {
  let release: () => void = () => {};
  let polls = 0;
  await page.route("**/verses/generate/progress/**", (route) => {
    polls += 1;
    return progress ? json(route, progress(polls)) : route.fulfill({ status: 404, contentType: "text/html", body: "<pre>Cannot GET</pre>" });
  });
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/rora/main/verses/hub", (route) => json(route, {
    joined: [], recommended: [], directory: [],
    buckets: { likelyNext: [], friendRelevant: [], trending: [] },
    hiddenRecommendations: [],
    settingsContext: { defaultVerse: "", pinnedVerses: [], favouriteVerses: [] },
  }));
  await page.route("**/rora/main/verses/likes", (route) => json(route, { likes: [] }));
  await page.route("**/verses/mine**", (route) => json(route, { owned: [] }));
  await page.route("**/verses/resolve/**", (route) => json(route, { error: "not found" }, 404));
  await page.route("**/verses/address-availability/**", (route) => {
    const slug = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop() || "");
    return json(route, { slug, available: slug !== "ethereal" });
  });
  await page.route("**/verses/generate", async (route) => {
    if (generate) return generate(route);
    const request = route.request().postDataJSON() as { name: string; slug: string };
    await gate;
    return json(route, assembled(request));
  });
  return () => release();
}

async function openCreator(page: Page, phone: boolean) {
  if (phone) await page.getByRole("tab", { name: "Create" }).click();
  else await page.getByRole("button", { name: "Create a Verse" }).first().click();
  const panel = page.locator("[data-testid='verse-generate']");
  await expect(panel).toBeVisible();
  return panel;
}

async function seedDrafts(page: Page) {
  await page.evaluate(async () => {
    const day = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const rows = [
      { id: "vd-seed-1", name: "", slug: "night-market", slugManual: true, description: "", updatedAt: now - day - 3_600_000 },
      { id: "vd-seed-2", name: "", slug: "", slugManual: false, description: "A gallery for four years of still-life photographs made in one kitchen, shot on film.", updatedAt: now - day - 7_200_000 },
      { id: "vd-seed-3", name: "Bicycle Restorers", slug: "bicycle-restorers", slugManual: false, description: "A community for people restoring old bicycles.", updatedAt: now - 9 * day },
    ];
    const database: IDBDatabase = await new Promise((resolve, reject) => {
      const request = indexedDB.open("rora.verse-drafts.v1", 1);
      // The same store the app creates, for a page that has not opened it yet.
      request.onupgradeneeded = () => {
        request.result.createObjectStore("drafts", { keyPath: "id" }).createIndex("account", "account", { unique: false });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction("drafts", "readwrite");
      for (const row of rows) {
        tx.objectStore("drafts").put({
          ...row, v: 1, account: "1001", createdAt: row.updatedAt, privacy: "invite_only",
          images: { hero: null, background: null, search: null },
        });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  });
}

test.describe("Create Verse 2.2.19e", () => {
  test("phone: menu, drafts, address check, progress and completion", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.install();
    await mockAuthenticatedApi(page);
    const releaseAssembly = await mockCreate(page);
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-verses-section.is-phone-verses");
    let panel = await openCreator(page, true);

    // The info button is now a menu holding Drafts and About AI setup.
    await expect(panel.getByRole("button", { name: "About AI setup" })).toHaveCount(0);
    await panel.getByRole("button", { name: "More options" }).click();
    await expect(panel.getByRole("menuitem", { name: /Drafts/ })).toBeVisible();
    await expect(panel.getByRole("menuitem", { name: "About AI setup" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("phone-1-menu.png") });

    await panel.getByRole("menuitem", { name: "About AI setup" }).click();
    await expect(page.getByRole("heading", { name: "About AI setup" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "About AI setup" })).toHaveCount(0);

    await panel.getByRole("button", { name: "More options" }).click();
    await panel.getByRole("menuitem", { name: /Drafts/ }).click();
    await expect(page.getByRole("heading", { name: "Drafts" })).toBeVisible();
    await expect(panel).toContainText("No drafts yet");
    await page.screenshot({ path: testInfo.outputPath("phone-2-drafts-empty.png") });
    await panel.getByRole("button", { name: "Back to Create Verse" }).click();

    // Leaving with something typed keeps it as a draft.
    const fields = panel.locator(".vg-row input");
    await fields.nth(0).fill("The Salt Line");
    await panel.locator("textarea").fill("A quiet archive for field notes, essays, and letters about the changing coast.");
    await page.clock.fastForward(1200);
    await panel.getByRole("button", { name: "Back", exact: true }).click();
    await expect(panel).toHaveCount(0);
    panel = await openCreator(page, true);
    await expect(panel.locator(".vg-row input").nth(0)).toHaveValue("");
    await seedDrafts(page);
    await panel.getByRole("button", { name: "More options" }).click();
    await expect(panel.locator(".vg-menuCount")).toHaveText("4");
    await panel.getByRole("menuitem", { name: /Drafts/ }).click();
    await expect(panel.locator(".vg-draftTitle")).toHaveText([
      "The Salt Line",
      "/verse/night-market",
      /^A gallery for four years of still-life photographs made in one/,
      "Bicycle Restorers",
    ]);
    await expect(panel.locator(".vg-draftDay")).toHaveCount(3);
    await page.screenshot({ path: testInfo.outputPath("phone-3-drafts.png") });

    // Selecting and deleting works like the inbox.
    await panel.getByRole("button", { name: "Select drafts to delete" }).click();
    await panel.getByRole("button", { name: "Select /verse/night-market" }).click();
    await panel.getByRole("button", { name: "Select Bicycle Restorers" }).click();
    await expect(panel.locator(".main-inbox-select-count")).toHaveText("2 selected");
    await page.screenshot({ path: testInfo.outputPath("phone-4-drafts-select.png") });
    await panel.getByRole("button", { name: "Delete selected" }).click();
    await expect(panel.locator(".vg-draftTitle")).toHaveCount(2);

    // A tap fills the form with the draft.
    await panel.getByRole("button", { name: "Open draft The Salt Line" }).click();
    await expect(page.getByRole("heading", { name: "Create your new verse" })).toBeVisible();
    await expect(panel.locator(".vg-row input").nth(0)).toHaveValue("The Salt Line");
    await expect(panel.locator(".vg-row input").nth(1)).toHaveValue("the-salt-line");
    await expect(panel.locator("textarea")).toHaveValue(/changing coast/);

    // The address check answers what Assemble will answer.
    await panel.locator(".vg-row input").nth(1).fill("ethereal");
    await page.clock.fastForward(600);
    await expect(panel.locator(".vg-hint .is-error")).toHaveText("Already taken");
    await panel.locator(".vg-row input").nth(1).fill("the-salt-line");
    await page.clock.fastForward(600);
    await expect(panel.locator(".vg-hint .is-ok")).toHaveText("Available");

    await panel.getByRole("button", { name: "Assemble my Verse" }).click();
    await expect(page.getByRole("heading", { name: "Assembling your Verse" })).toBeVisible();
    await expect(panel.locator(".vg-step")).toHaveCount(6);
    await page.clock.fastForward(2500);
    await expect(panel.locator(".vg-overallStatus")).toHaveText("Everything's going well");
    await page.screenshot({ path: testInfo.outputPath("phone-5-progress-early.png") });
    await page.clock.fastForward(8000);
    await expect(panel.locator(".vg-step.is-active .vg-stepLabel")).toHaveText("Designing the layout and look");
    await page.screenshot({ path: testInfo.outputPath("phone-6-progress-mid.png") });
    await page.clock.fastForward(16000);
    await expect(panel.locator(".vg-step.is-active .vg-stepLabel")).toHaveText("Final checks");
    await page.screenshot({ path: testInfo.outputPath("phone-7-progress-late.png") });
    releaseAssembly();
    await expect(panel.locator(".vg-overallPercent")).toHaveText("100%");
    await page.clock.fastForward(800);
    await expect(page.getByRole("heading", { name: "Your Verse is assembled!" })).toBeVisible();
    await expect(panel).toContainText("What we chose and why");
    await expect(panel).toContainText("Invite only");
    await expect(panel.locator(".vg-donePreview .vg-donePreviewTitle")).toHaveText("The Salt Line");
    await expect(panel.locator(".vg-donePreviewAddress")).toHaveText("/verse/the-salt-line");
    await page.screenshot({ path: testInfo.outputPath("phone-8-result.png") });
    await page.setViewportSize({ width: 390, height: 2400 });
    await page.screenshot({ path: testInfo.outputPath("phone-9-result-full.png") });

    // The draft has done its job once the Verse exists.
    const remaining = await page.evaluate(async () => {
      const database: IDBDatabase = await new Promise((resolve) => {
        const request = indexedDB.open("rora.verse-drafts.v1", 1);
        request.onsuccess = () => resolve(request.result);
      });
      const rows: Array<{ name: string }> = await new Promise((resolve) => {
        const request = database.transaction("drafts").objectStore("drafts").getAll();
        request.onsuccess = () => resolve(request.result);
      });
      return rows.map((row) => row.name || "");
    });
    expect(remaining).not.toContain("The Salt Line");
  });

  test.describe("2.2.19f touch", () => {
    test.use({ hasTouch: true });
    test("phone: a plain back chevron, a bordered vertical menu, and the Drafts page swipes back", async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await mockAuthenticatedApi(page);
      await mockCreate(page);
      await page.goto("/main/verses");
      await waitForAppReady(page, ".main-verses-section.is-phone-verses");
      await page.getByRole("tab", { name: "Create" }).tap();
      const panel = page.locator("[data-testid='verse-generate']");
      await expect(panel).toBeVisible();

      const back = panel.getByRole("button", { name: "Back", exact: true });
      await expect(back).toHaveCSS("border-top-width", "0px");
      await expect(back).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(back.locator("svg.lucide-chevron-left")).toHaveAttribute("width", "28");
      const menu = panel.getByRole("button", { name: "More options" });
      await expect(menu.locator("svg.lucide-ellipsis-vertical")).toHaveCount(1);
      await expect(menu).toHaveCSS("border-top-color", "rgba(255, 255, 255, 0.1)");
      await expect(menu).toHaveCSS("border-top-width", "1px");
      await page.screenshot({ path: testInfo.outputPath("phone-2219f-header.png") });

      await seedDrafts(page);
      await menu.tap();
      await panel.getByRole("menuitem", { name: /Drafts/ }).tap();
      await expect(page.getByRole("heading", { name: "Drafts" })).toBeVisible();
      const draftsBack = panel.getByRole("button", { name: "Back to Create Verse" });
      await expect(draftsBack).toHaveCSS("border-top-width", "0px");
      await expect(draftsBack.locator("svg.lucide-chevron-left")).toHaveCount(1);
      await expect(panel.locator(".vg-draftRow")).toHaveCount(3);
      await page.screenshot({ path: testInfo.outputPath("phone-2219f-drafts.png") });

      // A sideways swipe that starts on a draft row goes back to the form.
      const row = await panel.locator(".vg-draftRow").first().boundingBox();
      await page.evaluate(async ({ x, y }) => {
        const target = document.elementFromPoint(x, y);
        const fire = (type, px) => {
          const touch = new Touch({ identifier: 7, target, clientX: px, clientY: y });
          target.dispatchEvent(new TouchEvent(type, {
            bubbles: true, cancelable: true, composed: true,
            touches: type === "touchend" ? [] : [touch], targetTouches: type === "touchend" ? [] : [touch], changedTouches: [touch],
          }));
        };
        fire("touchstart", x);
        for (let step = 1; step <= 12; step += 1) {
          fire("touchmove", x + step * 22);
          await new Promise((resolve) => { setTimeout(resolve, 16); });
        }
        fire("touchend", x + 12 * 22);
      }, { x: (row?.x || 0) + 30, y: (row?.y || 0) + (row?.height || 0) / 2 });
      await expect(page.getByRole("heading", { name: "Create your new verse" })).toBeVisible();
      await expect(panel.locator(".vg-draftRow")).toHaveCount(0);
      await expect(panel).toBeVisible();
    });
  });

  test("2.2.19g phone: the server's own sentences, a GIF the server would refuse, and an honest failure", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.install();
    await mockAuthenticatedApi(page);
    let attempts = 0;
    await mockCreate(page, {
      progress: () => ({ assemblyId: "x", health: "ok", steps: [
        { key: "understanding", state: "done", detail: "Understood: a quiet archive of coastal field notes." },
        { key: "choosing", state: "done", detail: "Chose a reading archive for The Salt Line." },
        { key: "designing", state: "active", startedAt: Date.now() - 2000, detail: "Designing a Reading Room layout with a soft, steady look." },
      ] }),
      generate: async (route) => {
        attempts += 1;
        await new Promise((resolve) => setTimeout(resolve, 2500));
        return json(route, { code: "create_failed", step: "create", error: "create_failed", userMessage: "Rora couldn't finish building it.", verseId: 990, discarded: true }, 500);
      },
    });
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-verses-section.is-phone-verses");
    const panel = await openCreator(page, true);
    await panel.locator(".vg-row input").nth(0).fill("The Salt Line");
    await panel.locator("textarea").fill("A quiet archive for field notes, essays, and letters about the changing coast.");

    // A banner GIF with too many frames is stopped before anything is sent, said in a 5-second toast.
    const frames = 350;
    const bytes: number[] = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 10, 0, 10, 0, 0x00, 0, 0];
    for (let index = 0; index < frames; index += 1) bytes.push(0x2c, 0, 0, 0, 0, 10, 0, 10, 0, 0x00, 2, 2, 0x4c, 0x01, 0);
    bytes.push(0x3b);
    await panel.locator(".vg-visual-picker input[type=file]").nth(2).setInputFiles({ name: "long.gif", mimeType: "image/gif", buffer: Buffer.from(bytes) });
    await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').filter({ hasText: /The Verse banner has 350 frames/ })).toBeVisible();
    await expect(panel.locator(".vg-visualError")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("phone-h1-gif-toast.png") });
    await page.screenshot({ path: testInfo.outputPath("phone-g1-gif-refused.png") });
    expect(attempts).toBe(0);

    await page.clock.fastForward(600);
    await panel.getByRole("button", { name: "Assemble my Verse" }).click();
    await page.clock.fastForward(1500);
    await expect(panel.locator(".vg-step.is-active .vg-stepDetail")).toHaveText("Designing a Reading Room layout with a soft, steady look.");
    await page.screenshot({ path: testInfo.outputPath("phone-g2-server-progress.png") });
    await page.clock.fastForward(2000);
    await expect(page.getByRole("heading", { name: "Assembly stopped" })).toBeVisible();
    await expect(panel.locator(".vg-overallStatus")).toHaveText("Your Verse couldn't be finished");
    await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').filter({ hasText: /Your Verse couldn.t be finished/ })).toBeVisible();
    await expect(panel.locator(".vg-failure")).toContainText("The unfinished Verse was removed");
    await expect(panel.locator(".vg-failure")).not.toContainText("Rora couldn't finish building it.");
    await page.screenshot({ path: testInfo.outputPath("phone-h2-failure-toast.png") });
    await expect(panel.locator(".vg-step.is-failed .vg-stepLabel")).toHaveText("Building your Verse");
    await page.screenshot({ path: testInfo.outputPath("phone-g3-failure.png") });
    await panel.getByRole("button", { name: "Change details" }).click();
    await expect(page.getByRole("heading", { name: "Create your new verse" })).toBeVisible();
    await expect(panel.locator(".vg-row input").nth(0)).toHaveValue("The Salt Line");
  });

  test("desktop: menu, progress and completion", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.clock.install();
    await mockAuthenticatedApi(page);
    const releaseAssembly = await mockCreate(page);
    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-verses-section");
    const panel = await openCreator(page, false);
    await panel.getByRole("button", { name: "More options" }).click();
    await page.screenshot({ path: testInfo.outputPath("desktop-1-menu.png") });
    await page.keyboard.press("Escape");
    await expect(panel.getByRole("menu")).toHaveCount(0);
    await expect(panel).toBeVisible();

    await panel.locator(".vg-row input").nth(0).fill("The Salt Line");
    await panel.locator("textarea").fill("A quiet archive for field notes, essays, and letters about the changing coast.");
    await page.clock.fastForward(600);
    await panel.getByRole("button", { name: "Assemble my Verse" }).click();
    await page.clock.fastForward(15000);
    await page.screenshot({ path: testInfo.outputPath("desktop-2-progress.png") });
    releaseAssembly();
    await page.clock.fastForward(800);
    await expect(page.getByRole("heading", { name: "Your Verse is assembled!" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("desktop-3-result.png") });
  });
});
