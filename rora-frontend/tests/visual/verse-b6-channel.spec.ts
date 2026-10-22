import { test, expect } from '@playwright/test';
import { mockB6Channel, hubLayouts } from './verse-b6-channel.fixture';
for (const layout of hubLayouts) for (const preset of ['foundry','porcelain']) for (const scale of [1,2]) {
  test(`${layout} ${preset} ${scale*100}% room, conversation, Back and containment`,async({page},info)=>{
    const fixture=await mockB6Channel(page,layout,preset);
    await page.goto(`/verse/${fixture.slug}/messages`);
    const root=page.locator('.ch-phone');
    await expect(root).toHaveAttribute('data-phone-layout',layout);
    await expect(root.locator('.ch-phone-channel').first()).toBeVisible();
    await page.evaluate(scale=>{document.documentElement.style.setProperty('-webkit-text-size-adjust',`${scale*100}%`);document.documentElement.style.setProperty('text-size-adjust',`${scale*100}%`);},scale);
    const bounds=()=>root.evaluate(el=>{ const r=el.getBoundingClientRect(); return [...el.querySelectorAll('button,h1,h2,input')].filter(n=>n.getClientRects().length&&!n.closest('[inert]')&&!n.closest('.ch-phone-room-tabs,.ch-phone-context-nav')).map(n=>({text:n.textContent?.slice(0,50),left:n.getBoundingClientRect().left,right:n.getBoundingClientRect().right,rootLeft:r.left,rootRight:r.right}));});
    for(const row of await bounds()){ expect(row.left,JSON.stringify(row)).toBeGreaterThanOrEqual(row.rootLeft-1);expect(row.right,JSON.stringify(row)).toBeLessThanOrEqual(row.rootRight+1); }
    await page.screenshot({path:info.outputPath('floor.png')});
    const floor=root.locator('.ch-phone-floor');
    await floor.evaluate(el=>el.scrollTop=140);
    const before=await floor.evaluate(el=>el.scrollTop);
    await root.locator('.ch-phone-channel').nth(1).click();
    await expect(root).toHaveAttribute('data-phone-view','channel');
    await expect(root.locator('.sbw-msg-text').first()).toBeVisible();
    await page.screenshot({path:info.outputPath('conversation.png')});
    await root.evaluate(el=>(el as HTMLElement).style.setProperty('--mobile-visible-height','474px'));
    const send=await root.locator('.sbw-composer-send').boundingBox();
    expect(send!.y+send!.height).toBeLessThanOrEqual(474);
    await root.evaluate(el=>(el as HTMLElement).style.removeProperty('--mobile-visible-height'));
    await root.locator('.ch-phone-chrome button').first().click();
    await expect(root).toHaveAttribute('data-phone-view','floor');
    await expect.poll(()=>floor.evaluate(el=>el.scrollTop)).toBeCloseTo(before,0);
    await root.getByRole('button',{name:'Search channels',exact:true}).click();
    await root.getByRole('textbox',{name:'Search loaded channels'}).fill('no matching channel');
    await expect(root.getByText('No matching channels in the loaded rooms.')).toBeVisible();
    await expect(page.locator('.rora-cmd-launcher:visible')).toHaveCount(0);
  });
}
for (const layout of hubLayouts) {
  test(`${layout} native dismissal keeps a later channel's Floor position`, async ({page}) => {
    const fixture=await mockB6Channel(page,layout,'foundry');
    await page.goto(`/verse/${fixture.slug}/messages`);
    const root=page.locator('.ch-phone');
    const target=root.locator('.ch-phone-channel').last();
    await root.locator('.ch-phone-floor').evaluate(el=>el.scrollTop=el.scrollHeight);
    await target.scrollIntoViewIfNeeded();
    const before=await root.locator('.ch-phone-floor').evaluate(el=>el.scrollTop);
    expect(before).toBeGreaterThan(100);
    await target.click();
    await root.locator('.sbw-composer-input').focus();
    // Invoke the same dismiss owner as Android Back without clicking a header
    // (a header click retains focus and hid the recovery-scroll regression).
    await page.evaluate(async()=>{const path='/src/platform/backStack.js';const {dismissNativeTop}=await import(path);dismissNativeTop();});
    await expect(root).toHaveAttribute('data-phone-view','floor');
    await expect.poll(()=>root.locator('.ch-phone-floor').evaluate(el=>el.scrollTop)).toBeCloseTo(before,0);
    await expect(root.locator('.ch-phone-floor')).toBeFocused();
  });
}
