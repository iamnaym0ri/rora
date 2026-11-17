import { test, expect, Page } from "@playwright/test";

// Phase 4A-R4B §16C — real DOM/browser interaction certification against the
// mounted production Switchboard runtime + composer (the R3B integration
// harness), with Playwright supplying deterministic reliable-send / attachment
// / access / canonical-read HTTP.

const KEY = "channel_hub_switchboard_v2";
const RELIABLE_MSG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ATT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

type SendMode = "created" | "duplicate" | "429" | "fail500" | "hang";
type StageMode = "verified" | "fail";
type AccessMode = "ok" | "403" | "404" | "fail";

interface MockState {
  sends: any[];
  stages: number;
  accesses: string[];
  legacySends: number;
  sendMode: SendMode;
  stageMode: StageMode;
  accessMode: AccessMode;
  includeReliable: boolean;
  withAttachment: boolean;
  exposeRetryAfter: boolean;
}

function channel(id: number, postingState: "enabled" | "read_only" | "disabled" = "enabled") {
  return {
    access: "readable", id, roomId: 501, slug: `general`, name: `general`, kind: "talk",
    topic: "Purpose.", readPolicy: "members", postingState,
    latest: { messageId: "11111111-1111-4111-8111-000000000001", createdAt: "2026-07-22T15:58:00.000Z", safeText: "Latest.", author: { subaccountId: 7002, displayName: "M" } },
    unreadCount: 0, presence: { activeCount: 0 }, activityAt: "2026-07-22T15:58:00.000Z",
  };
}
function wall(channels: any[]) {
  return { version: 1, kind: "wall", verseId: 41, generatedAt: "2026-07-22T16:00:00.000Z", cursor: null, nextCursor: null, rooms: channels.length ? [{ id: 501, name: "Workshop", channels }] : [] };
}

async function mock(page: Page, over: Partial<MockState> = {}) {
  const state: MockState = { sends: [], stages: 0, accesses: [], legacySends: 0, sendMode: "created", stageMode: "verified", accessMode: "ok", includeReliable: false, withAttachment: false, exposeRetryAfter: false, ...over };
  let releaseSend: (() => void) | null = null;

  await page.route("**/verses/41/channel-hub/wall-summary**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(wall([channel(9001, (over as any).postingState || "enabled")])) }));

  await page.route("**/verses/chat/messages**", (r) => {
    const messages: any[] = [{ id: 8101, room_id: 501, channel_id: 9001, sender_subaccount_id: 7002, content: "base line", created_at: "2026-07-22T15:59:00.000Z", sender: { id: 7002, verse_id: 41, profiledata: { username: "m", name: "M" } } }];
    if (state.withAttachment) {
      messages.push({ id: RELIABLE_MSG, room_id: 501, channel_id: 9001, sender_subaccount_id: 7002, content: "with a file", created_at: "2026-07-22T16:04:00.000Z", sender: { id: 7002, verse_id: 41, profiledata: { username: "m", name: "M" } }, attachments: [{ id: ATT_ID, name: "field-notes.pdf", mediaClass: "document", mimeType: "application/pdf", sizeBytes: 480200, access: { available: true } }] });
    } else if (state.includeReliable) {
      messages.push({ id: RELIABLE_MSG, room_id: 501, channel_id: 9001, sender_subaccount_id: 7003, content: "hello world", created_at: "2026-07-22T16:05:00.000Z", sender: { id: 7003, verse_id: 41, profiledata: { username: "me", name: "Me" } } });
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages }) });
  });

  await page.route("**/verses/41/channel-hub/messages/send", async (r) => {
    const body = r.request().postDataJSON();
    state.sends.push(body);
    if (state.sendMode === "hang") { await new Promise<void>((res) => { releaseSend = res; }); }
    if (state.sendMode === "429") {
      // Cross-origin, the browser hides Retry-After unless the backend exposes
      // it. `exposeRetryAfter` simulates the recommended one-line backend CORS
      // fix so the countdown logic is exercised.
      const headers: Record<string, string> = { "retry-after": "3" };
      if (state.exposeRetryAfter) headers["access-control-expose-headers"] = "Retry-After";
      await r.fulfill({ status: 429, headers, contentType: "application/json", body: JSON.stringify({ code: "RATE_LIMITED" }) });
      return;
    }
    if (state.sendMode === "fail500") { await r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "UNAVAILABLE" }) }); return; }
    const status = state.sendMode === "duplicate" ? "duplicate" : "created";
    await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: 1, actionKey: body.actionKey, status, messageId: RELIABLE_MSG, createdAt: "2026-07-22T16:05:00.000Z", replayed: status === "duplicate", retryable: false, target: body.target, ...(body.attachments?.length ? { attachments: [{ id: ATT_ID, stageId: body.attachments[0].clientAttachmentId, ordinal: 0, name: body.attachments[0].name, mediaClass: "image", mimeType: body.attachments[0].mediaType, sizeBytes: 2048 }] } : {}) }) });
  });

  await page.route("**/verses/41/channel-hub/attachments/stage", async (r) => {
    state.stages += 1;
    if (state.stageMode === "fail") { await r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "UNAVAILABLE", retryable: true }) }); return; }
    // Echo the multipart request's actionKey — the receipt is validated against it.
    const raw = r.request().postData() || "";
    const m = raw.match(/name="actionKey"\r?\n\r?\n([0-9a-fA-F-]{36})/);
    const actionKey = m ? m[1] : "99999999-9999-4999-8999-999999999999";
    const stageId = "77777777-7777-4777-8777-777777777777";
    await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: 1, stageId, actionKey, target: { verseId: 41, roomId: 501, channelId: 9001 }, ordinal: 0, attachment: { name: "pic.png", mediaClass: "image", mimeType: "image/png", sizeBytes: 2048 }, status: "verified", expiresAt: "2099-01-01T00:00:00.000Z", replayed: false }) });
  });

  await page.route("**/channel-hub/messages/*/attachments/*/access", async (r) => {
    state.accesses.push(r.request().url());
    if (state.accessMode === "403") { await r.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ code: "DENIED" }) }); return; }
    if (state.accessMode === "404") { await r.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ code: "NOT_FOUND" }) }); return; }
    if (state.accessMode === "fail") { await r.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "UNAVAILABLE" }) }); return; }
    await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: 1, access: { url: "https://signed.example/o/secret-object?token=abc123", expiresAt: "2099-01-01T00:00:00.000Z", bucket: "rora-hub-private", objectKey: "k/e/y" } }) });
  });

  await page.route("**/verses/chat/send", async (r) => { state.legacySends += 1; await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }); });

  return { state, release: () => releaseSend?.() };
}

async function openChannel(page: Page, over: Partial<MockState> = {}) {
  const ctl = await mock(page, over);
  await page.goto(`/switchboard-integration-harness.html?presentation=${KEY}&room=501&channel=9001`);
  await page.locator(".sbw-shell").waitFor({ state: "visible" });
  await page.locator(".sbw-skeleton").waitFor({ state: "detached" });
  await expect(page.locator(".sbw-composer-input")).toBeVisible();
  return ctl;
}

const input = ".sbw-composer-input";
const send = ".sbw-composer-send";

test.describe("R4B DOM interaction", () => {
  test("Enter sends exactly once with the correct frozen payload", async ({ page }) => {
    const { state } = await openChannel(page);
    await page.locator(input).fill("hello world");
    await page.locator(input).press("Enter");
    await expect.poll(() => state.sends.length).toBe(1);
    expect(state.sends[0].body).toBe("hello world");
    expect(state.sends[0].attachments).toEqual([]);
  });

  test("Shift+Enter inserts a newline and does not send", async ({ page }) => {
    const { state } = await openChannel(page);
    await page.locator(input).click();
    await page.keyboard.type("line one");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("line two");
    await expect(page.locator(input)).toHaveValue("line one\nline two");
    expect(state.sends.length).toBe(0);
  });

  test("IME composition Enter does not send; a normal Enter after it does", async ({ page }) => {
    const { state } = await openChannel(page);
    await page.locator(input).fill("こんにちは");
    await page.locator(input).evaluate((el) => el.dispatchEvent(new CompositionEvent("compositionstart")));
    await page.locator(input).press("Enter");
    await page.waitForTimeout(150);
    expect(state.sends.length).toBe(0);
    await page.locator(input).evaluate((el) => el.dispatchEvent(new CompositionEvent("compositionend")));
    await page.locator(input).press("Enter");
    await expect.poll(() => state.sends.length).toBe(1);
  });

  test("repeated Enter/click while submitting produces exactly one action", async ({ page }) => {
    const { state, release } = await openChannel(page, { sendMode: "hang" });
    await page.locator(input).fill("only once");
    await page.locator(input).press("Enter");
    await expect.poll(() => state.sends.length).toBe(1);
    await page.locator(input).press("Enter");
    await page.locator(input).press("Enter");
    await page.locator(send).click({ force: true });
    await page.waitForTimeout(200);
    expect(state.sends.length).toBe(1);
    release();
  });

  test("focus returns to the composer after Send", async ({ page }) => {
    await openChannel(page);
    await page.locator(input).fill("focus me");
    await page.locator(input).press("Enter");
    await expect(page.locator(input)).toBeFocused();
  });

  test("file select shows a chip and stages; remove clears; replace swaps", async ({ page }) => {
    const { state } = await openChannel(page);
    await page.locator(".sbw-composer-attach input[type=file]").setInputFiles({ name: "pic.png", mimeType: "image/png", buffer: Buffer.from("x".repeat(2048)) });
    await expect(page.locator(".sbw-attach-chip")).toBeVisible();
    await expect(page.locator(".sbw-attach-chip-name")).toHaveText("pic.png");
    await expect.poll(() => state.stages).toBe(1);
    await expect(page.locator(".sbw-attach-chip-status")).toContainText(/ready/i);
    await page.locator(".sbw-attach-chip-remove").click();
    await expect(page.locator(".sbw-attach-chip")).toHaveCount(0);
    await page.locator(".sbw-composer-attach input[type=file]").setInputFiles({ name: "second.png", mimeType: "image/png", buffer: Buffer.from("y".repeat(1024)) });
    await expect(page.locator(".sbw-attach-chip-name")).toHaveText("second.png");
  });

  test("a locally-invalid file type surfaces an honest rejection (no silent drop)", async ({ page }) => {
    await openChannel(page);
    await page.locator(".sbw-composer-attach input[type=file]").setInputFiles({ name: "malware.exe", mimeType: "application/x-msdownload", buffer: Buffer.from("z".repeat(64)) });
    await expect(page.locator(".sbw-composer-attach-reject")).toBeVisible();
    await expect(page.locator(".sbw-composer-attach-reject")).toContainText(/type|support/i);
  });

  test("attachment-only send is allowed once staged", async ({ page }) => {
    const { state } = await openChannel(page);
    await page.locator(".sbw-composer-attach input[type=file]").setInputFiles({ name: "pic.png", mimeType: "image/png", buffer: Buffer.from("x".repeat(2048)) });
    await expect(page.locator(".sbw-attach-chip-status")).toContainText(/ready/i);
    await expect(page.locator(send)).toBeEnabled();
    await page.locator(send).click();
    await expect.poll(() => state.sends.length).toBe(1);
    expect(state.sends[0].attachments.length).toBe(1);
  });

  test("Retry-After keeps Retry disabled before the deadline and does not announce every tick (with CORS expose-header)", async ({ page }) => {
    await openChannel(page, { sendMode: "429", exposeRetryAfter: true });
    await page.locator(input).fill("rate me");
    await page.locator(input).press("Enter");
    await expect(page.locator(".sbw-composer-retry")).toBeVisible();
    await expect(page.locator(".sbw-composer-retry")).toBeDisabled();
    await expect(page.locator(".sbw-composer-retry")).toContainText(/Retry in \d+s/);
    // The countdown button must NOT sit inside an assertive live region (§11).
    const liveAncestor = await page.locator(".sbw-composer-retry").evaluate((el) => {
      let n: HTMLElement | null = el as HTMLElement;
      while (n) { const v = n.getAttribute("aria-live"); if (v === "assertive") return true; n = n.parentElement; }
      return false;
    });
    expect(liveAncestor).toBe(false);
  });

  test("without the backend CORS expose-header, a 429 degrades safely to an immediate same-identity retry", async ({ page }) => {
    // Documents current production behavior: cross-origin the browser hides
    // Retry-After, so no countdown shows and retry is immediately available.
    // This is SAFE — retry reuses the frozen identity and the server re-gates.
    const { state } = await openChannel(page, { sendMode: "429", exposeRetryAfter: false });
    await page.locator(input).fill("rate me");
    await page.locator(input).press("Enter");
    await expect(page.locator(".sbw-composer-retry")).toBeVisible();
    await expect(page.locator(".sbw-composer-retry")).toBeEnabled();
    await expect(page.locator(".sbw-composer-retry")).toHaveText("Retry");
    const firstKey = state.sends[0].actionKey;
    state.sendMode = "created";
    state.includeReliable = true;
    await page.locator(".sbw-composer-retry").click();
    await expect.poll(() => state.sends.length).toBe(2);
    expect(state.sends[1].actionKey).toBe(firstKey); // same identity, no duplicate key
  });

  test("offline before dispatch shows offline truth, preserves the draft, and reconnect never auto-sends", async ({ page }) => {
    const { state } = await openChannel(page);
    await page.locator(input).fill("queued");
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.locator(".sbw-composer-note")).toContainText(/offline/i);
    await expect(page.locator(send)).toBeDisabled();
    await expect(page.locator(input)).toHaveValue("queued");
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForTimeout(200);
    expect(state.sends.length).toBe(0);
    await expect(page.locator(input)).toHaveValue("queued");
  });

  test("disconnect after dispatch is ambiguous, not sent or failed", async ({ page }) => {
    const { state, release } = await openChannel(page, { sendMode: "hang" });
    await page.locator(input).fill("mid air");
    await page.locator(input).press("Enter");
    await expect.poll(() => state.sends.length).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(page.locator(".sbw-composer-failed")).toContainText(/uncertain/i);
    release();
  });

  test("a created send settles on canonical arrival with no duplicate bubble", async ({ page }) => {
    const { state } = await openChannel(page);
    await page.locator(input).fill("hello world");
    await page.locator(input).press("Enter");
    await expect.poll(() => state.sends.length).toBe(1);
    await expect(page.locator(".sbw-stage-pending")).toBeVisible();
    state.includeReliable = true; // next poll surfaces the canonical message
    await expect(page.locator(".sbw-stage-pending")).toHaveCount(0, { timeout: 6000 });
    await expect(page.locator(".sbw-msg-text", { hasText: "hello world" })).toHaveCount(1);
  });

  test("canonical arriving before the receipt settles directly", async ({ page }) => {
    const { state, release } = await openChannel(page, { sendMode: "hang", includeReliable: true });
    await page.locator(input).fill("hello world");
    await page.locator(input).press("Enter");
    await expect.poll(() => state.sends.length).toBe(1);
    await page.waitForTimeout(2800); // one canonical poll observes RELIABLE_MSG first
    release();
    await expect(page.locator(".sbw-stage-pending")).toHaveCount(0, { timeout: 6000 });
    await expect(page.locator(".sbw-msg-text", { hasText: "hello world" })).toHaveCount(1);
  });

  test("ambiguous delivery offers a same-action Retry that replays and settles", async ({ page }) => {
    const ctl = await openChannel(page, { sendMode: "fail500" });
    await page.locator(input).fill("hello world");
    await page.locator(input).press("Enter");
    await expect(page.locator(".sbw-composer-failed")).toContainText(/uncertain/i);
    const firstKey = ctl.state.sends[0].actionKey;
    ctl.state.sendMode = "duplicate";
    ctl.state.includeReliable = true;
    await page.locator(".sbw-composer-retry").click();
    await expect.poll(() => ctl.state.sends.length).toBe(2);
    expect(ctl.state.sends[1].actionKey).toBe(firstKey); // same identity
    await expect(page.locator(".sbw-stage-pending")).toHaveCount(0, { timeout: 6000 });
  });

  test("switching channels keeps per-target drafts separate without leaking", async ({ page }) => {
    // two channels
    await page.route("**/verses/41/channel-hub/wall-summary**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(wall([channel(9001), { ...channel(9002), slug: "ideas", name: "ideas" }])) }));
    await page.route("**/verses/chat/messages**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages: [] }) }));
    await page.route("**/verses/41/channel-hub/messages/send", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
    await page.goto(`/switchboard-integration-harness.html?presentation=${KEY}&room=501&channel=9001`);
    await page.locator(".sbw-shell").waitFor({ state: "visible" });
    await page.locator(".sbw-skeleton").waitFor({ state: "detached" });
    await page.locator(input).fill("draft for general");
    await page.locator(".sbw-node[data-channel-id='9002']").click();
    await expect(page.locator(input)).toHaveValue("");
    await page.locator(input).fill("draft for ideas");
    await page.locator(".sbw-node[data-channel-id='9001']").click();
    await expect(page.locator(input)).toHaveValue("draft for general");
  });

  test("committed attachment Open calls the authorized route and hands the URL to the browser without retaining it", async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).__opened = [];
      HTMLAnchorElement.prototype.click = function () { (window as any).__opened.push(this.href); /* do not navigate */ };
    });
    const { state } = await mock(page, { withAttachment: true });
    await page.goto(`/switchboard-integration-harness.html?presentation=${KEY}&room=501&channel=9001`);
    await page.locator(".sbw-shell").waitFor({ state: "visible" });
    await page.locator(".sbw-skeleton").waitFor({ state: "detached" });
    await expect(page.locator(".sbw-msg-attach")).toBeVisible();
    await expect(page.locator(".sbw-msg-attach-name")).toHaveText("field-notes.pdf");
    await page.locator(".sbw-msg-attach-open").click();
    await expect.poll(() => state.accesses.length).toBe(1);
    const opened = await page.evaluate(() => (window as any).__opened as string[]);
    expect(opened.filter((u) => u.includes("signed.example")).length).toBe(1);
    // no signed URL retained anywhere in the DOM
    const leaked = await page.evaluate(() => document.body.outerHTML.includes("signed.example"));
    expect(leaked).toBe(false);
  });

  test("attachment Open 403 and 404 collapse to one indistinguishable failure", async ({ page }) => {
    for (const mode of ["403", "404"] as const) {
      const { state } = await openChannel(page, { withAttachment: true, accessMode: mode });
      await page.locator(".sbw-msg-attach-open").click();
      await expect.poll(() => state.accesses.length).toBe(1);
      // 2.2.19h: the open failure is a 5-second Rora toast, not a static line under the attachment.
      await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: /try again/i, visible: true }).first()).toBeVisible();
    }
  });

  test("keyboard-only: tab to the composer, type, and Enter sends", async ({ page }) => {
    const { state } = await openChannel(page);
    await page.locator(input).focus();
    await page.keyboard.type("typed by keyboard");
    await page.keyboard.press("Enter");
    await expect.poll(() => state.sends.length).toBe(1);
  });

  test("obsolete presentation metadata mounts no sender or historical renderer", async ({ page }) => {
    const { state } = await mock(page);
    await page.goto(`/switchboard-integration-harness.html?presentation=channel_hub_legacy&room=501&channel=9001`);
    await expect(page.locator(".layout-chat-hub")).toHaveCount(0);
    await expect(page.locator(".sbw-shell")).toHaveCount(0);
    await expect(page.locator("[data-channel-hub-presentation-state='unavailable']")).toHaveCount(1);
    expect(state.sends.length).toBe(0);
  });
});
