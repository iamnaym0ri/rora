import { expect, test, type Page } from "@playwright/test";
import { mockAuthenticatedApi } from "./helpers";

// PERF-2 (Phase 8B): while the realtime stream is open, Messages stops polling
// the open thread every 4.5 s and the list every 15 s; the stream carries both,
// and the polls stay only as a 60 s floor. A `messages.unread` doorbell still
// refreshes the list. The stream is a fake EventSource that STAYS open (a
// fulfilled route would end after its body and reconnect every second).
//
// Needs the dev server started with VITE_RORA_REALTIME=1 and
// VITE_BACKEND_URL=http://127.0.0.1:4173.

const THREAD = "thread-main-1";

async function installFakeEventSource(page: Page) {
  await page.addInitScript(() => {
    class FakeEventSource {
      static CONNECTING = 0; static OPEN = 1; static CLOSED = 2;
      url: string; readyState = 0; withCredentials = true; onerror: ((e: unknown) => void) | null = null;
      private listeners = new Map<string, Set<(e: { data: string }) => void>>();
      constructor(url: string) {
        this.url = url;
        (window as any).__fakeStreams = [...((window as any).__fakeStreams || []), this];
        setTimeout(() => { this.readyState = 1; this.emit("ready", { connectionId: "fake-1" }); }, 50);
      }
      addEventListener(type: string, cb: (e: { data: string }) => void) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type)!.add(cb);
      }
      removeEventListener(type: string, cb: (e: { data: string }) => void) { this.listeners.get(type)?.delete(cb); }
      emit(type: string, data: unknown) { for (const cb of this.listeners.get(type) || []) cb({ data: JSON.stringify(data) }); }
      close() { this.readyState = 2; }
    }
    (window as any).EventSource = FakeEventSource;
  });
}

async function countTraffic(page: Page) {
  const counters = { sincePolls: 0, listLoads: 0, reads: 0 };
  await page.route("**/rora/realtime/v1/subscriptions", (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ topics: [], refused: [] }),
  }));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.method() !== "GET" && request.method() !== "POST") return;
    if (url.pathname === `/rora/main/messages/threads/${THREAD}` && url.searchParams.get("since")) counters.sincePolls += 1;
    if (url.pathname === "/rora/main/messages/threads" && request.method() === "GET") counters.listLoads += 1;
    if (url.pathname === `/rora/main/messages/threads/${THREAD}/read` && request.method() === "POST") counters.reads += 1;
  });
  return counters;
}

test("an open stream replaces the 4.5 s thread poll; a doorbell still refreshes the list", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await installFakeEventSource(page);
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
  const counters = await countTraffic(page);
  await page.goto("/main/verses");
  await page.getByRole("button", { name: "Messages" }).click();
  await page.locator(".main-thread-row").first().click();
  await expect(page.getByText("Aint no waay").first()).toBeVisible();

  const pollsBefore = counters.sincePolls;
  const listBefore = counters.listLoads;
  await page.waitForTimeout(20_000);
  // At 4.5 s this window would hold four or five cursor polls; with the
  // stream open at most the first floor tick runs.
  expect(counters.sincePolls - pollsBefore).toBeLessThanOrEqual(1);
  expect(counters.listLoads - listBefore).toBeLessThanOrEqual(1);

  // The messages.unread doorbell (a new message somewhere) refreshes the list.
  const listAtBell = counters.listLoads;
  await page.evaluate(() => {
    for (const stream of (window as any).__fakeStreams || []) {
      if (stream.readyState === 1) stream.emit("ev", { topic: "messages.unread", event: "messages.unread.changed" });
    }
  });
  await expect.poll(() => counters.listLoads, { timeout: 5_000 }).toBeGreaterThan(listAtBell);
  expect(counters.reads, "reading stays a single credit on open").toBe(1);
});

test("without an open stream the polls keep their full cadence", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.addInitScript(() => { (window as any).EventSource = undefined; });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
  const counters = await countTraffic(page);
  await page.goto("/main/verses");
  await page.getByRole("button", { name: "Messages" }).click();
  await page.locator(".main-thread-row").first().click();
  await expect(page.getByText("Aint no waay").first()).toBeVisible();
  const pollsBefore = counters.sincePolls;
  await page.waitForTimeout(14_000);
  expect(counters.sincePolls - pollsBefore).toBeGreaterThanOrEqual(2);
});
