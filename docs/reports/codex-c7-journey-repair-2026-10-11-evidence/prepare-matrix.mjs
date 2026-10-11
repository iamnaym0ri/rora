import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('../../../rora-frontend/output/playwright/journey/',import.meta.url);
const fixture=readFileSync(new URL('install-fixture.js',root),'utf8');
const setup=fixture.slice(fixture.indexOf('{')+1,fixture.lastIndexOf('return {ready:true'));
for(const motion of ['no-preference','reduce']) for(const via of ['history','exit']) {
 const label=`${via}-${motion}`;
 const script=`async(page)=>{
${setup}
await page.emulateMedia({reducedMotion:${JSON.stringify(motion)}});
await page.getByRole('button',{name:'Look Into',exact:true}).click();
const row=page.locator('.main-look-into-row').first();
await row.click();
await row.locator('.main-look-into-target-menu button').filter({hasText:'titsikisimps4y0u'}).click();
await page.waitForSelector('.main-messaging-core[data-phone-view="thread"]');
await page.waitForFunction(()=>document.querySelectorAll('.main-chat-body article').length===45);
const capture=()=>page.evaluate(()=>{
 const b=document.querySelector('.main-chat-body'),top=b?.getBoundingClientRect().top;
 const first=b&&[...b.querySelectorAll('article.main-chat-row')].find(r=>r.getBoundingClientRect().bottom>top);
 return {route:location.pathname,query:location.search,idx:history.state?.idx,intent:history.state?.usr?.messageThreadReturn,
 phoneView:document.querySelector('.main-messaging-core')?.dataset.phoneView,rail:document.querySelector('.main-message-rail-tabs')?.dataset.activeTab,
 header:document.querySelector('.main-chat-head h3')?.textContent,verseTitle:document.querySelector('.av-phone-chat-detail__title')?.textContent,
 anchor:first?{id:first.textContent.match(/Journey message (\\d+)/)?.[1],offset:first.getBoundingClientRect().top-top}:null,
 selectedReplyTargets:[...document.querySelectorAll('.main-look-into-target-menu button.is-active > span:first-child')].map(el=>el.textContent),
 scrollTop:b?.scrollTop,requests:window.__journeyRequests||[]};
});
await page.locator('.main-chat-body').hover();await page.mouse.wheel(0,10000);
await page.waitForFunction(()=>{const b=document.querySelector('.main-chat-body');return b.scrollHeight-b.scrollTop-b.clientHeight<=2});
await page.waitForTimeout(250);await page.mouse.wheel(0,-1250);await page.waitForTimeout(350);
const before=await capture();
await page.getByRole('button',{name:'Enter Verse',exact:true}).click();
await page.waitForURL(/\\/verse\\/aesthetics\\/messages/);await page.waitForSelector('.av-phone-chat-detail');await page.waitForTimeout(200);
const destination=await capture();
let firstBack;
if(${JSON.stringify(via)}==='history') {
 await page.goBack();await page.waitForTimeout(250);firstBack=await capture();
 if(!page.url().includes('/main/messages'))await page.goBack();
} else {
 await page.getByRole('button',{name:'Back to Messages',exact:true}).click();
 await page.getByRole('button',{name:'Exit Aesthetic verse',exact:true}).click();
}
await page.waitForURL(/\\/main\\/messages/);await page.waitForTimeout(500);
const returned=await capture(),errors=[];
const sameAnchor=(a,b)=>a?.id===b?.id&&Math.abs(a?.offset-b?.offset)<=2;
if(before.scrollTop<300||Number(before.anchor?.id)<5)errors.push('older-reading precondition missing');
if(returned.phoneView!=='thread'||returned.header!==before.header||returned.rail!=='lookInto')errors.push('conversation lost');
if(!sameAnchor(before.anchor,returned.anchor))errors.push('reading position lost');
if(returned.intent?.replyTargetSubaccountId!=='9101')errors.push('selected reply target lost');
if(!returned.selectedReplyTargets.includes('titsikisimps4y0u')||returned.selectedReplyTargets.includes('Everyone'))errors.push('rendered reply target lost');
if(!destination.requests.some(r=>r.threadId==='look-aesthetic-1'))errors.push('destination thread unproven');
let growth=null,closed=null;
if(returned.phoneView==='thread') {
 await page.locator('.main-chat-body article').first().evaluate(el=>{el.style.minHeight='240px'});
 await page.waitForTimeout(200);growth=await capture();
 if(!sameAnchor(returned.anchor,growth.anchor))errors.push('late growth moved anchor');
 await page.getByRole('button',{name:'Back to conversations',exact:true}).click();await page.waitForTimeout(250);closed=await capture();
 if(closed.phoneView!=='list'||closed.rail!=='lookInto')errors.push('ordinary conversation Back regressed');
}
await page.screenshot({path:'output/playwright/journey/${label}.png'});
return {label:${JSON.stringify(label)},browser:await page.evaluate(()=>navigator.userAgent),before,destination,firstBack,returned,growth,closed,errors,pass:errors.length===0};
}`;
 writeFileSync(new URL(`${label}.cli.js`,root),script);
}
