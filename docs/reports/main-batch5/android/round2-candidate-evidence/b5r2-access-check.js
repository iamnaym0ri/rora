async (page) => {
 const results=[];const check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
 await page.setViewportSize({width:390,height:844});
 await page.goto('http://127.0.0.1:5194/tests/fixtures/batch5-round2-engagement.html');
 await page.locator('#hub').click();
 await page.getByRole('button',{name:'Share Verse, 4 shares',exact:true}).first().click();
 await page.getByRole('button',{name:'Copy link',exact:true}).click();
 await page.waitForFunction(()=>window.stats.shareCount===5);
 check(await page.evaluate(()=>window.calls.filter(call=>call.url==='/rora/main/feed/share/external').length)===1,'one Copy tap counts once');
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Share Verse, 5 shares',exact:true}).first().waitFor();
 await page.locator('#profile').click();await page.getByRole('button',{name:'Share Verse, 5 shares',exact:true}).waitFor();check(true,'external tap refreshes card and profile counts');
 for(const access of ['read_only','counts_only']) {
   await page.evaluate(access=>window.commentAccess=access,access);
   await page.locator('#hub').click();await page.locator('.main-verse-engagement button').nth(1).click();
   const sheet=page.locator('.main-comments-sheet');await sheet.waitFor();
   if(access==='read_only') {await sheet.getByText('Fixture comment 1',{exact:true}).waitFor();check(await sheet.locator('textarea').count()===0,'public nonmember can read but cannot compose');}
   else {await sheet.getByText('6 comments',{exact:true}).waitFor();check(await sheet.getByText('Fixture comment 1',{exact:true}).count()===0,'counts-only projection shows count without content');check(await sheet.locator('textarea').count()===0,'counts-only cannot compose');}
   await page.keyboard.press('Escape');
 }
 await page.locator('#settings').click();await page.evaluate(()=>window.failSetting=true);
 await page.locator('#profile-setting input').click();
 await page.waitForFunction(()=>window.calls.some(call=>call.method==='patch'));
 await page.waitForFunction(()=>!document.querySelector('#profile-setting input').checked&&!document.querySelector('#profile-setting input').disabled);
 check(await page.evaluate(()=>window.settings.commentsMembersOnly===false),'failed settings write rereads server value');
 await page.locator('#empty-inbox').click();
 await page.getByRole('button',{name:'Load more',exact:true}).click();
 check(await page.evaluate(()=>window.loadedMore)===1,'empty inbox page retains actionable continuation');
 return {pass:true,results};
}