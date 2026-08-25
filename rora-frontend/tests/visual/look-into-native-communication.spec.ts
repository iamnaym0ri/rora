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
  let attachmentStageCount = 0;
  let canonicalAccessCount = 0;
  let canonicalAttachmentSent = false;
  const nativeOriginMessageId = "10000000-0000-4000-8000-000000000003";
  const nativeOriginAttachmentId = "20000000-0000-4000-8000-000000000003";
  const canonicalMessageId = "10000000-0000-4000-8000-000000000002";
  const canonicalAttachmentId = "20000000-0000-4000-8000-000000000002";
  const canonicalStageId = "30000000-0000-4000-8000-000000000002";
  const gifUrl = "https://media.giphy.com/media/rora-look-into/giphy.gif";
  const signedGifUrl = "https://signed.example.test/rora-look-into.gif";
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
      id: nativeOriginMessageId,
      room_id: 501,
      channel_id: 601,
      sender_subaccount_id: 9010,
      content: "Shipping tonight",
      created_at: "2026-08-24T18:00:00.000Z",
      sender: { id: 9010, profiledata: { displayName: "Mara" } },
      attachments: [{
        id: nativeOriginAttachmentId,
        name: "verse-native.gif",
        mediaClass: "image",
        mimeType: "image/gif",
        sizeBytes: 43,
        access: { available: true },
      }],
    }, ...(canonicalAttachmentSent ? [{
      id: canonicalMessageId,
      room_id: 501,
      channel_id: 601,
      sender_subaccount_id: 9001,
      content: "[attachment]",
      created_at: "2026-08-24T18:02:00.000Z",
      sender: { id: 9001, profiledata: { displayName: "Visual User" } },
      attachments: [{
        id: canonicalAttachmentId,
        name: "giphy-rora-look-into.gif",
        mediaClass: "image",
        mimeType: "image/gif",
        sizeBytes: 43,
        access: { available: true },
      }],
    }] : [])] }),
  }));
  await page.route("**/rora/main/gifs/trending**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      provider: "giphy",
      nextPos: null,
      results: [{ id: "rora-look-into", url: gifUrl, previewUrl: gifUrl, width: 1, height: 1, title: "Two-way GIF" }],
    }),
  }));
  await page.route(gifUrl, (route) => route.fulfill({
    status: 200,
    contentType: "image/gif",
    headers: { "Access-Control-Allow-Origin": "*" },
    body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64"),
  }));
  await page.route("**/verses/81/channel-hub/attachments/stage", async (route) => {
    attachmentStageCount += 1;
    const body = route.request().postData() || "";
    const actionKey = body.match(/name="actionKey"\r?\n\r?\n([^\r\n]+)/)?.[1] || "";
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        version: 1,
        stageId: canonicalStageId,
        actionKey,
        target: { verseId: 81, roomId: 501, channelId: 601 },
        ordinal: 0,
        attachment: { name: "giphy-rora-look-into.gif", mediaClass: "image", mimeType: "image/gif", sizeBytes: 43 },
        status: "verified",
        expiresAt: "2026-08-25T20:00:00.000Z",
        replayed: false,
      }),
    });
  });
  await page.route("**/verses/81/channel-hub/messages/send", async (route) => {
    channelSendCount += 1;
    const action = route.request().postDataJSON();
    if (action.attachments?.length) canonicalAttachmentSent = true;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        version: 1,
        actionKey: action.actionKey,
        status: "created",
        messageId: action.attachments?.length ? canonicalMessageId : "10000000-0000-4000-8000-000000000001",
        createdAt: "2026-08-24T18:01:00.000Z",
        replayed: false,
        retryable: false,
        target: action.target,
        ...(action.attachments?.length ? { attachments: [{
          id: canonicalAttachmentId,
          stageId: canonicalStageId,
          ordinal: 0,
          name: "giphy-rora-look-into.gif",
          mediaClass: "image",
          mimeType: "image/gif",
          sizeBytes: 43,
        }] } : {}),
      }),
    });
  });
  await page.route(`**/verses/81/channel-hub/messages/${canonicalMessageId}/attachments/${canonicalAttachmentId}/access`, (route) => {
    canonicalAccessCount += 1;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ version: 1, access: { url: signedGifUrl, expiresAt: "2026-08-25T20:00:00.000Z" } }),
    });
  });
  await page.route(`**/verses/81/channel-hub/messages/${nativeOriginMessageId}/attachments/${nativeOriginAttachmentId}/access`, (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ version: 1, access: { url: signedGifUrl, expiresAt: "2026-08-25T20:00:00.000Z" } }),
  }));
  await page.route(signedGifUrl, (route) => route.fulfill({
    status: 200,
    contentType: "image/gif",
    body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64"),
  }));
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
  const channelGroup = rail.locator(".main-look-group").filter({ has: page.getByRole("heading", { name: "Night Shift Hub" }) });
  const readerGroup = rail.locator(".main-look-group").filter({ has: page.getByRole("heading", { name: "The Reading Table" }) });
  const showcaseGroup = rail.locator(".main-look-group").filter({ has: page.getByRole("heading", { name: "Studio Wall" }) });
  await expect(channelGroup.locator(".main-look-into-row-title")).toHaveText("# general");
  await expect(readerGroup.locator(".main-look-into-row-title")).toHaveText("A Memory Called Empire");
  await expect(showcaseGroup.locator(".main-look-into-row-title")).toHaveText("Glass House Study");
  await expect(page.getByText("Direct thread", { exact: true })).toHaveCount(0);

  await channelGroup.locator(".main-look-into-row[role=button]").click();
  await expect(page.locator(".main-native-conversation-context.is-channel")).toContainText("Commons");
  await expect(page.locator(".main-native-conversation-stream")).toContainText("Shipping tonight");
  // Native Verse -> Look Into: the same protected attachment descriptor from
  // the Channel Hub read model is resolved and rendered in Main.
  await expect(page.locator('.main-native-conversation img[alt="verse-native.gif"]')).toBeVisible();
  await page.locator(".main-chat-compose-textarea").fill("Reply from Main");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect.poll(() => channelSendCount).toBe(1);

  await readerGroup.locator(".main-look-into-row[role=button]").click();
  await expect(page.locator(".main-native-conversation-context.is-reader")).toContainText("Notes on memory");
  await expect(page.locator(".main-native-message.is-discussion-reply")).toContainText("That distance");
  await expect(page.getByRole("button", { name: "Attach image or file" })).toBeDisabled();

  // Two-way media parity: a GIF sent from Look Into is staged and committed
  // through Channel Hub's canonical attachment lane, then the reloaded native
  // conversation renders the same protected image descriptor.
  await channelGroup.locator(".main-look-into-row[role=button]").click();
  await page.getByRole("button", { name: "Open GIF picker" }).click();
  await page.getByRole("button", { name: "Two-way GIF" }).click();
  await page.getByRole("button", { name: "Send message" }).click();
  await expect.poll(() => attachmentStageCount).toBe(1);
  await expect.poll(() => channelSendCount).toBe(2);
  await expect.poll(() => canonicalAccessCount).toBe(1);
  await expect(page.locator('.main-native-conversation img[alt="giphy-rora-look-into.gif"]')).toBeVisible();
});
