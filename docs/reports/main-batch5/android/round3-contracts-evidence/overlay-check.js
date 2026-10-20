async page => {
  const results=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);results.push(label);};
  const start=async type=>{await page.goto('http://127.0.0.1:5197/tests/fixtures/batch5-round3-contracts.html?overlay='+type);
    await page.locator('#identity-fixture').waitFor();};
  await page.setViewportSize({width:1440,height:900});
  for(const type of ['delete','block']){
    await start(type);await page.locator('.rora-mod-overlay').waitFor();
    await page.mouse.click(4,4);await page.waitForTimeout(220);
    check(await page.locator('.rora-mod-overlay').count()===1,type+' requires button');
    check(await page.evaluate(()=>!window.fixture.calls.some(call=>call.method!=='get')),type+' no action');
  }
  for(const type of ['group','report']){
    await start(type);await page.locator('.rora-mod-overlay').waitFor();
    await page.mouse.click(4,4);await page.locator('#closed').waitFor();
    check(true,type+' blank outside closes');
    await start(type);await page.locator('.rora-mod-overlay textarea').first().fill('Unsaved fixture text');
    await page.mouse.click(4,4);await page.waitForTimeout(220);
    check(await page.locator('.rora-mod-overlay').count()===1,type+' unsaved outside ignored');
    check(await page.evaluate(()=>!window.fixture.calls.some(call=>call.method!=='get')),type+' no action');
  }
  await start('deep-link');await page.locator('.shared-post-deeplink-overlay').waitFor();
  await page.mouse.click(4,4);await page.locator('#closed').waitFor();
  check(true,'deep link prompt outside closes');
  return {passed:results.length,results};
}
