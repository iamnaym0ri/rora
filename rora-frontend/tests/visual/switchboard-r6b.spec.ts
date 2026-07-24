import { expect, Page, test } from "@playwright/test";

// Phase 4A-R6B — adversarial modality/lifecycle/request-count stress.
//
// This suite uses the accepted R5B context harness: the real pane, views, and
// context controller over in-memory contract fixtures. It adds no production
// fixture or transport.

type ObserverStats = {
  active: number;
  constructed: number;
  disconnected: number;
  maxActive: number;
  callbacksAfterDisconnect: number;
};

async function installObserverProbe(page: Page) {
  await page.addInitScript(() => {
    (window as typeof window & { __CTX_NOW_MS__: number }).__CTX_NOW_MS__ =
      Date.parse("2026-07-23T18:00:01.000Z");
    const NativeResizeObserver = window.ResizeObserver;
    const records: Array<{
      callback: ResizeObserverCallback;
      disconnected: boolean;
      observer: ResizeObserver;
    }> = [];
    const stats: ObserverStats = {
      active: 0,
      constructed: 0,
      disconnected: 0,
      maxActive: 0,
      callbacksAfterDisconnect: 0,
    };

    class ProbedResizeObserver implements ResizeObserver {
      private native: ResizeObserver;
      private record: (typeof records)[number];

      constructor(callback: ResizeObserverCallback) {
        stats.constructed += 1;
        stats.active += 1;
        stats.maxActive = Math.max(stats.maxActive, stats.active);
        this.record = {
          callback,
          disconnected: false,
          observer: this as unknown as ResizeObserver,
        };
        records.push(this.record);
        this.native = new NativeResizeObserver((entries) => {
          callback(entries, this as unknown as ResizeObserver);
        });
      }

      observe(target: Element, options?: ResizeObserverOptions) {
        this.native.observe(target, options);
      }

      unobserve(target: Element) {
        this.native.unobserve(target);
      }

      disconnect() {
        if (!this.record.disconnected) {
          this.record.disconnected = true;
          stats.disconnected += 1;
          stats.active -= 1;
        }
        this.native.disconnect();
      }
    }

    window.ResizeObserver = ProbedResizeObserver;
    (window as typeof window & {
      __R6B_OBSERVER_STATS__: ObserverStats;
      __R6B_FIRE_DISCONNECTED_OBSERVERS__: () => void;
    }).__R6B_OBSERVER_STATS__ = stats;
    (window as typeof window & {
      __R6B_OBSERVER_STATS__: ObserverStats;
      __R6B_FIRE_DISCONNECTED_OBSERVERS__: () => void;
    }).__R6B_FIRE_DISCONNECTED_OBSERVERS__ = () => {
      for (const record of records.filter((entry) => entry.disconnected)) {
        stats.callbacksAfterDisconnect += 1;
        record.callback([], record.observer);
      }
    };
  });
}

const contextUrl = (scene = "live") => `/switchboard-context-harness.html?scene=${scene}`;

async function observerStats(page: Page): Promise<ObserverStats> {
  return page.evaluate(() => (
    window as typeof window & { __R6B_OBSERVER_STATS__: ObserverStats }
  ).__R6B_OBSERVER_STATS__);
}

async function renderCommitCount(page: Page): Promise<number> {
  return page.evaluate(() => (
    window as typeof window & { __CTX_RENDER_COMMITS__?: string[] }
  ).__CTX_RENDER_COMMITS__?.length || 0);
}

test.describe("R6B context modality and lifecycle stress", () => {
  test("50 modal open/close cycles leave no observer or inert background behind", async ({ page }) => {
    await installObserverProbe(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(contextUrl());
    const commitsBefore = await renderCommitCount(page);

    const trigger = page.getByRole("button", { name: "People panel" });
    for (let index = 0; index < 50; index += 1) {
      await trigger.click();
      const pane = page.locator(".sbw-context");
      await expect(pane).toHaveAttribute("aria-modal", "true");
      await expect(page.locator(".sbw-stagewrap")).toHaveAttribute("inert", "");
      await expect(page.locator(".sbw-stagewrap")).toHaveAttribute("aria-hidden", "true");
      await page.locator(".sbw-context-close").click();
      await expect(pane).toHaveCount(0);
      await expect(page.locator(".sbw-stagewrap")).not.toHaveAttribute("inert", "");
      await expect(page.locator(".sbw-stagewrap")).not.toHaveAttribute("aria-hidden", "true");
    }

    const stats = await observerStats(page);
    expect(stats.constructed).toBe(50);
    expect(stats.disconnected).toBe(50);
    expect(stats.active).toBe(0);
    expect(stats.maxActive).toBe(1);
    // A generous deterministic ceiling of eight commits per open+close pair
    // catches rerender storms without encoding React dev/prod batching details.
    expect((await renderCommitCount(page)) - commitsBefore).toBeLessThanOrEqual(400);

    // All 50 duplicate opens reuse the fresh cached People pane.
    const requests = await page.evaluate(() => (
      window as typeof window & { __CTX_REQUESTS__?: Array<{ pane: string }> }
    ).__CTX_REQUESTS__ || []);
    expect(requests.filter((entry) => entry.pane === "people")).toHaveLength(1);
  });

  test("25 breakpoint crossings keep computed modality, isolation, and one observer coherent", async ({ page }) => {
    await installObserverProbe(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(contextUrl("people-loaded"));
    const pane = page.locator(".sbw-context");
    const stage = page.locator(".sbw-stagewrap");

    await expect(pane).toHaveAttribute("role", "complementary");
    await expect(stage).not.toHaveAttribute("inert", "");
    const baseline = await observerStats(page);
    const commitsBefore = await renderCommitCount(page);
    expect(baseline.active).toBe(1);
    for (let crossing = 0; crossing < 25; crossing += 1) {
      const modal = crossing % 2 === 0;
      await page.setViewportSize(modal
        ? { width: 768, height: 900 }
        : { width: 1440, height: 900 });
      await expect(pane).toHaveAttribute("role", modal ? "dialog" : "complementary");
      await expect(pane).toHaveAttribute("data-modal", String(modal));
      if (modal) {
        await expect(pane).toHaveAttribute("aria-modal", "true");
        await expect(stage).toHaveAttribute("inert", "");
        await expect(stage).toHaveAttribute("aria-hidden", "true");
      } else {
        await expect(pane).not.toHaveAttribute("aria-modal", "true");
        await expect(stage).not.toHaveAttribute("inert", "");
        await expect(stage).not.toHaveAttribute("aria-hidden", "true");
      }
      expect((await observerStats(page)).active).toBe(1);
    }

    const stats = await observerStats(page);
    // React's development StrictMode may perform one setup/cleanup probe before
    // the live observer. Breakpoint changes themselves must create none.
    expect(stats.constructed).toBe(baseline.constructed);
    expect(stats.disconnected).toBe(baseline.disconnected);
    expect(stats.maxActive).toBe(1);
    expect((await renderCommitCount(page)) - commitsBefore).toBeLessThanOrEqual(50);
  });

  test("modal background rejects programmatic focus; dock restores normal focus posture", async ({ page }) => {
    await installObserverProbe(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(contextUrl("people-denied"));
    const pane = page.locator(".sbw-context");
    // CSS locator is intentional: the modal's aria-hidden background correctly
    // removes this trigger from the role tree while it is isolated.
    const trigger = page.locator(".sbw-stage-ctxtoggle").filter({ hasText: "People" });
    const close = page.getByRole("button", { name: "Close People panel" });

    await expect(close).toBeFocused();
    await trigger.evaluate((element) => (element as HTMLElement).focus());
    await expect(close).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused(); // one-focusable modal wraps to itself
    await page.keyboard.press("Shift+Tab");
    await expect(close).toBeFocused();

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(pane).toHaveAttribute("role", "complementary");
    await expect(trigger).not.toHaveAttribute("inert", "");
    await trigger.focus();
    await expect(trigger).toBeFocused();
  });

  test("20 full subtree unmount/remount cycles tolerate queued observer callbacks", async ({ page }) => {
    await installObserverProbe(page);
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(contextUrl());
    const commitsBefore = await renderCommitCount(page);

    for (let cycle = 0; cycle < 20; cycle += 1) {
      await page.getByRole("button", { name: "People panel" }).click();
      await expect(page.locator(".sbw-context")).toHaveAttribute("aria-modal", "true");
      await page.evaluate(() => {
        (window as typeof window & { __CTX_SET_MOUNTED__: (mounted: boolean) => void })
          .__CTX_SET_MOUNTED__(false);
      });
      await expect(page.locator(".sbw-shell")).toHaveCount(0);
      expect((await observerStats(page)).active).toBe(0);
      await page.evaluate(() => {
        (window as typeof window & { __R6B_FIRE_DISCONNECTED_OBSERVERS__: () => void })
          .__R6B_FIRE_DISCONNECTED_OBSERVERS__();
      });
      await page.evaluate(() => {
        (window as typeof window & { __CTX_SET_MOUNTED__: (mounted: boolean) => void })
          .__CTX_SET_MOUNTED__(true);
      });
      await expect(page.locator(".sbw-shell")).toHaveCount(1);
    }

    await page.evaluate(() => {
      (window as typeof window & { __CTX_SET_MOUNTED__: (mounted: boolean) => void })
        .__CTX_SET_MOUNTED__(false);
    });
    await expect(page.locator(".sbw-shell")).toHaveCount(0);
    const stats = await observerStats(page);
    expect(stats.active).toBe(0);
    expect(stats.constructed).toBe(stats.disconnected);
    expect(stats.maxActive).toBe(1);
    expect(stats.callbacksAfterDisconnect).toBeGreaterThanOrEqual(20);
    expect((await renderCommitCount(page)) - commitsBefore).toBeLessThanOrEqual(160);
    expect(pageErrors).toEqual([]);
  });

  test("60 concern switches preserve one surface and one fresh request per pane", async ({ page }) => {
    await installObserverProbe(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(contextUrl());
    const commitsBefore = await renderCommitCount(page);
    const names = ["People", "Material", "Refer"] as const;

    await page.getByRole("button", { name: "People panel" }).click();
    for (let switchIndex = 0; switchIndex < 60; switchIndex += 1) {
      const name = names[(switchIndex + 1) % names.length];
      await page.getByRole("button", { name: `${name} panel` }).click();
      await expect(page.locator(".sbw-context")).toHaveCount(1);
      await expect(page.locator(".sbw-context-title")).toHaveText(
        name === "Refer" ? "Reference" : name,
      );
      expect((await observerStats(page)).active).toBe(1);
    }

    const requests = await page.evaluate(() => (
      window as typeof window & { __CTX_REQUESTS__?: Array<{ pane: string }> }
    ).__CTX_REQUESTS__ || []);
    for (const paneName of ["people", "material", "reference"]) {
      expect(requests.filter((entry) => entry.pane === paneName)).toHaveLength(1);
    }
    expect((await renderCommitCount(page)) - commitsBefore).toBeLessThanOrEqual(360);
    await page.locator(".sbw-context-close").click();
    expect((await observerStats(page)).active).toBe(0);
  });
});
