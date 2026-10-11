import { expect, test } from "@playwright/test";
import {
  mockAuthenticatedApi,
  waitForAppReady,
} from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

async function expectNoHorizontalOverflow(page) {
  const metrics = await page.evaluate(() => {
    const shell = document.querySelector(".main-shell-root");
    const section = document.querySelector(".main-messages-section");
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      sectionClientWidth: section?.clientWidth || 0,
      sectionScrollWidth: section?.scrollWidth || 0,
      shellClientWidth: shell?.clientWidth || 0,
      shellScrollWidth: shell?.scrollWidth || 0,
    };
  });

  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.shellScrollWidth).toBeLessThanOrEqual(metrics.shellClientWidth + 1);
  expect(metrics.sectionScrollWidth).toBeLessThanOrEqual(metrics.sectionClientWidth + 1);
}

// An unselected row's ellipsis is unseen and takes no taps, but it is never
// `visibility: hidden`, so VoiceOver still reaches the message actions.
// Playwright counts `opacity: 0` as visible, so the states are read directly.
async function expectTriggerConcealed(trigger) {
  await expect(trigger).toHaveCSS("opacity", "0");
  await expect(trigger).toHaveCSS("pointer-events", "none");
  await expect(trigger).toHaveCSS("visibility", "visible");
}

async function expectTriggerRevealed(trigger) {
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveCSS("opacity", "0.9");
  await expect(trigger).toHaveCSS("pointer-events", "auto");
}

async function preparePhoneMessages(page, viewport, { withMessages = true } = {}) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page, {
    useDefaultTabletMessages: withMessages,
    usePinnedWorkbenchFixture: true,
  });

  await page.goto("/main/messages");
  await waitForAppReady(page, ".main-messages-section.is-phone-messages");
  await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "true");
  await expect(page.locator(".main-mobile-topbar")).toBeVisible();
  await expect(page.locator(".main-mobile-dock")).toBeVisible();
}

async function preparePhoneGroupMessages(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page, {
    useDefaultTabletMessages: true,
    usePinnedWorkbenchFixture: true,
  });
  await page.route("**/rora/main/messages/threads**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith("/rora/main/messages/threads")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          threads: [{
            id: "phone-group-1",
            kind: "group",
            title: "Main Group",
            participantProfiles: [
              { id: 1001, username: "visual_user", name: "Visual User" },
              { id: 2002, username: "leahspikes", name: "leah spikes" },
            ],
            unreadCount: 0,
            lastMessage: { id: "phone-group-msg-1", senderId: 2002, body: "group check", createdAt: "2026-09-03T18:00:00.000Z" },
            updatedAt: "2026-09-03T18:00:00.000Z",
          }],
        }),
      });
    }
    if (path.endsWith("/rora/main/messages/threads/phone-group-1/group")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          thread: {
            id: "phone-group-1",
            title: "Main Group",
            description: "No description yet.",
            viewerRole: "owner",
            members: [
              { userId: 1001, username: "visual_user", name: "Visual User", role: "owner" },
              { userId: 2002, username: "leahspikes", name: "leah spikes", role: "member" },
            ],
          },
        }),
      });
    }
    if (path.endsWith("/rora/main/messages/threads/phone-group-1")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          messages: [{ id: "phone-group-msg-1", threadId: "phone-group-1", senderId: 2002, body: "group check", attachments: [], createdAt: "2026-09-03T18:00:00.000Z" }],
          pagination: { hasMore: false, nextBefore: null, nextSince: null, limit: 40 },
        }),
      });
    }
    return route.fallback();
  });

  await page.goto("/main/messages");
  await waitForAppReady(page, ".main-messages-section.is-phone-messages");
}

test.describe("mobile-messages-phase3", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`messages-list-phone-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await preparePhoneMessages(page, viewport);

      // Default phone state shows the one-column thread list.
      const core = page.locator(".main-messaging-core");
      await expect(core).toHaveAttribute("data-phone-view", "list");
      await expect(page.locator(".main-messages-left")).toBeVisible();
      await expect(page.locator(".main-messages-center")).toBeHidden();

      const firstRow = page.locator(".main-thread-list .main-thread-row").first();
      await expect(firstRow).toBeVisible();
      await expect(page.getByText("2 new messages")).toBeVisible();
      await expectNoHorizontalOverflow(page);
      const threadCount = await page.locator(".main-thread-list .main-thread-row").count();
      const directMessagesTab = page.getByRole("button", { name: `Direct messages, ${threadCount} open` });
      await expect(directMessagesTab).toBeVisible();
      await expect(directMessagesTab.locator(".main-message-rail-count")).toHaveText(String(threadCount));

      const surfaceGeometry = await page.locator(".main-messages-section").evaluate((node) => {
        const box = node.getBoundingClientRect();
        const core = node.querySelector(".main-messaging-core");
        const rail = node.querySelector(".main-message-rail-tabs");
        const railButton = rail?.querySelector("button");
        const avatar = node.querySelector(".main-thread-list .main-thread-avatar");
        return {
          left: box.left,
          right: box.right,
          viewportWidth: window.innerWidth,
          sectionRadius: getComputedStyle(node).borderRadius,
          coreRadius: core ? getComputedStyle(core).borderRadius : "",
          railWidth: rail?.getBoundingClientRect().width || 0,
          railRadius: rail ? getComputedStyle(rail).borderRadius : "",
          railButtonRadius: railButton ? getComputedStyle(railButton).borderRadius : "",
          avatarWidth: avatar?.getBoundingClientRect().width || 0,
        };
      });
      expect(surfaceGeometry.left).toBeLessThanOrEqual(1);
      expect(surfaceGeometry.right).toBeGreaterThanOrEqual(surfaceGeometry.viewportWidth - 1);
      expect(surfaceGeometry.sectionRadius).toBe("0px");
      expect(surfaceGeometry.coreRadius).toBe("0px");
      expect(surfaceGeometry.railWidth).toBeGreaterThan(viewport.width * 0.9);
      expect(surfaceGeometry.railRadius).toBe("999px");
      expect(surfaceGeometry.railButtonRadius).toBe("999px");
      expect(surfaceGeometry.avatarWidth).toBe(46);

      // The thread list is the internal vertical scroll surface.
      const listMetrics = await page.locator(".main-thread-list").evaluate((node) => {
        const style = window.getComputedStyle(node);
        return { overflowY: style.overflowY };
      });
      expect(["auto", "scroll", "overlay"]).toContain(listMetrics.overflowY);

      // Thread rows fit the phone width.
      const rowMetrics = await firstRow.evaluate((node) => ({
        rowWidth: node.getBoundingClientRect().width,
        viewportWidth: document.documentElement.clientWidth,
      }));
      expect(rowMetrics.rowWidth).toBeLessThanOrEqual(rowMetrics.viewportWidth);
    });
  }

  test("opening a thread shows the active conversation screen and back works", async ({ page }) => {
    await preparePhoneMessages(page, { width: 390, height: 844 });

    const core = page.locator(".main-messaging-core");
    await page.locator(".main-thread-list .main-thread-row").first().click();

    await expect(core).toHaveAttribute("data-phone-view", "thread");
    await expect(page.locator(".main-messages-center")).toBeVisible();
    await expect(page.locator(".main-messages-left")).toBeHidden();
    await expect(page.locator(".main-chat-compose")).toBeVisible();
    await expect(page.locator(".main-messages-mobile-back")).toBeVisible();
    await expect(page.locator(".main-mobile-dock")).toBeHidden();
    await expectNoHorizontalOverflow(page);

    // Messages fit the phone width.
    const rowWidth = await page.locator(".main-chat-row").first().evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(rowWidth.width).toBeLessThanOrEqual(rowWidth.viewportWidth + 1);

    // Composer input row can own the viewport bottom when the section dock hides.
    const composeMetrics = await page.locator(".main-chat-compose-row").evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return {
        composeBottom: rect.bottom,
        composeWidth: rect.width,
        viewportHeight: window.innerHeight,
        viewportWidth: document.documentElement.clientWidth,
      };
    });
    expect(composeMetrics.composeWidth).toBeLessThanOrEqual(composeMetrics.viewportWidth);
    expect(composeMetrics.composeBottom).toBeLessThanOrEqual(composeMetrics.viewportHeight + 1);

    // Back returns to the thread list.
    await page.locator(".main-messages-mobile-back").click();
    await expect(core).toHaveAttribute("data-phone-view", "list");
    await expect(page.locator(".main-messages-left")).toBeVisible();
    await expect(page.locator(".main-mobile-dock")).toBeVisible();
  });

  test("reply preview, gif sheet, and details sheet are phone-safe", async ({ page }) => {
    await preparePhoneMessages(page, { width: 390, height: 844 });
    await page.locator(".main-thread-list .main-thread-row").first().click();
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");

    // Phone conversation actions live in the info sheet, not a duplicate
    // header ellipsis. Per-message ellipses are revealed only by selection.
    await expect(page.locator(".main-conversation-menu-trigger")).toHaveCount(0);
    const firstMessage = page.locator(".main-chat-row").first();
    const firstMessageMenu = firstMessage.locator(".rora-msg-actions-trigger");
    await expectTriggerConcealed(firstMessageMenu);
    const firstMessageText = firstMessage.locator(".main-chat-text");
    await firstMessageText.dispatchEvent("touchstart", {
      touches: [{ identifier: 1, clientX: 180, clientY: 260 }],
    });
    await firstMessageText.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 1, clientX: 180, clientY: 260 }],
      touches: [],
    });
    // A tap selects on touchend; it does not wait for the delayed browser
    // click. The newly revealed control must remain interactive even during
    // that synthetic-click suppression window.
    await expect(firstMessage).toHaveClass(/is-selected/);
    await expectTriggerRevealed(firstMessageMenu);
    await firstMessageMenu.dispatchEvent("click");
    await expect(firstMessage.locator(".rora-msg-actions-popover")).toBeVisible();
    await firstMessageMenu.dispatchEvent("click");
    await expect(firstMessage.locator(".rora-msg-actions-popover")).toBeHidden();

    // The delayed row click is still consumed and cannot undo selection.
    await firstMessageText.dispatchEvent("click");
    await expect(firstMessage).toHaveClass(/is-selected/);
    const selectedUi = await firstMessage.evaluate((node) => {
      const avatar = node.querySelector(".main-chat-row-avatar");
      const trigger = node.querySelector(".rora-msg-actions-trigger");
      const triggerStyle = trigger ? getComputedStyle(trigger) : null;
      return {
        avatarWidth: avatar?.getBoundingClientRect().width || 0,
        triggerBackground: triggerStyle?.backgroundColor || "",
        triggerBackdrop: triggerStyle?.backdropFilter || triggerStyle?.webkitBackdropFilter || "",
        paneAnimation: getComputedStyle(node.closest(".main-messages-center")).animationName,
      };
    });
    expect(selectedUi.avatarWidth).toBe(38);
    expect(selectedUi.triggerBackground).toBe("rgba(0, 0, 0, 0.08)");
    expect(selectedUi.triggerBackdrop).toContain("blur(12px)");
    expect(selectedUi.paneAnimation).toBe("main-messages-phone-thread-in");

    await firstMessageText.dispatchEvent("touchstart", {
      touches: [{ identifier: 2, clientX: 180, clientY: 260 }],
    });
    await firstMessageText.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 2, clientX: 180, clientY: 260 }],
      touches: [],
    });
    await expect(firstMessage).not.toHaveClass(/is-selected/);
    await expectTriggerConcealed(firstMessageMenu);

    // Media-bearing rows use the same action path. Their tall attachment must
    // not cover or clip the menu after the row is selected.
    const mediaMessage = page.locator(".main-chat-row").nth(1);
    const mediaMessageMenu = mediaMessage.locator(".rora-msg-actions-trigger");
    const mediaAttachment = mediaMessage.locator(".main-chat-attachment-link");
    await mediaAttachment.dispatchEvent("touchstart", {
      touches: [{ identifier: 3, clientX: 200, clientY: 420 }],
    });
    await mediaAttachment.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 3, clientX: 200, clientY: 420 }],
      touches: [],
    });
    await expect(mediaMessage).toHaveClass(/is-selected/);
    await expectTriggerRevealed(mediaMessageMenu);
    await mediaMessageMenu.dispatchEvent("touchstart", {
      touches: [{ identifier: 4, clientX: 370, clientY: 340 }],
    });
    await mediaMessageMenu.dispatchEvent("touchend", {
      changedTouches: [{ identifier: 4, clientX: 370, clientY: 340 }],
      touches: [],
    });
    await expect(mediaMessage).toHaveClass(/is-selected/);
    await mediaMessageMenu.dispatchEvent("click");
    const mediaMessageActions = mediaMessage.locator(".rora-msg-actions");
    const mediaMessagePopover = mediaMessage.locator(".rora-msg-actions-popover");
    await expect(mediaMessageActions).toHaveAttribute("open", "");
    await expect(mediaMessagePopover).toBeVisible();
    const mediaMenuGeometry = await mediaMessagePopover.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const center = document.elementFromPoint(rect.left + rect.width / 2, rect.top + 8);
      return {
        top: rect.top,
        bottom: rect.bottom,
        viewportHeight: window.innerHeight,
        isTopmost: center === node || node.contains(center),
      };
    });
    expect(mediaMenuGeometry.top).toBeGreaterThanOrEqual(0);
    expect(mediaMenuGeometry.bottom).toBeLessThanOrEqual(mediaMenuGeometry.viewportHeight);
    expect(mediaMenuGeometry.isTopmost).toBe(true);
    await mediaMessageMenu.click();
    await expect(mediaMessagePopover).toBeHidden();

    // The receiver avatar button must reserve the same width as the sender
    // avatar so both message bodies share one left edge.
    const bodyLefts = await page.locator(".main-chat-row .main-chat-row-body").evaluateAll((nodes) => (
      nodes.slice(0, 2).map((node) => node.getBoundingClientRect().left)
    ));
    expect(Math.abs(bodyLefts[0] - bodyLefts[1])).toBeLessThanOrEqual(1);
    await expect(page.locator(".main-chat-date-separator")).toHaveCount(2);

    // Reply preview appears above the composer and can be cancelled.
    await page.locator(".main-chat-row .main-chat-row-reply").first().click();
    const replybar = page.locator(".main-chat-replybar");
    await expect(replybar).toBeVisible();
    const replyMetrics = await replybar.evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(replyMetrics.width).toBeLessThanOrEqual(replyMetrics.viewportWidth);
    await page.getByRole("button", { name: "Cancel reply" }).click();
    await expect(replybar).toHaveCount(0);

    // GIF picker opens as a bottom sheet and closes.
    await page.getByRole("button", { name: "Open GIF picker" }).click();
    const gifModal = page.locator(".main-gif-modal");
    await expect(gifModal).toBeVisible();
    const gifMetrics = await page.locator(".main-gif-modal-card").evaluate((node) => ({
      width: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(gifMetrics.width).toBeLessThanOrEqual(gifMetrics.viewportWidth + 1);
    await page.getByRole("button", { name: "Close GIF picker" }).click();
    await expect(gifModal).toHaveCount(0);

    // Details sheet opens and closes.
    await page.locator(".main-messages-mobile-detail-btn").click();
    const detailSheet = page.locator(".main-messages-conversation-sheet");
    await expect(detailSheet).toBeVisible();
    await expect(page.locator(".main-messages-mobile-detail-sheet")).toBeVisible();
    await expect(detailSheet.locator(".main-mobile-sheet-handle")).toBeVisible();
    const detailWidth = await detailSheet.evaluate((node) => node.getBoundingClientRect().width);
    expect(detailWidth).toBeGreaterThanOrEqual(389);
    const closeDmAction = detailSheet.getByRole("button", { name: /Close DM with/i });
    const closeDmStyle = await closeDmAction.evaluate((node) => {
      const style = getComputedStyle(node);
      return { border: style.borderTopColor, background: style.backgroundColor };
    });
    expect(closeDmStyle.border).not.toBe("rgba(0, 0, 0, 0)");
    expect(closeDmStyle.background).not.toBe("rgba(0, 0, 0, 0)");
    await closeDmAction.click();
    const closeDmSheet = page.locator(".main-close-dm-sheet");
    await expect(closeDmSheet).toBeVisible();
    await expect(closeDmSheet.locator(".main-mobile-sheet-handle")).toBeVisible();
    await closeDmSheet.getByRole("button", { name: "Close", exact: true }).click();
    await expect(closeDmSheet).toHaveCount(0);

    await page.locator(".main-messages-mobile-detail-btn").click();
    await page.locator(".main-messages-conversation-sheet").getByRole("button", { name: /^Block / }).click();
    const blockSheet = page.locator(".main-moderation-action-sheet").first();
    await expect(blockSheet).toBeVisible();
    await expect(blockSheet.locator(".main-mobile-sheet-handle")).toBeVisible();
    await blockSheet.getByRole("button", { name: "Close", exact: true }).click();
    await expect(blockSheet).toHaveCount(0);

    await page.locator(".main-messages-mobile-detail-btn").click();
    await page.locator(".main-messages-conversation-sheet").getByRole("button", { name: "Report this user" }).click();
    const reportSheet = page.locator(".main-moderation-action-sheet.is-report");
    await expect(reportSheet).toBeVisible();
    await expect(reportSheet.locator(".main-mobile-sheet-handle")).toBeVisible();
    await reportSheet.getByRole("button", { name: "Close", exact: true }).click();
    await expect(reportSheet).toHaveCount(0);
  });

  test("look into waits for a reply target before opening the thread", async ({ page }, testInfo) => {
    await page.route("**/*", route => new URL(route.request().url()).origin === new URL(testInfo.project.use.baseURL!).origin ? route.continue() : route.abort());
    await page.routeWebSocket(/.*/, socket => socket.close());
    await preparePhoneMessages(page, { width: 390, height: 844 });

    const tabs = page.locator(".main-message-rail-tabs");
    const beforeTransform = await tabs.evaluate((node) => getComputedStyle(node, "::before").transform);
    await page.getByRole("button", { name: "Look Into", exact: true }).click();
    await expect(tabs).toHaveAttribute("data-active-tab", "lookInto");
    await page.waitForTimeout(350);
    const afterTransform = await tabs.evaluate((node) => getComputedStyle(node, "::before").transform);
    expect(afterTransform).not.toBe(beforeTransform);
    const lookRow = page.locator(".main-look-into-list .main-look-into-row").first();
    await expect(lookRow).toBeVisible();
    // Switching the rail keeps the list screen.
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "list");

    await lookRow.click();
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "list");
    const targetShell = lookRow.locator(".main-look-into-target-strip-shell");
    const targetMenu = lookRow.locator(".main-look-into-target-menu");
    await expect(targetShell).toHaveClass(/is-open/);
    await expect(targetMenu).toBeVisible();
    const targetMotion = await targetShell.evaluate((node) => ({
      shellTransition: getComputedStyle(node).transitionProperty,
      menuTransition: getComputedStyle(node.querySelector(".main-look-into-target-menu-wrap")).transitionProperty,
    }));
    expect(targetMotion.shellTransition).toContain("grid-template-rows");
    expect(targetMotion.menuTransition).toContain("grid-template-rows");

    await lookRow.locator(".main-look-into-target-toggle").click();
    await expect(targetShell).not.toHaveClass(/is-open/);
    await expect(targetShell).toHaveCount(1);
    await expect(targetShell).toHaveCount(0, { timeout: 800 });

    await lookRow.click();
    await expect(targetMenu).toBeVisible();
    await lookRow.locator(".main-look-into-target-menu button").first().click();
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
    await expect(page.locator(".main-messages-center")).toBeVisible();
    await expect(page.locator(".main-messages-mobile-back")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    const header = page.locator(".main-chat-head.is-look-into-chat");
    for (const width of [320, 384, 412]) {
      await page.setViewportSize({ width, height: 844 });
      // Measure before click/focus can scroll clipped content into view.
      const geometry = await header.evaluate(el => {
        const title = el.querySelector("h3")!;
        const name = title.getBoundingClientRect();
        const range = document.createRange(); range.selectNodeContents(title);
        const text = [...range.getClientRects()].map(r => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }));
        const actions = [...el.querySelectorAll(".main-chat-head-right button")].map(button => {
          const r = button.getBoundingClientRect();
          return { label: button.getAttribute("aria-label") || button.textContent, rect: r.toJSON(), hit: button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
        });
        return { name: name.toJSON(), text, title: title.textContent, actions, header: el.getBoundingClientRect().toJSON(), viewport: innerWidth };
      });
      await testInfo.attach(`look-into-${width}.json`, { body: JSON.stringify(geometry, null, 2), contentType: "application/json" });
      await page.screenshot({ path: testInfo.outputPath(`look-into-${width}.png`) });
      expect(geometry.title).toBe("titsikisimps4y0u");
      expect(geometry.text.length).toBeLessThanOrEqual(width < 384 ? 2 : 1);
      for (const rect of geometry.text) {
        expect(rect.left).toBeGreaterThanOrEqual(geometry.name.left - 1);
        expect(rect.right).toBeLessThanOrEqual(geometry.name.right + 1);
        expect(rect.bottom).toBeLessThanOrEqual(geometry.name.bottom + 1);
      }
      expect(geometry.actions).toHaveLength(2);
      for (const action of geometry.actions) {
        expect(action.hit).toBe(true);
        expect(action.rect.width).toBeGreaterThanOrEqual(32);
        expect(action.rect.height).toBeGreaterThanOrEqual(32);
        expect(action.rect.height).toBeLessThanOrEqual(33);
        expect(action.rect.left).toBeGreaterThanOrEqual(geometry.name.right);
        expect(action.rect.right).toBeLessThanOrEqual(width);
      }
      await expectNoHorizontalOverflow(page);
    }
    await header.getByRole("button", { name: "Conversation details" }).click();
    const details = page.locator(".main-messages-conversation-sheet");
    await expect(details).toBeVisible();
    await details.getByRole("button", { name: "Close", exact: true }).click();
    await header.getByRole("button", { name: /Enter Verse/ }).click();
    await expect(page).toHaveURL(/\/verse\/aesthetics.*threadId=look-aesthetic-1/);
  });

  for (const viewport of PHONE_VIEWPORTS) {
    test(`create group uses an expandable half sheet at ${viewport.width}px`, async ({ page }, testInfo) => {
      await preparePhoneMessages(page, viewport);
      const trigger = page.getByRole("button", { name: "Create a group chat" });
      await trigger.click();
      const sheet = page.locator(".main-group-create-sheet");
      await expect(sheet).toHaveAttribute("data-sheet-expanded", "false");
      await expect(sheet.getByRole("heading", { name: "New group" })).toBeVisible();
      await expect(sheet.getByPlaceholder("Name this group")).not.toBeFocused();
      const readHeight = () => sheet.evaluate((node) => node.getBoundingClientRect().height);
      await expect.poll(readHeight).toBeCloseTo(Math.min(viewport.height * .56, 470), 0);
      const halfHeight = await readHeight();
      await page.screenshot({ path: testInfo.outputPath("create-group-half.png") });
      const swipe = async (dy: number) => {
        const handle = sheet.locator(".main-mobile-sheet-handle");
        const touch = (clientY: number) => [{ identifier: 1, clientX: 180, clientY }];
        await handle.dispatchEvent("touchstart", { touches: touch(400) });
        await page.waitForTimeout(180);
        await handle.dispatchEvent("touchmove", { touches: touch(400 + dy) });
        await handle.dispatchEvent("touchend", { touches: [], changedTouches: touch(400 + dy) });
      };
      await swipe(-80);
      await expect(sheet).toHaveAttribute("data-sheet-expanded", "true");
      await expect.poll(readHeight).toBeGreaterThan(viewport.height * .9);
      expect(await readHeight()).toBeGreaterThan(halfHeight);
      const body = sheet.locator(".rora-mod-body");
      const footer = sheet.locator(".rora-mod-foot");
      await body.evaluate((node) => { node.scrollTop = node.scrollHeight; });
      const bounds = await footer.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const buttons = [...node.querySelectorAll("button")].map((button) => button.getBoundingClientRect());
        return { bottom: rect.bottom, buttonTopDelta: Math.abs(buttons[0].top - buttons[1].top) };
      });
      expect(bounds.bottom).toBeLessThanOrEqual(viewport.height);
      expect(bounds.buttonTopDelta).toBeLessThanOrEqual(1);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: testInfo.outputPath("create-group-expanded.png") });
      await swipe(80);
      await expect(sheet).toHaveCount(0);
      await trigger.click();
      await expect(sheet).toHaveAttribute("data-sheet-expanded", "false");
      await sheet.getByPlaceholder("Name this group").fill("A fresh group");
      await expect(sheet).toHaveAttribute("data-sheet-expanded", "true");
      // Model the inset supplied by the existing visualViewport keyboard hook.
      await page.locator(".main-shell-root").evaluate((node) => {
        (node as HTMLElement).style.setProperty("--mobile-keyboard-inset", "260px");
      });
      await expect.poll(() => footer.evaluate((node) => node.getBoundingClientRect().bottom)).toBeLessThanOrEqual(viewport.height - 260);
      await expect(sheet.getByPlaceholder("Name this group")).toHaveValue("A fresh group");
      await page.locator(".main-shell-root").evaluate((node) => {
        (node as HTMLElement).style.setProperty("--mobile-keyboard-inset", "0px");
      });
      await sheet.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(sheet).toHaveCount(0);
      await trigger.click();
      await expect(sheet.getByPlaceholder("Name this group")).toHaveValue("");
      await expect(sheet).toHaveAttribute("data-sheet-expanded", "false");
    });
  }

  test("create group preserves its submission and stays open while saving", async ({ page }) => {
    await preparePhoneMessages(page, { width: 390, height: 844 });
    let releaseResponse: () => void = () => {};
    const responseReady = new Promise<void>((resolve) => { releaseResponse = resolve; });
    await page.route("**/rora/main/messages/group", async (route) => {
      await responseReady;
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ threadId: "phone-group-created" }) });
    });
    await page.getByRole("button", { name: "Create a group chat" }).click();
    const sheet = page.locator(".main-group-create-sheet");
    const create = sheet.getByRole("button", { name: "Create group", exact: true });
    await expect(create).toBeDisabled();
    await sheet.getByPlaceholder("Name this group").fill("Friends at Rora");
    await sheet.getByPlaceholder("What's this group for?").fill("Weekend plans");
    await sheet.locator(".main-group-picker-row").first().click();
    await expect(create).toBeEnabled();
    const requestPromise = page.waitForRequest((request) => request.url().endsWith("/rora/main/messages/group") && request.method() === "POST");
    await create.click();
    const request = await requestPromise;
    expect(request.headers()["content-type"]).toContain("multipart/form-data");
    expect(request.postData()).toContain("Friends at Rora");
    expect(request.postData()).toContain("Weekend plans");
    expect(request.postData()).toContain('name="participantUserIds"');
    await expect(sheet.getByRole("button", { name: "Creating…" })).toBeDisabled();
    await expect(sheet.getByRole("button", { name: "Close", exact: true })).toBeDisabled();
    const handle = sheet.locator(".main-mobile-sheet-handle");
    await handle.dispatchEvent("touchstart", { touches: [{ identifier: 1, clientX: 180, clientY: 200 }] });
    await handle.dispatchEvent("touchmove", { touches: [{ identifier: 1, clientX: 180, clientY: 310 }] });
    await handle.dispatchEvent("touchend", { touches: [], changedTouches: [{ identifier: 1, clientX: 180, clientY: 310 }] });
    await expect(sheet).not.toHaveClass(/is-closing/);
    await expect(sheet).toBeVisible();
    releaseResponse();
    await expect(sheet).toHaveCount(0);
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
  });

  for (const width of [1024, 1440]) {
    test(`create group keeps its existing modal at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockAuthenticatedApi(page, { useDefaultTabletMessages: true });
      await page.goto("/main/messages");
      await waitForAppReady(page, ".main-messages-section");
      const expand = page.getByRole("button", { name: "Expand messages rail" });
      if (await expand.isVisible()) await expand.click();
      await page.getByRole("button", { name: "Create a group chat" }).click();
      const modal = page.getByRole("dialog", { name: "Create a group", exact: true });
      await expect(modal.getByPlaceholder("Name this group")).toBeVisible();
      await expect(page.locator(".main-group-create-sheet")).toHaveCount(0);
      await modal.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(modal).toHaveCount(0);
    });
  }

  test("group details and its actions use full-width swipeable sheets", async ({ page }) => {
    await preparePhoneGroupMessages(page);
    await page.locator(".main-thread-list .main-thread-row").first().click();
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
    await expect(page.locator(".main-conversation-menu-trigger")).toHaveCount(0);

    await page.locator(".main-messages-mobile-detail-btn").click();
    const detailSheet = page.locator(".main-messages-conversation-sheet");
    await expect(detailSheet).toBeVisible();
    const groupButton = detailSheet.getByRole("button", { name: "Group details" });
    await expect(groupButton).toBeVisible();
    const groupButtonBackground = await groupButton.evaluate((node) => getComputedStyle(node).backgroundColor);
    expect(groupButtonBackground).not.toBe("rgba(0, 0, 0, 0)");
    await groupButton.click();

    const groupSheet = page.locator(".main-group-action-sheet");
    await expect(groupSheet).toBeVisible();
    await expect(groupSheet.locator(".main-mobile-sheet-handle")).toBeVisible();
    const width = await groupSheet.evaluate((node) => node.getBoundingClientRect().width);
    expect(width).toBeGreaterThanOrEqual(389);

    await groupSheet.getByRole("button", { name: "Edit group details" }).click();
    await expect(groupSheet).toHaveClass(/is-view-edit/);
    await expect(groupSheet.getByRole("heading", { name: "Edit group" })).toBeVisible();

    const handle = groupSheet.locator(".main-mobile-sheet-handle");
    await handle.dispatchEvent("touchstart", { touches: [{ identifier: 1, clientX: 195, clientY: 260 }] });
    await handle.dispatchEvent("touchmove", { touches: [{ identifier: 1, clientX: 195, clientY: 410 }] });
    await handle.dispatchEvent("touchend", { changedTouches: [{ identifier: 1, clientX: 195, clientY: 410 }] });
    await expect(groupSheet).toHaveCount(0);
  });

  test("profile detours restore the exact open message thread", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page, {
      useDefaultTabletMessages: true,
      usePinnedWorkbenchFixture: true,
    });
    await page.route("**/rora/main/pullUser", async (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ fUser: { id: 2002, username: "leahspikes", name: "leah spikes", canOpenProfile: true } }),
    }));
    await page.route("**/rora/main/profile/resolve/leahspikes", async (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ userId: 2002, canonicalUsername: "leahspikes", isPrivate: false }),
    }));
    await page.route("**/rora/main/profile/2002**", async (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        core: { userId: 2002, id: 2002, username: "leahspikes", name: "leah spikes", profileVisibility: "public" },
        banner: {},
        content: { items: [], hasMore: false, nextCursor: null },
        savedContent: { items: [], hasMore: false, nextCursor: null },
        verses: [],
        socialCounts: { followers: 0, following: 0, friends: 0 },
      }),
    }));

    await page.goto("/main/messages");
    await waitForAppReady(page, ".main-messages-section.is-phone-messages");
    await page.locator(".main-thread-list .main-thread-row").first().click();
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
    await page.locator(".main-chat-row-profile-link").first().click();
    await expect(page).toHaveURL(/\/profile\/leahspikes/);
    await page.getByRole("button", { name: "Back from profile" }).click();

    await expect(page).toHaveURL(/\/main\/messages/);
    await expect(page.locator(".main-messaging-core")).toHaveAttribute("data-phone-view", "thread");
    await expect(page.locator(".main-chat-head-profile-link")).toHaveText("leah spikes");
  });

  test("empty thread list is dock-safe on phone", async ({ page }) => {
    await preparePhoneMessages(page, { width: 360, height: 740 }, { withMessages: false });

    const emptyState = page.locator(".main-thread-list .main-empty-state");
    await expect(emptyState).toBeVisible();
    await expectNoHorizontalOverflow(page);

    const stateMetrics = await emptyState.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      const dock = document.querySelector(".main-mobile-dock")?.getBoundingClientRect();
      return {
        bottom: rect.bottom,
        dockTop: dock?.top || window.innerHeight,
      };
    });
    expect(stateMetrics.bottom).toBeLessThanOrEqual(stateMetrics.dockTop + 1);
  });
});
