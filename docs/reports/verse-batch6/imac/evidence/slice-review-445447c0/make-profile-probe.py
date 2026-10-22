from pathlib import Path
p=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-d-445447/rora-frontend/tests/visual/verse-b6-channel-imac-profile.spec.ts')
p.write_text('''import {test,expect} from '@playwright/test';
import {mockB6Channel} from './verse-b6-channel.fixture';
import {readFileSync,writeFileSync} from 'node:fs';
const evidence='/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-445447c0/';
const fixtures=JSON.parse(readFileSync('tests/fixtures/verse-b6-device-data.json','utf8'));
test.use({browserName:'webkit',viewport:{width:414,height:896}});
test.beforeEach(async({page})=>page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort()));
for(const palette of ['foundry','porcelain'])test(`existing Hub profile ${palette}`,async({page})=>{
 const f=await mockB6Channel(page,'switchboard',palette);const v=fixtures.variants.find(x=>x.channelHub&&x.layout==='switchboard'&&x.slug.startsWith(palette));
 const profile=structuredClone(v.responses[`/verses/${v.id}/channel-hub/profile/9001`].data);profile.profile.verseId=f.id;
 const people=structuredClone(v.responses[`/verses/${v.id}/channel-hub/context/people?channelId=verse`].data);people.verseId=f.id;people.members.forEach(m=>m.profileIntent.target.verseId=f.id);
 await page.route('**/channel-hub/context/people**',r=>r.fulfill({status:200,json:people}));
 await page.route('**/channel-hub/profile/9001',r=>r.fulfill({status:200,json:profile}));
 const entry=Object.entries(v.responses).find(([k])=>k.includes('/verses/chat/messages?')&&!k.includes('older'));
 const messages=structuredClone(entry[1].data);messages.messages.forEach(m=>{m.sender.verse_id=f.id;});
 await page.route('**/verses/chat/messages**',r=>r.fulfill({status:200,json:messages}));
 await page.goto(`/verse/${f.slug}/messages`);await page.locator('.ch-phone-channel').nth(1).click();
 await page.getByRole('button',{name:'People',exact:true}).click();await page.locator('.sbw-context button').filter({hasText:'Fixture Curator'}).click();
 await expect(page.locator('.chp-panel')).toHaveAttribute('data-can-edit','true');
 await page.screenshot({path:evidence+'I-profile-'+palette+'-view.png'});
 await page.getByRole('button',{name:'Edit profile',exact:true}).click();
 await expect(page.locator('.chp-panel')).toHaveAttribute('data-editing','true');
 await page.screenshot({path:evidence+'I-profile-'+palette+'-edit.png'});
 const view=await page.locator('.chp-panel').evaluate(e=>({rect:e.getBoundingClientRect().toJSON(),text:e.textContent,background:getComputedStyle(e).backgroundColor,buttons:[...e.querySelectorAll('button')].map(b=>({text:b.textContent,rect:b.getBoundingClientRect().toJSON(),label:b.getAttribute('aria-label')}))}));
 writeFileSync(evidence+'I-profile-'+palette+'.json',JSON.stringify(view,null,2));
});''')
print(p)
