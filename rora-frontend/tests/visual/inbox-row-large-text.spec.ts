import { expect, test, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { mockAuthenticatedApi } from "./helpers";

test.use({ isMobile: true, hasTouch: true });

// Synthetic v2 rows following main-inbox-v2-contract-2026-10-05.md and the
// event registry. Explicit actionable status is required for invite actions.
const common = {
  actor_id: 1101, actor_username: "layout_peer", actor_display_name: "Layout Peer",
  actor_pfp: null, source_domain: "main", created_at: "2026-10-10T12:00:00Z",
  user_id: 1001, body_preview: null, resolved_message: null, acknowledged: false,
};
const fixtures = [
  { name: "mention", actions: ["read", "dismiss"], row: {
    ...common, id: "event:900001", eventId: 900001, itemKind: "event", activityId: "900001",
    event_type: "mention", status: "unread", bucket: "mentions",
    message: "@layout_peer mentioned you in a Verse.", target_type: "verse_post", target_id: "9001",
    nav_target: { route: "profile_verse", userId: 1101, verseId: 9001 }, action_payload: {},
  } },
  { name: "conversation", actions: ["read", "dismiss"], row: {
    ...common, id: "dm:9002", itemKind: "conversation", activityId: "900002",
    event_type: "direct_message_received", status: "unread", bucket: "social",
    conversation: { id: "9002", kind: "dm", title: "@layout_peer", avatar: null },
    unreadCount: 3, countLabel: "3", identityState: "available",
    senderSummary: { senders: [], senderCount: 1 },
    message: "@layout_peer · 3 new messages", nav_target: { route: "messages", threadId: "9002" },
  } },
  { name: "invite", actions: ["accept", "decline", "dismiss"], row: {
    ...common, id: "event:900003", eventId: 900003, itemKind: "event", activityId: "900003",
    event_type: "verse_invite_received", status: "actionable", bucket: "requests",
    message: "@layout_peer invited you to Studio.", target_type: "verse", target_id: "9003",
    nav_target: { route: "verse_invite", token: "LOCAL_FIXTURE_TOKEN", verseId: 9003 },
    action_payload: { token: "LOCAL_FIXTURE_TOKEN", actions: ["accept", "decline"], verseId: 9003,
      inviterId: 1101, verseName: "Studio", verseSlug: "local-studio", verseTagline: "A quiet room." },
  } },
];

async function mount(page: Page, row: object, mobileMode = true) {
  await page.evaluate(async ({ row, mobileMode }) => {
    const fixture = await import(/* @vite-ignore */ "/tests/visual/fixtures/inboxRowFixture.jsx");
    fixture.mountInboxRowFixture(row, mobileMode);
  }, { row, mobileMode });
  await expect(page.locator(".main-inbox-row")).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400); // Existing sheet transition is 340ms.
  // Only vertical list positioning. Never reveal horizontal overflow by focus.
  await page.locator(".main-inbox-list").evaluate(el => { el.scrollTop = el.scrollHeight; });
}

for (const width of [384, 1280]) {
  test(`row and nested controls retain keyboard ownership at ${width}px`, async ({ page }) => {
    const mobileMode = width < 600;
    await page.setViewportSize({width,height:832});
    await page.route("**/*", route => new URL(route.request().url()).origin === new URL(test.info().project.use.baseURL!).origin ? route.continue() : route.abort());
    await page.routeWebSocket(/.*/, socket => socket.close());
    await mockAuthenticatedApi(page);
    await page.goto("/main/verses");
    await expect(page.locator(".main-shell-root")).toBeVisible();
    await page.evaluate(scale => { document.documentElement.style.webkitTextSizeAdjust = `${scale*100}%`; }, mobileMode ? 1.5 : 1);
    const observations=[];
    for(const fixture of fixtures) {
      for(const key of ["Enter", "Space"]) {
        await mount(page,fixture.row,mobileMode);
        // These reachability checks still precede focus/Tab navigation.
        const geometry=await measure(page);
        expect(geometry.buttons.every(b=>b.hit && b.inside)).toBe(true);
        await page.locator("#main-inbox-tab-all").focus();
        let activated=0;
        for(let step=0;step<15 && activated<fixture.actions.length;step++) {
          await page.keyboard.press("Tab");
          if(await page.evaluate(() => !!document.activeElement?.closest(".main-inbox-row-actions"))) {
            await page.keyboard.press(key); activated++;
            await page.waitForTimeout(300);
          }
        }
        const calls=await page.evaluate(() => [...(window as any).__inboxRowProbe.calls]);
        observations.push({fixture:fixture.name,key,activated,calls});
        expect(calls).toEqual(fixture.actions);
      }
    }
    await mount(page,fixtures[0].row,mobileMode);
    await page.locator("#main-inbox-tab-all").focus();
    // Desktop keeps Mark all read in the toolbar, before the row in Tab order.
    for(let step=0;step<6;step++) {
      await page.keyboard.press("Tab");
      if(await page.locator(".main-inbox-row").evaluate(el => el===document.activeElement)) break;
    }
    await expect(page.locator(".main-inbox-row")).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
    expect(await page.evaluate(() => (window as any).__inboxRowProbe.calls)).toEqual(["open","open"]);
    await page.getByRole("button",{name:"Select items",exact:true}).click();
    await page.locator(".main-inbox-row").focus();
    await page.keyboard.press("Space");
    await expect(page.locator(".main-inbox-row")).toHaveClass(/is-selected/);
    await page.keyboard.press("Enter");
    await expect(page.locator(".main-inbox-row")).not.toHaveClass(/is-selected/);
    const output=test.info().outputPath("keyboard-ownership.json");
    await writeFile(output,JSON.stringify({width,mobileMode,observations,rowOpenAndSelection:"PASS"},null,2));
    await test.info().attach("keyboard-ownership",{path:output,contentType:"application/json"});
  });
}

async function measure(page: Page) {
  return page.locator(".main-inbox-row").evaluate(row => {
    const rect = (el: Element) => el.getBoundingClientRect().toJSON();
    const textRects = (el: Element) => {
      const range = document.createRange(); range.selectNodeContents(el);
      return [...range.getClientRects()].map(r => r.toJSON());
    };
    const overlaps = (a: DOMRect, b: DOMRect) => Math.min(a.right,b.right)-Math.max(a.left,b.left)>1
      && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
    const body = row.querySelector(".main-inbox-row-body")!.getBoundingClientRect();
    const metadata = [...row.querySelectorAll(".main-inbox-row-meta span")].filter(el => el.textContent).map(el => ({
      label: el.textContent, rect: rect(el), text: textRects(el),
    }));
    const buttons = [...row.querySelectorAll<HTMLButtonElement>(".main-inbox-row-actions button")].map(el => {
      const r = el.getBoundingClientRect();
      return { label: el.getAttribute("aria-label") || el.textContent!.trim(), rect: r.toJSON(), text: textRects(el),
        center: {x:r.x+r.width/2,y:r.y+r.height/2},
        hit: [0.25,0.5,0.75].every(x => [0.25,0.5,0.75].every(y => el.contains(document.elementFromPoint(r.x+r.width*x,r.y+r.height*y)))),
        inside: r.left>=body.left-1 && r.right<=body.right+1,
      };
    });
    return { body: body.toJSON(), metadata, buttons,
      textOutside: metadata.filter(m => m.text.some(r => r.left<body.left-1 || r.right>body.right+1)).map(m=>m.label),
      collisions: metadata.flatMap(m => buttons.filter(b => m.text.some(r => overlaps(r,b.rect))).map(b=>`${m.label} / ${b.label}`)),
      footer: rect(row.querySelector(".main-inbox-row-footer")!),
      listScrollLeft: row.closest(".main-inbox-list")!.scrollLeft,
    };
  });
}

for (const [width, scale] of [[384,1],[384,1.5],[320,2],[412,1.5]]) {
  test(`inbox row readability and actions at ${width}px / text ${scale}`, async ({ page }) => {
    await page.setViewportSize({width,height:832});
    await page.route("**/*", route => new URL(route.request().url()).origin === new URL(test.info().project.use.baseURL!).origin ? route.continue() : route.abort());
    await page.routeWebSocket(/.*/, socket => socket.close());
    await mockAuthenticatedApi(page);
    await page.goto("/main/verses");
    await expect(page.locator(".main-shell-root.is-phone")).toBeVisible();
    const results = [];
    for (const fixture of fixtures) {
      await mount(page, fixture.row);
      await page.evaluate(() => { document.documentElement.style.webkitTextSizeAdjust = "100%"; });
      const baselineHeight = await page.locator(".main-inbox-row-meta span").first().evaluate(el => {
        const range=document.createRange();range.selectNodeContents(el);return range.getBoundingClientRect().height;
      });
      await page.evaluate(scale => { document.documentElement.style.webkitTextSizeAdjust = `${scale*100}%`; }, scale);
      if (scale>1) await expect(page.locator("html")).toHaveAttribute("data-rora-text-scale",String(scale));
      await page.waitForTimeout(400);
      await page.locator(".main-inbox-list").evaluate(el => { el.scrollTop = el.scrollHeight; });
      const actualHeight = await page.locator(".main-inbox-row-meta span").first().evaluate(el => {
        const range=document.createRange();range.selectNodeContents(el);return range.getBoundingClientRect().height;
      });
      const geometry=await measure(page);
      await page.screenshot({path:test.info().outputPath(`${fixture.name}.png`)});
      // Ordinary coordinate clicks, no locator click/focus auto-scrolling.
      for (const button of geometry.buttons) await page.mouse.click(button.center.x,button.center.y);
      // The real overlay acknowledges dismissal after its 220ms exit animation.
      // Its refused local callback then restores the row; don't mix that delayed
      // callback or disabled phase with the keyboard measurement.
      await page.waitForTimeout(300);
      await expect(page.locator(".main-inbox-row")).not.toHaveClass(/is-dismissing/);
      const pointer=await page.evaluate(() => [...(window as any).__inboxRowProbe.calls]);
      await page.evaluate(() => { (window as any).__inboxRowProbe.calls.length=0; });
      // Enter the tab sequence at the already-visible selected filter; then use
      // real Tab navigation through the row, peer and footer controls.
      await page.locator("#main-inbox-tab-all").focus();
      let activated=0;
      for(let step=0;step<15 && activated<fixture.actions.length;step++) {
        await page.keyboard.press("Tab");
        if(await page.evaluate(() => !!document.activeElement?.closest(".main-inbox-row-actions"))) {
          await page.keyboard.press("Enter"); activated++;
          await page.waitForTimeout(300);
        }
      }
      const keyboard=await page.evaluate(() => [...(window as any).__inboxRowProbe.calls]);
      results.push({name:fixture.name,expectedActions:fixture.actions,baselineHeight,actualHeight,geometry,pointer,keyboard,activated});
    }
    const output=test.info().outputPath("measurements.json");
    await writeFile(output,JSON.stringify({width,scale,model:"browser text-size-adjust; not physical device evidence",results},null,2));
    await test.info().attach("measurements",{path:output,contentType:"application/json"});
    for(const r of results) {
      expect.soft(r.actualHeight,`${r.name} enlarged glyphs`).toBeGreaterThanOrEqual(r.baselineHeight*(scale-0.1));
      expect.soft(r.geometry.collisions,`${r.name} text/action overlap`).toEqual([]);
      expect.soft(r.geometry.textOutside,`${r.name} text clipped`).toEqual([]);
      expect.soft(r.geometry.buttons.every(b=>b.hit && b.inside),`${r.name} ordinary hit targets`).toBe(true);
      expect.soft(r.geometry.listScrollLeft).toBe(0);
      expect.soft(r.pointer,`${r.name} pointer intent`).toEqual(r.expectedActions);
      expect.soft(r.keyboard,`${r.name} keyboard intent`).toEqual(r.expectedActions);
    }
  });
}
