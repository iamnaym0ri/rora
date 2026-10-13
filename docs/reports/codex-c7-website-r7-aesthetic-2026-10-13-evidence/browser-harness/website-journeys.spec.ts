import { test, expect } from './guard';
import { mockAuthenticatedApi, waitForAppReady } from '../../tests/visual/helpers';
import { mockAestheticLargeScreen } from '../../tests/visual/aestheticLargeScreenMock';
import { mockAestheticPhonePhase7 } from '../../tests/visual/aestheticPhonePhase7Mock';
import path from 'node:path';
const output = path.resolve('../docs/reports/codex-c7-website-r7-aesthetic-2026-10-13-evidence');
for (const viewport of [{width:1440,height:900},{width:820,height:1180},{width:390,height:844}]) {
  test(`website Main and Aesthetic route isolation ${viewport.width}`, async ({browser}) => {
    const context = await browser.newContext({viewport, hasTouch:viewport.width<1000, isMobile:viewport.width<1000, deviceScaleFactor:1});
    const page = await context.newPage();
    await mockAuthenticatedApi(page);
    await page.goto('/main/verses');
    await waitForAppReady(page,'.main-shell-root');
    await expect(page.locator('[data-aesthetic-large]')).toHaveCount(0);
    await page.screenshot({path:path.join(output,`main-${viewport.width}.png`),animations:'disabled'});
    await page.goto('/main/messages');
    await waitForAppReady(page,'.main-shell-root');
    if (await page.getByRole('button',{name:'Expand messages rail',exact:true}).isVisible()) await page.getByRole('button',{name:'Expand messages rail',exact:true}).click();
    await expect(page.getByRole('button',{name:'Look Into',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Look Into',exact:true}).click();
    await expect(page.locator('[data-aesthetic-large]')).toHaveCount(0);
    if (viewport.width<600) await mockAestheticPhonePhase7(page);
    else await mockAestheticLargeScreen(page);
    await page.goto('/verse/aesthetics/feed');
    await waitForAppReady(page,'.rora-verse-runtime');
    if (viewport.width<600) await expect(page.locator('[data-aesthetic-large]')).toHaveCount(0);
    else await expect(page.locator('.rora-verse-runtime')).toHaveAttribute('data-aesthetic-large',viewport.width<1000?'tablet':'desktop');
    await page.screenshot({path:path.join(output,`aesthetic-${viewport.width}.png`),animations:'disabled'});
    await mockAuthenticatedApi(page);
    await page.goto('/main/verses');
    await waitForAppReady(page,'.main-shell-root');
    await expect(page.locator('[data-aesthetic-large]')).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
    await context.close();
  });
}
