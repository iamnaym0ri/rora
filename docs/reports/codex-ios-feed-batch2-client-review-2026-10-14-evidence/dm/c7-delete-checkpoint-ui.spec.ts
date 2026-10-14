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

async function nativeJournal(page: Page) {
  // Use the production storage modules; only select the native adapter in the
  // mocked desktop app. No native plugins, phone or live API are contacted.
  await page.route('**/src/platform/browserRecovery.js', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('if (isNativeTrial())', 'if (true)') });
  });
}

async function confirmRemoval(page: Page) {
  const row = page.locator('.main-chat-row.is-failed');
  // The peer reproducer uses DOM click for the menu summary because its
  // adjacent fixture bubble overlaps that target in the desktop viewport.
  await row.locator('details.rora-msg-actions > summary').evaluate((el: HTMLElement) => el.click());
  await page.getByRole('menuitem', { name: 'Remove from this phone', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Confirm: Remove from this phone', exact: true }).click();
}

async function abortWrite(page: Page, deletionOnly: boolean) {
  await page.evaluate(({ operation, deletionOnly }) => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: any[]) {
      const request = original.apply(this, args as any);
      const raw = args[0]?.raw;
      if (!deletionOnly || !raw?.includes(operation)) request.addEventListener('success', () => this.transaction.abort());
      return request;
    } as any;
  }, { operation: OPERATION, deletionOnly });
}

test('peer Main reproducer: failed first checkpoint is caught and repeated confirmation stays actionable', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await nativeJournal(page); const traffic = await openSavedRow(page);
  await page.evaluate(async () => {
    const m = await import('/src/platform/browserRecovery.js'); await m.recoveryReady; await m.recoveryStore.flush();
  });
  let cancels = 0;
  await page.route(`**/rora/main/actions/main_message/${OPERATION}/cancel`, route => { cancels++; return route.fulfill({ json: { state: 'cancelled' } }); });
  await abortWrite(page, false);
  await confirmRemoval(page);
  await expect(page.locator('.main-chat-row.is-failed')).toContainText('Could not finish removing this message');
  await confirmRemoval(page);
  await expect(page.locator('.main-chat-row.is-failed')).toContainText('Sending stays stopped');
  expect(await page.evaluate(async () => {
    const m = await import('/src/platform/browserRecovery.js');
    return m.recoveryStore.entries(1001, 'action:')[0]?.value;
  })).toMatchObject({ id: OPERATION, removal: 'requested', snapshot: { files: [{ name: 'clip.mp4' }] } });
  expect(errors).toEqual([]); expect(cancels).toBe(0); expect(traffic.sends).toEqual([]);
});

for (const outcome of ['cancelled', 'committed', 'unknown'] as const) {
  test(`Main removal shows truthful ${outcome} feedback without dispatch or unhandled rejection`, async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    await nativeJournal(page); const traffic = await openSavedRow(page);
    await page.evaluate(async () => { const m = await import('/src/platform/browserRecovery.js'); await m.recoveryStore.flush(); });
    let cancels = 0;
    await page.route(`**/rora/main/actions/main_message/${OPERATION}/cancel`, route => {
      cancels++;
      return outcome === 'unknown' ? route.abort('internetdisconnected') : route.fulfill({ json: {
        state: outcome, result: outcome === 'committed' ? { payload: { id: 'accepted-message', threadId: THREAD, senderId: ACCOUNT,
          body: '[8B test] repick', attachments: [], createdAt: new Date().toISOString(), meta: {} } } : undefined,
      } });
    });
    if (outcome !== 'unknown') await abortWrite(page, true);
    await confirmRemoval(page);
    if (outcome === 'committed') {
      await expect(page.locator('[data-message-id="accepted-message"]')).toBeVisible();
      await expect(page.locator('.main-chat-row.is-failed')).toHaveCount(0);
      await expect(page.getByText(/already sent, but this device could not save its local cleanup/)).toBeVisible();
    } else {
      const row = page.locator('.main-chat-row.is-failed');
      await expect(row).toContainText(outcome === 'cancelled' ? 'Rora cancelled this message' : 'Rora has not confirmed removal yet');
      await expect(row.getByRole('button', { name: REPICK_LABEL })).toHaveCount(0);
      await confirmRemoval(page);
      await expect(row).toContainText(outcome === 'cancelled' ? 'It will not be sent again' : 'Sending stays stopped');
    }
    expect(await page.evaluate(async () => {
      const m = await import('/src/platform/browserRecovery.js'); return m.recoveryStore.entries(1001, 'action:')[0]?.value;
    })).toMatchObject({ id: OPERATION, removal: outcome });
    expect(cancels).toBe(outcome === 'unknown' ? 2 : 1); expect(traffic.sends).toEqual([]); expect(errors).toEqual([]);
    if (outcome === 'cancelled') {
      // A fresh module instance hydrates the saved cancellation and finishes
      // deletion. It must not offer a file re-pick or send the old operation.
      await page.reload();
      await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible();
      await expect.poll(() => page.evaluate(async () => {
        const m = await import('/src/platform/browserRecovery.js'); return m.recoveryStore.entries(1001, 'action:').length;
      })).toBe(0);
      await expect(page.getByRole('button', { name: REPICK_LABEL })).toHaveCount(0);
      expect(traffic.sends).toEqual([]); expect(cancels).toBe(1); expect(errors).toEqual([]);
    }
  });
}

test.beforeEach(async({page})=>{await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin==='http://127.0.0.1:4198'&&!/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname))return r.continue();if(u.protocol==='data:')return r.continue();return r.abort('blockedbyclient');});await page.routeWebSocket('**/*',ws=>ws.close());});
