from pathlib import Path
p=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-d-445447/rora-frontend/tests/visual/verse-b6-channel-imac-review.spec.ts')
p.write_text('''import { test, expect } from '@playwright/test';
import { mockB6Channel } from './verse-b6-channel.fixture';
import { readFileSync,writeFileSync } from 'node:fs';
const evidence='/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-445447c0/';
test.use({browserName:'webkit',viewport:{width:414,height:896}});
test.beforeEach(async({page})=>page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort()));
for(const palette of ['foundry','porcelain'])test(`review ${palette} icon contrast and enlarged composer`,async({page})=>{
 const f=await mockB6Channel(page,'switchboard',palette);await page.goto(`/verse/${f.slug}/messages`);await page.locator('.ch-phone-channel').nth(1).click();
 await page.evaluate(()=>document.documentElement.style.webkitTextSizeAdjust='200%');
 const composer=await page.locator('.sbw-composer-send').evaluate(e=>{const s=getComputedStyle(e);return{rect:e.getBoundingClientRect().toJSON(),width:innerWidth,padding:s.padding,fontSize:s.fontSize}});
 await page.screenshot({path:evidence+'I-'+palette+'-composer.png'});
 await page.getByRole('button',{name:'Choose a GIF',exact:true}).click();
 const icons=await page.evaluate(new Function(readFileSync(evidence+'icon-contrast.js','utf8')) as ()=>unknown);
 writeFileSync(evidence+'I-'+palette+'-control-probe.json',JSON.stringify({composer,icons},null,2));
 await page.screenshot({path:evidence+'I-'+palette+'-gif.png'});
 const close=(icons as any[]).find(e=>e.label==='Close GIF picker');
 expect.soft(close.ratio,'enabled Close icon vs configured surface').toBeGreaterThanOrEqual(3);
 expect.soft(composer.rect.right,'composer control inside viewport').toBeLessThanOrEqual(composer.width);
});
''')
print(p)
