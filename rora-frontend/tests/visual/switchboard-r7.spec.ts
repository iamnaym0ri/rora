import AxeBuilder from "@axe-core/playwright";
import { expect, Page, test } from "@playwright/test";

const SWITCHBOARD_KEY = "channel_hub_switchboard_v2";
const AT = "2026-07-23T18:00:00.000Z";
const FUTURE = "2026-07-23T18:01:00.000Z";
const EVIDENCE = "../docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r7-evidence";

type MockOptions = {
  dockStatus?: number;
  busy?: boolean;
  removed?: boolean;
  empty?: boolean;
  long?: boolean;
};

function wallPayload() {
  return {
    version: 1,
    kind: "wall",
    verseId: 41,
    generatedAt: AT,
    cursor: null,
    nextCursor: null,
    rooms: [{
      id: 501,
      name: "Workshop",
      channels: [{
        access: "readable",
        id: 9001,
        roomId: 501,
        slug: "general",
        name: "general",
        kind: "talk",
        topic: "Everyday talk.",
        readPolicy: "members",
        postingState: "enabled",
        latest: {
          messageId: "11111111-1111-4111-8111-000000009001",
          createdAt: "2026-07-23T17:58:00.000Z",
          safeText: "Latest line.",
          author: { subaccountId: 7002, displayName: "Fixture Member" },
        },
        unreadCount: 2,
        presence: {
          activeCount: 1,
          members: [{ subaccountId: 7100, displayName: "Here 1" }],
          expiresAt: FUTURE,
        },
        activityAt: "2026-07-23T17:58:00.000Z",
      }, {
        access: "readable",
        id: 9002,
        roomId: 501,
        slug: "questions",
        name: "questions",
        kind: "talk",
        topic: "Ask here.",
        readPolicy: "members",
        postingState: "enabled",
        latest: {
          messageId: "11111111-1111-4111-8111-000000009002",
          createdAt: "2026-07-23T17:57:00.000Z",
          safeText: "A second live lane.",
          author: { subaccountId: 7003, displayName: "Question Member" },
        },
        unreadCount: 8,
        presence: {
          activeCount: 3,
          members: [
            { subaccountId: 7101, displayName: "Here A" },
            { subaccountId: 7102, displayName: "Here B" },
          ],
          expiresAt: FUTURE,
        },
        activityAt: "2026-07-23T17:57:00.000Z",
      }],
    }],
  };
}

function messagePayload(channelId: number) {
  return {
    messages: [{
      id: `22222222-2222-4222-8222-${String(channelId).padStart(12, "0")}`,
      room_id: 501,
      channel_id: channelId,
      sender_subaccount_id: 7002,
      content: `Primary Stage message in ${channelId}.`,
      created_at: "2026-07-23T17:59:00.000Z",
      sender: {
        id: 7002,
        verse_id: 41,
        profiledata: { displayName: "Fixture Member" },
      },
    }],
  };
}

function dockPayload(channelId: number, options: MockOptions = {}) {
  const count = options.empty ? 0 : options.busy ? 16 : 6;
  const rows = Array.from({ length: count }, (_, index) => {
    if (options.removed && index === 2) {
      return {
        messageId: `33333333-3333-4333-8333-${String(index + 1).padStart(12, "0")}`,
        createdAt: new Date(Date.parse(AT) - (count - index) * 1_000).toISOString(),
        state: "removed",
      };
    }
    return {
      messageId: `33333333-3333-4333-8333-${String(index + 1).padStart(12, "0")}`,
      createdAt: new Date(Date.parse(AT) - (count - index) * 1_000).toISOString(),
      state: "visible",
      safeText: options.long
        ? `Long deterministic dock activity ${index + 1}. ${"Wrapping remains bounded. ".repeat(12)}`
        : `Recent dock activity ${index + 1}.`,
      author: {
        subaccountId: 7200 + index,
        displayName: options.long
          ? `Fixture Member With A Long Name ${index + 1}`
          : `Dock Member ${index + 1}`,
      },
      ...(index === count - 1
        ? {
            attachments: [{
              id: "44444444-4444-4444-8444-000000000001",
              name: "field-notes.pdf",
              mediaClass: "document",
              mimeType: "application/pdf",
              sizeBytes: 480_200,
              access: { available: true },
            }],
          }
        : {}),
    };
  });
  return {
    version: 1,
    kind: "dock",
    verseId: 41,
    roomId: 501,
    channelId,
    generatedAt: AT,
    channel: {
      name: options.long
        ? "questions-with-a-deliberately-long-channel-name"
        : channelId === 9001 ? "general" : "questions",
      kind: "talk",
      topic: options.long
        ? "Long topic copy proving the dock cannot widen or crush the primary Stage."
        : channelId === 9001 ? "Everyday talk." : "Ask here.",
      readPolicy: "members",
      postingState: "enabled",
    },
    unreadCount: options.busy ? 37 : 8,
    presence: {
      activeCount: options.busy ? 12 : 3,
      members: Array.from(
        { length: options.busy ? 12 : 3 },
        (_, index) => ({ subaccountId: 7400 + index, displayName: `Here ${index + 1}` }),
      ),
      expiresAt: FUTURE,
    },
    activity: rows,
  };
}

function peoplePayload() {
  return {
    version: 1,
    kind: "people",
    verseId: 41,
    generatedAt: AT,
    presenceWindowSeconds: 60,
    membershipCount: 1,
    activePresence: { count: 1, expiresAt: FUTURE },
    members: [{
      subaccountId: 7001,
      displayName: "Fixture Owner",
      avatarAvailable: false,
      role: "owner",
      membershipState: "active",
      isSelf: true,
      presence: { state: "active", expiresAt: FUTURE },
      profileAvailability: "available",
      profileIntent: {
        intent: "open_profile",
        target: { verseId: 41, subaccountId: 7001 },
      },
    }],
    nextCursor: null,
  };
}

async function mockIntegration(page: Page, options: MockOptions = {}) {
  const dockRequests: string[] = [];
  const readMutations: string[] = [];
  await page.route("**/verses/41/channel-hub/wall-summary**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(wallPayload()),
    }));
  await page.route("**/verses/41/channel-hub/dock**", (route) => {
    dockRequests.push(route.request().url());
    const status = options.dockStatus || 200;
    if (status !== 200) {
      return route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify({ error: "Unavailable", code: status === 429 ? "RATE_LIMITED" : "DOCK_UNAVAILABLE" }),
      });
    }
    const channelId = Number(new URL(route.request().url()).searchParams.get("channelId"));
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(dockPayload(channelId, options)),
    });
  });
  await page.route("**/verses/chat/messages**", (route) => {
    const channelId = Number(new URL(route.request().url()).searchParams.get("channel_id") || 0);
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(messagePayload(channelId)),
    });
  });
  await page.route("**/channel-hub/context/people**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(peoplePayload()),
    }));
  await page.route("**/channels/*/read", (route) => {
    readMutations.push(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });
  return { dockRequests, readMutations };
}

function integrationUrl(target?: number) {
  const params = new URLSearchParams({ presentation: SWITCHBOARD_KEY });
  if (target) {
    params.set("room", "501");
    params.set("channel", String(target));
  }
  return `/switchboard-integration-harness.html?${params.toString()}`;
}

async function waitReady(page: Page) {
  await page.locator(".sbw-shell").waitFor({ state: "visible" });
  await page.locator(".sbw-skeleton").waitFor({ state: "detached" });
}

async function dockChannel(page: Page, name: string) {
  const trigger = page.getByRole("button", { name: `Dock ${name}` });
  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(page.getByRole("complementary", { name: /Live dock|questions|general/i })).toBeVisible();
  return trigger;
}

test.describe("R7 live dock production mount and lifecycle", () => {
  test("mount has zero dock requests; Dock selects one exact lane without marking read", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const requests = await mockIntegration(page);
    await page.goto(integrationUrl());
    await waitReady(page);
    expect(requests.dockRequests).toHaveLength(0);
    await dockChannel(page, "questions");
    await expect.poll(() => requests.dockRequests.length).toBe(1);
    const url = new URL(requests.dockRequests[0]);
    expect(url.searchParams.get("roomId")).toBe("501");
    expect(url.searchParams.get("channelId")).toBe("9002");
    expect(requests.readMutations).toHaveLength(0);
    await expect(page.locator(".sbw-dock")).toContainText("Viewing here keeps unread intact.");
    await expect(page.locator(".sbw-dock textarea")).toHaveCount(0);
    await expect(page.locator(".sbw-dock input[type=file]")).toHaveCount(0);
  });

  test("replacement keeps one dock; Close restores exact Dock trigger focus", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const requests = await mockIntegration(page);
    await page.goto(integrationUrl());
    await waitReady(page);
    await dockChannel(page, "general");
    const second = page.getByRole("button", { name: "Dock questions" });
    await second.click();
    await expect(page.locator(".sbw-dock")).toHaveCount(1);
    await expect(page.locator(".sbw-dock-name")).toHaveText("questions");
    await expect.poll(() => requests.dockRequests.length).toBe(2);
    await page.getByRole("button", { name: "Close questions live dock" }).click();
    await expect(page.locator(".sbw-dock")).toHaveCount(0);
    await expect(second).toBeFocused();
  });

  test("Open in Stage uses semantic navigation, clears dock, and focuses Stage", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockIntegration(page);
    await page.goto(integrationUrl(9001));
    await waitReady(page);
    await expect(page.getByRole("button", { name: "Dock general" })).toHaveCount(0);
    await dockChannel(page, "questions");
    await page.getByRole("button", { name: "Open in Stage" }).click();
    await expect(page.locator(".sbw-dock")).toHaveCount(0);
    await expect(page.locator(".sbw-stage-mast-name")).toHaveText("questions");
    await expect(page.locator(".sbw-stage-mast-name")).toBeFocused();
  });

  test("1440 Context suspends dock with zero hidden refresh; closing reauthorizes", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const requests = await mockIntegration(page);
    await page.goto(integrationUrl(9001));
    await waitReady(page);
    await dockChannel(page, "questions");
    await expect.poll(() => requests.dockRequests.length).toBe(1);
    await page.getByRole("button", { name: "People panel" }).click();
    await expect(page.locator(".sbw-context")).toBeVisible();
    await expect(page.locator(".sbw-dock")).toHaveCount(0);
    expect(requests.dockRequests).toHaveLength(1);
    await page.getByRole("button", { name: "Close People panel" }).click();
    await expect(page.locator(".sbw-dock")).toBeVisible();
    await expect.poll(() => requests.dockRequests.length).toBe(2);
  });

  test("1600 supports Stage + dock + Context without duplicate surfaces", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await mockIntegration(page, { busy: true });
    await page.goto(integrationUrl(9001));
    await waitReady(page);
    await dockChannel(page, "questions");
    await page.getByRole("button", { name: "People panel" }).click();
    await expect(page.locator(".sbw-stagewrap")).toBeVisible();
    await expect(page.locator(".sbw-dock")).toHaveCount(1);
    await expect(page.locator(".sbw-context")).toHaveCount(1);
    const areas = await page.locator(".sbw-body").evaluate((node) =>
      window.getComputedStyle(node).gridTemplateAreas);
    expect(areas).toContain("wall stage dock context");
  });

  test("narrow suspension aborts activity and returning wide revalidates exactly once", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const requests = await mockIntegration(page);
    await page.goto(integrationUrl(9001));
    await waitReady(page);
    await dockChannel(page, "questions");
    await expect.poll(() => requests.dockRequests.length).toBe(1);
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect(page.locator(".sbw-dock")).toHaveCount(0);
    await page.waitForTimeout(100);
    expect(requests.dockRequests).toHaveLength(1);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator(".sbw-dock")).toBeVisible();
    await expect.poll(() => requests.dockRequests.length).toBe(2);
  });

  for (const [status, copy] of [
    [429, /shared cadence/i],
    [503, /temporarily unavailable/i],
  ] as const) {
    test(`${status} is honest and performs no hot retry`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const requests = await mockIntegration(page, { dockStatus: status });
      await page.goto(integrationUrl());
      await waitReady(page);
      await dockChannel(page, "questions");
      await expect(page.locator(".sbw-dock")).toContainText(copy);
      await page.waitForTimeout(300);
      expect(requests.dockRequests).toHaveLength(1);
    });
  }

  test("permanent denial clears the surface and protected target", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const requests = await mockIntegration(page, { dockStatus: 404 });
    await page.goto(integrationUrl());
    await waitReady(page);
    const trigger = page.getByRole("button", { name: "Dock questions" });
    await trigger.click();
    await expect.poll(() => requests.dockRequests.length).toBe(1);
    await expect(page.locator(".sbw-dock")).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
});

test.describe("R7 responsive, accessibility, and visual evidence", () => {
  test("keyboard access, named complementary region, bounded live region, and axe pass", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await mockIntegration(page, { removed: true });
    await page.goto(integrationUrl(9001));
    await waitReady(page);
    const trigger = page.getByRole("button", { name: "Dock questions" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dock = page.getByRole("complementary", { name: /questions/i });
    await expect(dock).toBeVisible();
    await expect(dock.locator("[aria-live=polite]")).toHaveCount(1);
    await expect(dock.getByText("Message removed")).toBeVisible();
    const tomb = dock.locator(".sbw-dock-message-removed");
    expect((await tomb.innerText()).toLowerCase()).not.toContain("restricted body");
    const results = await new AxeBuilder({ page }).include(".sbw-shell").analyze();
    expect(results.violations).toEqual([]);
  });

  test("capacity matrix has no horizontal overflow and hides inactive dock below desktop", async ({ page }) => {
    const widths = [1920, 1600, 1440, 1280, 1024, 768, 390, 320];
    for (const width of widths) {
      await page.setViewportSize({ width, height: width <= 390 ? 780 : 900 });
      await mockIntegration(page);
      await page.goto(integrationUrl(9001));
      await waitReady(page);
      if (width >= 1300) {
        await dockChannel(page, "questions");
        await expect(page.locator(".sbw-dock")).toBeVisible();
      } else {
        await expect(page.getByRole("button", { name: "Dock questions" })).not.toBeVisible();
        await expect(page.locator(".sbw-dock")).toHaveCount(0);
      }
      const overflow = await page.locator(".sbw-shell").evaluate((node) => ({
        scrollWidth: node.scrollWidth,
        clientWidth: node.clientWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
      await page.unrouteAll({ behavior: "ignoreErrors" });
    }
  });

  test("200% effective width suspends dock and preserves the primary composer", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 900 });
    await mockIntegration(page);
    await page.goto(integrationUrl(9001));
    await waitReady(page);
    await dockChannel(page, "questions");
    await page.locator(".sbw-composer-input").fill("primary draft remains canonical");
    await page.setViewportSize({ width: 960, height: 900 });
    await expect(page.locator(".sbw-dock")).toHaveCount(0);
    await expect(page.locator(".sbw-composer-input")).toHaveValue("primary draft remains canonical");
  });

  test("natural-scale canonical, coexistence, suspension, and owner-state evidence", async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });
    await mockIntegration(page, { busy: true });
    await page.goto(integrationUrl(9001));
    await waitReady(page);
    await dockChannel(page, "questions");
    await page.screenshot({ path: `${EVIDENCE}/01-canonical-stage-dock-1600.png` });
    await page.getByRole("button", { name: "People panel" }).click();
    await page.screenshot({ path: `${EVIDENCE}/02-dock-context-coexist-1600.png` });

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator(".sbw-dock")).toHaveCount(0);
    await page.screenshot({ path: `${EVIDENCE}/03-context-suspends-dock-1440.png` });
    await page.getByRole("button", { name: "Close People panel" }).click();
    await expect(page.locator(".sbw-dock")).toBeVisible();
    await page.screenshot({ path: `${EVIDENCE}/04-stage-dock-1440.png` });

    await page.setViewportSize({ width: 1280, height: 860 });
    await expect(page.locator(".sbw-dock")).toHaveCount(0);
    await page.screenshot({ path: `${EVIDENCE}/05-dock-suspended-1280.png` });

    await page.setViewportSize({ width: 768, height: 900 });
    await page.screenshot({ path: `${EVIDENCE}/06-tablet-dock-absent.png` });
    await page.setViewportSize({ width: 390, height: 780 });
    await page.screenshot({ path: `${EVIDENCE}/07-phone-dock-absent.png` });
  });

  for (const [scene, filename, width] of [
    ["R7-DOCK-REMOVED", "08-restricted-tombstone.png", 1440],
    ["R7-DOCK-STALE", "09-stale-safe-snapshot.png", 1440],
    ["R7-DOCK-OFFLINE", "10-offline-state.png", 1440],
    ["R7-DOCK-503", "11-unavailable-state.png", 1440],
    ["R7-DOCK-LONG-CONTENT", "12-long-content.png", 1440],
    ["R7-DOCK-MEDIA", "13-safe-media-descriptor.png", 1440],
  ] as const) {
    test(`fixture evidence ${scene}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/switchboard-harness.html?scene=${scene}&vp=1440&chrome=0`);
      const frame = page.locator("#sbw-frame");
      await expect(frame).toBeVisible();
      if (scene !== "R7-DOCK-OFFLINE") {
        await expect(frame.locator(".sbw-dock")).toBeVisible();
      }
      await frame.screenshot({ path: `${EVIDENCE}/${filename}` });
    });
  }
});
