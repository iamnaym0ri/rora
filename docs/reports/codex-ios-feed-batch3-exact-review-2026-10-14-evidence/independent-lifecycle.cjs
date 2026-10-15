async page => {
 const assert=(ok,why)=>{if(!ok)throw Error(why);};
 await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:4187'?r.continue():r.abort());
 await page.routeWebSocket('**/*',ws=>ws.close());
 await page.goto('http://127.0.0.1:4187/output/playwright/feed-batch3/index.html');
 await page.waitForFunction(()=>window.__fb3?.open);
 await page.evaluate(()=>{
  window.__fb3.rows=[{id:'1',text:'Authorized original excerpt',author:{displayName:'Native author'},canManage:false,createdAt:'2026-10-14T00:00:00Z'},
   {id:'2',parentId:'1',text:'Authorized child',author:{displayName:'Child'},canManage:false,createdAt:'2026-10-14T00:01:00Z'}];window.__fb3.open('reader');
 });
 const sheet=page.locator('.main-comments-sheet'), toggle=sheet.locator('.rora-replies-toggle');
 await toggle.click(); await sheet.getByText('Authorized child',{exact:true}).waitFor();
 await sheet.getByRole('button',{name:'Reply',exact:true}).click();
 await sheet.locator('.main-comments-input-row textarea').fill('Retained reply draft');
 await sheet.locator('.main-comments-reply-preview blockquote').waitFor();
 const refresh=async()=>page.evaluate(async()=>{
  const {serviceNotices}=await import('/src/api/serviceNoticeStore.js');
  const t=serviceNotices.begin({path:'/verses/20/reader/works/work-1/discussion',method:'get'});
  serviceNotices.fail(t,{notify:true,kind:'service'});await serviceNotices.retry(async()=>{});
 });
 await refresh();
 assert(await toggle.getAttribute('aria-expanded')==='true','Ordinary refresh discarded expansion choice');
 await toggle.click();await refresh();
 assert(await toggle.getAttribute('aria-expanded')==='false','Ordinary refresh discarded collapse choice');
 await page.evaluate(()=>{window.__fb3.rows[0]={...window.__fb3.rows[0],text:'Removed',_moderation:{moderationState:'removed',viewerVisibility:'removed_notice'}};});
 await refresh();
 assert(await sheet.locator('.main-comments-reply-preview blockquote').count()===0,'Removed reply target retains previous private excerpt');
 assert(await sheet.locator('.main-comments-input-row textarea').inputValue()==='Retained reply draft','Access change discarded reply draft');
 assert(await sheet.getByRole('button',{name:'Send discussion entry',exact:true}).isDisabled(),'Removed target allows new reply');
 assert(await page.evaluate(()=>window.__fb3.requests.every(r=>r.method==='get')),'Read refresh caused a mutation');
 await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});
 await page.evaluate(()=>window.__fb3.openShare());const card=page.locator('.main-share-sheet-card'), input=card.getByRole('searchbox');
 await card.locator('.main-share-recipient-list > button').first().waitFor();
 await page.evaluate(()=>{window.__fb3.queryHold='friend1';});await input.fill('friend1');
 await page.waitForFunction(()=>window.__fb3.releaseQuery);
 await page.evaluate(async()=>{(await import('/src/platform/sessionBoundary.js')).nativeSessionBoundary.reset(90002,{reason:'account_change'});window.__fb3.friends=[{userId:202,username:'second_account_friend'}];});
 await card.getByRole('button',{name:/second_account_friend/}).waitFor();
 await page.evaluate(()=>window.__fb3.releaseQuery());
 await page.waitForFunction(()=>!document.querySelector('.main-share-recipient-search input')?.value);
 assert((await card.locator('.main-share-recipient-list').innerText()).includes('second_account_friend'),'Prior-account response replaced new account recipients');
 assert(await card.locator('.main-share-recipient-list > button').count()===1,'Prior-account recipients leaked');
 await card.locator('.main-share-sheet-close').click();await card.waitFor({state:'detached'});
 await page.waitForFunction(()=>!document.querySelector('[inert]'));
 return {expandedAndCollapsedChoiceSurviveRead:true,removedExcerptWithheld:true,replyDraftPreserved:true,noMutation:true,priorAccountQueryRetired:true,cleanIsolation:true};
}
