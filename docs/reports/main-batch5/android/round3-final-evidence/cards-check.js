async (page) => {
 const results=[]; const check=(ok,label,value)=>{if(!ok)throw Error(label+': '+JSON.stringify(value));results.push({label,value});};
 for (const width of [360,390,900,1440]) {
  await page.setViewportSize({width,height:1000});
  await page.goto('http://127.0.0.1:5197/tests/fixtures/batch5-round3-cards.html');
  const phone=width<600;
  await page.locator('.main-verse-engagement').first().waitFor();
  if(phone) {
   const cards=page.locator('article.main-verses-mobile-card');
   const geometry=await cards.evaluateAll(cards=>cards.map(c=>{const a=c.querySelector('.main-verses-mobile-card-actions'),b=a.querySelector('button'),stats=a.querySelector('.main-verse-engagement'),r=c.getBoundingClientRect(),ar=a.getBoundingClientRect(),br=b.getBoundingClientRect(),sr=stats.getBoundingClientRect();return {height:r.height,gap:r.bottom-ar.bottom,button:br.width,vertical:Math.abs((br.top+br.bottom)-(sr.top+sr.bottom)),overlap:br.right>sr.left,desc:getComputedStyle(c.querySelector('.main-verses-mobile-card-copy span')).whiteSpace};}));
   check(geometry.every(r=>r.gap<=1.1&&Math.abs(r.height-264)<.1&&r.button===104&&!r.overlap&&r.vertical<1&&r.desc==='nowrap'),'Joined row geometry '+width,geometry);
   const card=cards.filter({hasText:'My Library'});
   check(await card.locator('strong').evaluate(e=>getComputedStyle(e).fontFamily)==='Georgia','compiled native title '+width);
   await card.getByRole('button',{name:'Open details for My Library'}).click();
   const dialog=page.getByRole('dialog');
   check(await dialog.locator('.main-verses-mobile-detail-desc').innerText()==='A world of stories with a long description that must stay on a single line without changing the card size or floating its bottom row','full description');
   check(await dialog.locator('.main-verses-mobile-detail-stats,.main-verses-mobile-card-status,.main-verses-mobile-detail-hero').count()===0,'detail contains no hero/info details');
   await page.keyboard.press('Escape'); await dialog.waitFor({state:'hidden'});
   await card.getByRole('button',{name:'6 comments, open Verse comments'}).click();
   check((await page.getByRole('dialog').innerText()).includes('My Library comments'),'comment title uses display name');
   check(await page.locator('.main-feed-verse-name').evaluate(e=>getComputedStyle(e).fontFamily)==='Georgia','comment native family');
   await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});
   const star=card.getByRole('button',{name:'Favourite verse',exact:true});
   await star.click();
   await page.getByText('Favourited',{exact:true}).waitFor();
   await page.waitForTimeout(450);
   check(await card.locator('.main-verses-mobile-favourite svg').evaluate(e=>getComputedStyle(e).fill)==='rgb(245, 197, 66)','favourite turns yellow');
   await page.waitForTimeout(2400);
   const toastCount=await page.evaluate(()=>window.calls.filter(x=>x.url==='/rora/main/verses/favourite').length);
   await card.getByRole('button',{name:'Unfavourite verse',exact:true}).click();await page.waitForTimeout(450);
   check(await page.getByText('Favourited',{exact:true}).count()===0,'unfavourite no toast');
   check(await page.evaluate(()=>window.calls.filter(x=>x.url==='/rora/main/verses/favourite').length)===toastCount+1,'one favourite operation per click');
   await card.getByRole('button',{name:'Like Verse, 2 likes'}).click();await page.waitForTimeout(450);
   check(await card.getByRole('button',{name:'Unlike Verse, 3 likes'}).evaluate(e=>getComputedStyle(e).color)==='rgb(255, 36, 0)','scarlet heart');
   const tech=cards.filter({hasText:'Tech Verse'}).getByRole('button',{name:'Enter',exact:true});
   const box=await tech.boundingBox();await tech.scrollIntoViewIfNeeded();const moved=await tech.boundingBox();await page.mouse.click(moved.x+moved.width/2,moved.y+moved.height/2);
   await page.getByText('This verse is in development. Coming soon.',{exact:true}).waitFor();check(true,'grey Enter remains tappable and refuses');
   await page.getByRole('tab',{name:'Library',exact:true}).click();
  } else { await page.evaluate(()=>window.fixtureBrowse(true)); }
  const selector=phone?'article.main-verses-mobile-card':'.main-verse-library-card';
  const member=page.locator(selector).filter({hasText:'My Library'}).first();
  const other=page.locator(selector).filter({hasText:'Other Reader'}).first();
  await other.waitFor();
  check(await member.getByRole('button',{name:'Enter',exact:true}).count()===1,'Library member Enter '+width);
  check(await other.getByRole('button',{name:'Preview',exact:true}).count()===1,'Library nonmember Preview '+width);
  check((await other.innerText()).includes('No description yet'),'empty description '+width);
  if(phone){
   const rows=await page.locator(selector).evaluateAll(cs=>cs.map(c=>({height:c.getBoundingClientRect().height,gap:c.getBoundingClientRect().bottom-c.querySelector('.main-verses-mobile-card-actions').getBoundingClientRect().bottom})));
   check(rows.every(r=>Math.abs(r.height-264)<.1&&r.gap<=1.1),'Library uniform bottom rows '+width,rows);
   check(await other.locator('.main-verses-mobile-favourite').count()===0,'nonmember has no star');
   check(await page.getByRole('button',{name:/More actions for/}).count()===0,'no redundant ellipsis');
   await page.getByRole('tab',{name:'Owned',exact:true}).click();
   check(await page.locator('article.main-verses-mobile-card').getByRole('button',{name:'Enter',exact:true}).count()===1,'Owned member Enter');
   await page.screenshot({path:'output/playwright/b5r3-owned-'+width+'.png'});
  }
  check((await page.locator('body').innerText()).includes('✨')===false,'no Aesthetic sparkles '+width);
 }
 return {pass:true,results};
}


