import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const summaries = [
  {
    verseKey: "aesthetic_club",
    verseName: "Night Shift Hub",
    verseId: 81,
    slug: "night-shift-hub",
    isPredefined: false,
    defaultSurface: "messages",
    recipeKey: "channel_hub",
    subaccountId: 9001,
    communicationModel: { medium: "channel", adapterId: "channel_hub.channel.v1", surfaceLabel: "Channels" },
    capabilities: { canReply: true, canPreview: true, canSendMedia: true, canEnterVerse: true },
    targets: [{
      targetId: "channel:601",
      targetType: "channel",
      surfaceKind: "channel",
      title: "general",
      subtitle: "The open floor",
      roomId: 501,
      roomName: "Commons",
      channelId: 601,
      channelKey: "general",
      selfSubaccountId: 9001,
      unreadCount: 2,
      lastMessagePreview: "Shipping tonight",
      lastMessageAt: "2026-08-24T18:00:00.000Z",
      capabilities: { canReply: true, canPreview: true, canSendMedia: true, canEnterVerse: true, canMarkRead: true },
    }],
  },
  {
    verseKey: "aesthetic_club",
    verseName: "The Reading Table",
    verseId: 82,
    slug: "the-reading-table",
    isPredefined: false,
    defaultSurface: "archive",
    recipeKey: "reader",
    subaccountId: 9002,
    communicationModel: { medium: "work_discussion", adapterId: "reader.work_discussion.v1", surfaceLabel: "Work discussions" },
    capabilities: { canReply: true, canPreview: true, canSendMedia: false, canEnterVerse: true },
    targets: [{
      targetId: "work:301",
      targetType: "work_discussion",
      surfaceKind: "work_discussion",
      title: "A Memory Called Empire",
      subtitle: "Science fiction",
      workId: "301",
      selfSubaccountId: 9002,
      unreadCount: 0,
      lastMessagePreview: "The voice feels deliberately formal.",
      lastMessageAt: "2026-08-24T17:00:00.000Z",
      capabilities: { canReply: true, canPreview: true, canSendMedia: false, canEnterVerse: true, canMarkRead: false },
      native: { recipeFamily: "reader", topic: "Science fiction", excerpt: "Notes on memory, empire, and inherited identity." },
    }],
  },
  {
    verseKey: "aesthetic_club",
    verseName: "Studio Wall",
    verseId: 83,
    slug: "studio-wall",
    isPredefined: false,
    defaultSurface: "wall",
    recipeKey: "showcase_wall",
    subaccountId: 9003,
    communicationModel: { medium: "work_discussion", adapterId: "showcase.work_discussion.v1", surfaceLabel: "Work discussions" },
    capabilities: { canReply: true, canPreview: true, canSendMedia: false, canEnterVerse: true },
    targets: [{
      targetId: "work:401",
      targetType: "work_discussion",
      surfaceKind: "work_discussion",
      title: "Glass House Study",
      subtitle: "Photography · 2026",
      workId: "401",
      selfSubaccountId: 9003,
      unreadCount: 0,
      lastMessagePreview: "The reflection carries the frame.",
      lastMessageAt: "2026-08-24T16:00:00.000Z",
      capabilities: { canReply: true, canPreview: true, canSendMedia: false, canEnterVerse: true, canMarkRead: false },
      native: { recipeFamily: "showcase", medium: "Photography", year: "2026", statement: "A study of reflection and distance." },
    }],
  },
];

test("Look Into renders and replies through recipe-native communication targets", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });

  let channelSendCount = 0;
  await page.route("**/rora/main/messages/look-into**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/look-into")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ summaries }) });
    }
    return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "legacy DM endpoint must not be used" }) });
  });
  await page.route("**/verses/chat/messages**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ messages: [{
      id: "channel-message-1",
      room_id: 501,
      channel_id: 601,
      sender_subaccount_id: 9010,
      content: "Shipping tonight",
      created_at: "2026-08-24T18:00:00.000Z",
      sender: { id: 9010, profiledata: { displayName: "Mara" } },
    }] }),
  }));
  await page.route("**/verses/chat/send", async (route) => {
    channelSendCount += 1;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await page.route("**/verses/81/channels/601/read", (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }),
  }));
  await page.route("**/verses/82/reader/works/301/discussion**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ threads: [{
      id: "reader-comment-1",
      text: "The voice feels deliberately formal.",
      createdAt: "2026-08-24T17:00:00.000Z",
      author: { subaccountId: 9011, displayName: "Iris", avatar: null },
      replies: [{
        id: "reader-reply-1",
        parentId: "reader-comment-1",
        text: "That distance is what made it work for me.",
        createdAt: "2026-08-24T17:05:00.000Z",
        author: { subaccountId: 9002, displayName: "Visual User", avatar: null },
      }],
    }] }),
  }));

  await page.goto("/main/messages");
  await waitForAppReady(page, ".main-messages-section");
  await page.getByRole("button", { name: "Look Into", exact: true }).click();

  const rail = page.locator(".main-look-into-list");
  await expect(rail.getByText("# general", { exact: true })).toBeVisible();
  await expect(rail.getByText("A Memory Called Empire", { exact: true })).toBeVisible();
  await expect(rail.getByText("Glass House Study", { exact: true })).toBeVisible();
  await expect(page.getByText("Direct thread", { exact: true })).toHaveCount(0);

  await rail.getByText("# general", { exact: true }).click();
  await expect(page.locator(".main-native-conversation-context.is-channel")).toContainText("Commons");
  await expect(page.locator(".main-native-conversation-stream")).toContainText("Shipping tonight");
  await page.locator(".main-chat-compose-textarea").fill("Reply from Main");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect.poll(() => channelSendCount).toBe(1);

  await rail.getByText("A Memory Called Empire", { exact: true }).click();
  await expect(page.locator(".main-native-conversation-context.is-reader")).toContainText("Notes on memory");
  await expect(page.locator(".main-native-message.is-discussion-reply")).toContainText("That distance");
  await expect(page.getByRole("button", { name: "Attach image or file" })).toBeDisabled();
});
