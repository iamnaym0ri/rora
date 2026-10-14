import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { mockAuthenticatedApi } from '/Users/josh/Projects/rora-ios-feed2-c1ac/rora-frontend/tests/visual/helpers';

// C6 option A (media-safety contract §4): after a restart the journal keeps a
// send's words and its files' descriptors, never the bytes. The row asks for
// the same files again; they are verified (type, size, SHA-256) and the saved
// operation is resumed under its own key.
//
// 8B C6 on the iPhone: the re-pick input was created detached and held by
// nothing but its own handler; iOS WebKit collected it while the picker
// prepared a video and the pick never arrived (3 of 3 lost detached, 2 of 2
// kept attached, in the real app view). Desktop engines do not show that loss;
// this spec checks the fixed shape (attached until the picker answers) and the
// whole recovery around it, in Chromium and WebKit.

const THREAD = "thread-main-1";
const ACCOUNT = 1001;
const OPERATION = "5a1c0d2e-1111-4222-8333-944455556666";
const SAVED_FILE = { name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.from("rora c6 repick fixture: the file the journal saved") };
const OTHER_FILE = { name: "clip.mp4", mimeType: "video/mp4", buffer: Buffer.from("rora c6 repick fixture: a different file, same name") };
const REPICK_LABEL = "Pick the same file again to finish sending, or remove it.";

async function seedSavedSubmission(page: Page) {
  const digest = createHash("sha256").update(SAVED_FILE.buffer).digest("hex");
  await page.addInitScript(({ thread, account, operation, size, digest }) => {
    if (sessionStorage.getItem("repick-seeded")) return;
    sessionStorage.setItem("repick-seeded", "1");
    const at = Date.now() - 60_000;
    const value = {
      v: 1, id: operation, at, attempts: 1, state: "sending", kind: "main_message", endpoint: "/rora/main/messages/send",
      snapshot: { format: "form", fields: [["threadId", thread], ["text", "[8B test] repick"]],
        files: [{ field: "attachments", name: "clip.mp4", type: "video/mp4", size, digest }] },
    };
    localStorage.setItem("rora.recovery.v1", JSON.stringify({ v: 1, rows: [
      { account, key: `action:message:main:${thread}:tmp_seed`, type: "action", at, value },
    ] }));
  }, { thread: THREAD, account: ACCOUNT, operation: OPERATION, size: SAVED_FILE.buffer.length, digest });
}

type Traffic = { statusChecks: number; sends: Array<{ key: string | null }> };

async function mockRecoveryTraffic(page: Page): Promise<Traffic> {
  const traffic: Traffic = { statusChecks: 0, sends: [] };
  await page.route(`**/rora/main/actions/main_message/${OPERATION}`, (route) => {
    traffic.statusChecks += 1;
    return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ code: "operation_not_found" }) });
  });
  await page.route("**/rora/main/messages/send", (route) => {
    traffic.sends.push({ key: route.request().headers()["idempotency-key"] || null });
    const now = new Date().toISOString();
    return route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ payload: {
        id: "thread-main-1-msg-repicked", threadId: THREAD, senderId: ACCOUNT, body: "[8B test] repick",
        attachments: [{ type: "video/mp4", size: SAVED_FILE.buffer.length, url: "https://api.rorasocial.com/media/v1/o/fixture" }],
        meta: {}, createdAt: now, _moderation: { admission: { state: "checking", since: now }, review: { stage: "automated" } },
      } }),
    });
  });
  return traffic;
}

async function openSavedRow(page: Page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
  const traffic = await mockRecoveryTraffic(page);
  await seedSavedSubmission(page);
  await page.goto("/main/verses");
  await page.getByRole("button", { name: "Messages" }).click();
  await page.locator(".main-thread-row").first().click();
  await expect(page.getByText(REPICK_LABEL)).toBeVisible();
  await expect.poll(() => traffic.statusChecks, { timeout: 10_000 }).toBeGreaterThanOrEqual(1);
  return traffic;
}

test.describe("re-pick after a restart (C6 option A)", () => {
  test("the re-pick input waits in the document; the same file resumes the same operation", async ({ page }) => {
    const traffic = await openSavedRow(page);
    const chooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: REPICK_LABEL }).click();
    const chooser = await chooserPromise;
    const input = chooser.element();
    expect(await input.evaluate((node) => ({ connected: node.isConnected, hidden: (node as HTMLInputElement).hidden })),
      "attached (and out of sight) while the picker is open").toEqual({ connected: true, hidden: true });
    await chooser.setFiles(SAVED_FILE);
    await expect.poll(() => traffic.sends.length, { timeout: 10_000 }).toBe(1);
    expect(traffic.sends[0].key, "resumed under the saved operation, not a new one").toBe(OPERATION);
    expect(await input.evaluate((node) => node.isConnected), "gone once the pick arrived").toBe(false);
    await expect(page.getByText(REPICK_LABEL)).toHaveCount(0);
  });

  test("a different file is refused, then the original resumes the same operation", async ({ page }) => {
    const traffic = await openSavedRow(page);
    const chooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: REPICK_LABEL }).click();
    const chooser = await chooserPromise;
    await chooser.setFiles(OTHER_FILE);
    await expect(page.getByText(/Attach the same files again to send this/)).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1_000);
    expect(traffic.sends, "a different file never goes under the saved operation").toHaveLength(0);
    const correctedChooserPromise = page.waitForEvent("filechooser", { timeout: 8000 });
    await page.getByRole("button", { name: /Attach the same files again to send this/ }).click();
    const correctedChooser = await correctedChooserPromise;
    expect(await correctedChooser.element().evaluate(node => node.isConnected)).toBe(true);
    await correctedChooser.setFiles(SAVED_FILE);
    await expect.poll(() => traffic.sends.length, { timeout: 10000 }).toBe(1);
    expect(traffic.sends[0].key).toBe(OPERATION);
    await expect(page.getByText(REPICK_LABEL)).toHaveCount(0);
  });
});

for (const offline of [false, true]) {
  test(`a real Send click has one pending row ${offline ? "offline then reconnecting" : "while its response waits"}`, async ({ page, context }) => {
    await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
    const cue = `[8B test] C7 pointer ${offline ? "offline" : "online"}`;
    const sent = { id: 99001, threadId: THREAD, senderId: ACCOUNT, body: cue, attachments: [], meta: {}, createdAt: new Date().toISOString() };
    let accepted = 0;
    let networkOffline = false;
    let release: (() => void) | undefined;
    let sentKey: string | null = null;
    await page.route("**/rora/main/actions/main_message/*", route => networkOffline
      ? route.abort("internetdisconnected")
      : route.fulfill({ status: 404, json: { code: "operation_not_found" } }));
    await page.route("**/rora/main/messages/send", async route => {
      // Playwright fulfillment bypasses browser offline mode; the mock
      // transport must refuse too, instead of pretending the server accepted.
      if (networkOffline) return route.abort("internetdisconnected");
      accepted += 1;
      sentKey = route.request().headers()["idempotency-key"];
      await new Promise<void>(resolve => { release = resolve; });
      await route.fulfill({ status: 201, json: { payload: sent } });
    });
    await page.route(`**/rora/main/messages/threads/${THREAD}?**`, route => accepted
      ? route.fulfill({ json: { messages: [sent], pagination: { hasMore: false, nextBefore: null } } })
      : route.fallback());
    await page.goto("/main/messages");
    await page.locator(".main-thread-row").first().click();
    await page.getByRole("textbox", { name: "Message", exact: true }).fill(cue);
    await page.evaluate((text) => {
      const state = window as unknown as { c7Counts: number[]; c7Observer: MutationObserver };
      state.c7Counts = [];
      state.c7Observer = new MutationObserver(() => state.c7Counts.push([...document.querySelectorAll("article.main-chat-row")].filter(row => row.textContent?.includes(text)).length));
      state.c7Observer.observe(document.body, { childList: true, subtree: true });
    }, cue);
    if (offline) { networkOffline = true; await context.setOffline(true); }
    await page.getByRole("button", { name: "Send message", exact: true }).click();
    await expect(page.locator("article.main-chat-row").filter({ hasText: cue })).toHaveCount(1);
    const savedOp = await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem("rora.recovery.v1") || "{}");
      return saved.rows?.find((row: { type: string; value?: { kind?: string } }) => row.type === "action" && row.value?.kind === "main_message")?.value?.id;
    });
    expect(savedOp).toBeTruthy();
    await page.waitForTimeout(500);
    if (offline) { expect(accepted).toBe(0); networkOffline = false; await context.setOffline(false); }
    await expect.poll(() => accepted, { timeout: 15000 }).toBe(1);
    expect(sentKey).toBe(savedOp);
    release?.();
    await expect(page.locator(`[data-message-id="${sent.id}"]`)).toBeVisible();
    const maximum = await page.evaluate(() => {
      const state = window as unknown as { c7Counts: number[]; c7Observer: MutationObserver };
      state.c7Observer.disconnect();
      return Math.max(...state.c7Counts);
    });
    expect(maximum, "no temporary saved-journal copy beside the active send").toBe(1);
    expect(accepted).toBe(1);
  });
}

test.beforeEach(async({page})=>{await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin==='http://127.0.0.1:4198'&&!/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname))return r.continue();if(u.protocol==='data:')return r.continue();return r.abort('blockedbyclient');});await page.routeWebSocket('**/*',ws=>ws.close());});
