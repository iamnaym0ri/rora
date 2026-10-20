async page => {
 const results=[], check=(ok,label,value)=>{if(!ok)throw Error(label+': '+JSON.stringify(value));results.push({label,value});};
 const url='http://127.0.0.1:5197/tests/fixtures/batch5-round3-overlays.html';
 const reset=async()=>{await page.goto(url);await page.locator('#profile').waitFor();};
 for(const width of [834,1440]) {
  await page.setViewportSize({width,height:1000});
  for (const type of ['profile','post','verse']) {
    await reset(); await page.locator('#'+type).click();
    if(type==='profile') await page.locator('input[type=search]').fill('fixture');
    const rows=page.locator('.main-share-sheet-friend'); await rows.nth(16).waitFor();
    check(await rows.nth(2).isDisabled() && (await rows.nth(2).innerText()).includes("Can't receive"),type+' refused recipient note');
    for (const i of [0,1,3,4,5,6,7,8,9,10]) await rows.nth(i).click();
    await rows.nth(11).click();
    check(await page.locator('.main-share-sheet-friend[aria-pressed=true]').count()===10,type+' recipient cap');
    check(await page.getByText('You can share with up to 10 people at a time',{exact:true}).count()>0,type+' exact cap refusal');
    await page.locator('.main-share-send-island button').click();
    await page.getByRole('button',{name:'Sent',exact:true}).waitFor();
    check(await page.evaluate(()=>window.calls.filter(c=>c.method==='post'&&c.url==='/rora/main/feed/share').length)===10,type+' ten isolated sends');
    await page.waitForTimeout(1500);
    check((await page.locator('.main-share-send-island button').innerText())==='Send',type+' Sent reverts');
  }
  for (const recipe of ['reader','showcase_wall','aesthetics','collection_atlas','discovery_loop']) {
    const snapshots=[];
    for (const origin of ['focus','member']) {
      await reset(); await page.evaluate(recipe=>window.setRecipe(recipe),recipe);
      await page.locator('#'+origin).click(); await page.locator('.main-feed-post-overlay-shell').waitFor();
      snapshots.push(await page.locator('.main-feed-post-overlay-shell').innerHTML());
      check(await page.locator('.main-shared-verse-dialog').count()===0,recipe+' '+origin+' no wrapper');
      if(recipe==='reader') {
        await page.locator('.main-feed-reader-overlay-footer button').filter({hasText:'Share'}).click();
        await page.locator('.main-share-recipient-search input').waitFor();
        const layers=await page.evaluate(()=>{const a=document.querySelector('.main-share-sheet-overlay'),b=document.querySelector('.main-feed-post-overlay-backdrop'),r=a.querySelector('.main-share-sheet-card').getBoundingClientRect();return{share:+getComputedStyle(a).zIndex,parent:+getComputedStyle(b).zIndex,top:a.contains(document.elementFromPoint(r.x+r.width/2,r.y+25))};});
        check(layers.share>layers.parent&&layers.top,origin+' child share above Reader',layers);
        await page.keyboard.press('Escape'); await page.waitForTimeout(320);
        check(await page.locator('.main-feed-post-overlay-shell').count()===1,origin+' child Escape keeps parent');
      }
      await page.locator('.main-feed-post-overlay-backdrop').click({position:{x:2,y:2}});
      await page.waitForTimeout(300);
      check(await page.locator('.main-feed-post-overlay-shell').count()===0,recipe+' '+origin+' outside closes');
    }
    check(snapshots[0]===snapshots[1],recipe+' exact same open renderer DOM');
  }
  for (const params of ['', '?media=1', '?media=1&recipe=showcase_wall']) {
    await page.goto('http://127.0.0.1:5197/tests/fixtures/batch5-round3-saved.html'+params);
    await page.getByRole('button',{name:'Open saved content: Fixture work',exact:true}).click();
    await page.locator('.main-feed-post-overlay-shell').waitFor();
    check(await page.locator('.main-shared-verse-dialog').count()===0,'actual Saved uses open view '+params);
    await page.locator('.main-feed-post-overlay-backdrop').click({position:{x:2,y:2}}); await page.waitForTimeout(300);
    check(await page.locator('.main-feed-post-overlay-shell').count()===0,'Saved outside closes '+params);
  }
  await reset(); await page.locator('#ordinary').click();
  await page.locator('.main-surface-modal-overlay').click({position:{x:2,y:2}});
  check(await page.locator('.main-surface-modal-overlay').count()===0,'ordinary centre outside closes');
  await page.locator('#ordinary').click(); await page.getByLabel('Unsaved text').fill('fixture unsaved');
  await page.locator('.main-surface-modal-overlay').click({position:{x:2,y:2}});
  check(await page.locator('.main-surface-modal-overlay').count()===1,'unsaved centre outside protected');
  await page.getByRole('button',{name:'Close modal',exact:true}).click();
  await page.locator('#delete').click(); await page.locator('.main-surface-modal-overlay').click({position:{x:2,y:2}});
  check(await page.locator('.main-surface-modal-overlay').count()===1,'destructive centre outside protected');

 }
 return {passed:results.length,results};
}
