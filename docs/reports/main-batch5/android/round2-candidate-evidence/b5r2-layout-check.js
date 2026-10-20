async (page) => {
 const results=[];const check=(ok,label,value)=>{if(!ok)throw Error(label+': '+JSON.stringify(value));results.push({label,value});};
 const cdp=await page.context().newCDPSession(page);
 for(const width of [390,900,1440]) {
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:width===900});
  await page.setViewportSize({width,height:1000});
  await page.goto('http://127.0.0.1:5194/tests/fixtures/batch5-round2-engagement.html');
  await page.locator('#hub').click();
  await page.locator('.main-verse-engagement').first().waitFor();
  check(await page.locator('.main-verse-engagement button').count()>=3,'Joined has three actions '+width);
  await page.getByRole(width===390?'tab':'button',{name:width===390?'Owned':'My Verses',exact:true}).click();
  await page.getByRole('button',{name:'Share Verse, 4 shares',exact:true}).first().waitFor();
  check(true,'Owned has engagement '+width);
  if(width===390) await page.getByRole('tab',{name:'Library',exact:true}).click();
  else await page.evaluate(()=>window.fixtureBrowse(true));
  await page.getByText('Other Reader',{exact:true}).first().waitFor();
  const card=page.locator(width===390?'.main-verses-mobile-card':'.main-verse-library-card').filter({hasText:'Other Reader'}).first();
  check(await card.getByRole('button',{name:'Preview',exact:true}).count()===1,'nonmember Preview '+width);
  check(await card.locator('.main-verse-engagement button').count()===3,'Library actions '+width);
  if(width===390)check(await card.locator('.main-verses-mobile-favourite').count()===0,'no favourite before joining');
  const joined=page.locator(width===390?'.main-verses-mobile-card':'.main-verse-library-card').filter({hasText:'Fixture Reader'}).first();
  check(await joined.getByRole('button',{name:'Enter',exact:true}).count()===1,'joined Enter '+width);
  await card.locator('.main-verse-engagement button').nth(1).click();
  await page.getByRole('dialog').last().waitFor();check(true,'Library comments overlay '+width);
  await page.keyboard.press('Escape');
  await page.screenshot({path:'output/playwright/b5r2-library-'+width+'.png'});
 }
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 return {pass:true,results};
}