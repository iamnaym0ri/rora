async (page) => {
 const results=[], errors=[];
 const check=(ok,label,value)=>{if(!ok)throw Error(label+': '+JSON.stringify(value));results.push({label,value});};
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>/^(http:\/\/127\.0\.0\.1:5194\/|data:|blob:)/.test(r.request().url())?r.continue():r.abort());
 const base='http://127.0.0.1:5194/tests/fixtures/batch5-release-fix.html';
 await page.setViewportSize({width:384,height:832});
 for(const android of [true,false]) {
  await page.goto(base+(android?'?android':''));
  await page.locator('#profile').click();
  const search=page.locator('.is-profile-picker input');await search.fill('a');
  await page.locator('.is-profile-picker .main-share-sheet-friend').first().waitFor();
  await page.evaluate(android=>{
    if(android)window.dispatchEvent(new CustomEvent('rora:keyboard',{detail:{cover:324}}));
    else {Object.defineProperty(visualViewport,'height',{configurable:true,value:508});visualViewport.dispatchEvent(new Event('resize'));}
  },android);
  await page.waitForFunction(()=>document.querySelector('.main-share-sheet-overlay').getBoundingClientRect().height===508);
  await page.waitForTimeout(350);
  const read=()=>page.evaluate(()=>{
    const list=document.querySelector('.is-profile-picker .main-share-sheet-friends'), input=document.querySelector('.is-profile-picker input'),send=document.querySelector('.main-share-send-island');
    const rows=[...document.querySelectorAll('.is-profile-picker .main-share-sheet-friend')];
    const body=document.querySelector('.main-share-sheet-body');
    return {input:input.getBoundingClientRect().toJSON(),send:send.getBoundingClientRect().toJSON(),list:list.getBoundingClientRect().toJSON(),rows:rows.map(r=>r.getBoundingClientRect().height),sheet:document.querySelector('.main-share-sheet-card').getBoundingClientRect().toJSON(),bodyScroll:body.scrollTop,remaining:body.scrollHeight-body.clientHeight-body.scrollTop};
  });
  const rect=await read();
  check(rect.send.bottom<=508&&rect.input.top>=24&&rect.remaining<2,`Visible search and Send ${android?'Android inset':'iOS viewport'}`,rect);
  check(Math.abs(rect.list.height-rect.rows[0]*3)<=2,'Exactly three rows',rect.list.height);
  const list=page.locator('.is-profile-picker .main-share-sheet-friends');await list.hover();await page.mouse.wheel(0,190);await page.waitForTimeout(200);
  const after=await read();check(Math.abs(rect.sheet.top-after.sheet.top)<1&&rect.bodyScroll===after.bodyScroll&&await list.evaluate(el=>el.scrollTop)>0,'Inner scrolling keeps sheet fixed');
  await search.evaluate(el=>el.blur());await page.waitForTimeout(80);
  check((await read()).send.bottom<=508,'Blur while keyboard remains keeps Send visible');
  await page.evaluate(android=>{if(android)window.dispatchEvent(new CustomEvent('rora:keyboard',{detail:{cover:0}}));else {delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'));}},android);
  await page.waitForFunction(()=>document.querySelector('.main-share-sheet-overlay').style.height==='');
  check(await page.locator('.main-share-sheet-overlay').evaluate(el=>el.getBoundingClientRect().height===832),'Keyboard hide restores sheet viewport');
  await page.keyboard.press('Escape');await page.locator('.main-share-sheet-overlay').waitFor({state:'detached'});
 }
 for(const family of ['reader','showcase_wall','aesthetics','channel_hub','collection_atlas','discovery_loop','tech']) {
  await page.goto(base);
  await page.locator("#member").waitFor();
  await page.evaluate(family=>{window.packet.verse.recipeKey=family;window.packet.verse.verseKey=family;},family);
  await page.locator('#member').click();
  const centre=page.getByRole('dialog',{name:'Shared post',exact:true});
  await centre.getByRole('button',{name:'Share',exact:true}).click();
  const sheet=page.locator('.main-share-sheet-overlay');await sheet.waitFor();await page.waitForTimeout(400);
  const stack=await sheet.evaluate(el=>{
    const card=el.querySelector('.main-share-sheet-card'),r=card.getBoundingClientRect();
    const hit=document.elementFromPoint(r.left+r.width/2,Math.max(r.top+60,r.bottom-120));
    return {top:el.contains(hit),centreInert:!!document.querySelector('.main-shared-verse-dialog').closest('[inert]'),focus:card.contains(document.activeElement)};
  });
  check(stack.top&&stack.centreInert&&stack.focus,'Share above centre: '+family,stack);
  await page.keyboard.press('Escape');await sheet.waitFor({state:'detached'});
  check(await centre.count()===1&&await centre.evaluate(el=>!el.closest('[inert]')),'Closing share restores centre: '+family);
  await centre.getByRole('button',{name:'Close post',exact:true}).click();await centre.waitFor({state:'detached'});
 }
 check(errors.length===0,'No runtime errors',errors);
 return {passed:results.length,results};
}
