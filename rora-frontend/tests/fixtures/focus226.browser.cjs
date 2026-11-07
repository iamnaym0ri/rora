async page => {
  const origin = page.url().includes('5257') ? 'http://127.0.0.1:5257' : 'http://127.0.0.1:5253';
  const results=[], errors=[], external=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.route('**/*', r=>{if(new URL(r.request().url()).origin===origin)return r.continue();external.push(r.request().url());return r.abort();});
  await page.addInitScript(()=>{
    window.focusLanding=true;
    addEventListener('DOMContentLoaded',()=>{
      const style=document.createElement('style');
      // The root deliberately has no safe-top variable, as on the recorded
      // iPhone. A displaced nested scrollport exercises viewport coordinates.
      style.textContent='.rora-verse-runtime {--verse-safe-top:47px!important} .verse-surface {transform:translateY(-74px)}';
      document.head.append(style);
    });
  });
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
  const check=(name,pass,detail)=>results.push({name,pass,detail});
  for(const width of [360,390,414]) for(const entry of ['cold','profile','nested']) {
    await page.setViewportSize({width,height:896});
    const path='/verse/fixture-grunge/feed'+(entry==='nested'?'/item?postId=9001':'?focusPostId=9001');
    if(entry==='profile') {
      await page.goto(origin+'/verse/fixture-grunge/profile');
      await page.waitForFunction(()=>window.focusFixture?.location.state?.verseId);
      await page.evaluate(p=>window.focusFixture.goto(p),path);
    }else await page.goto(origin+path);
    await page.locator('.v-postFocus').waitFor();
    await page.waitForFunction(()=>!location.search); await settle();
    const bounds=await page.locator('.v-postFocus').evaluate(n=>({top:n.getBoundingClientRect().top,
      rootInset:getComputedStyle(document.documentElement).getPropertyValue('--verse-safe-top'),
      closes:[...n.querySelectorAll('button[aria-label="Close post"]')].map(b=>{const r=b.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height,hit:b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})}));
    check(`safe header ${width} ${entry}`,bounds.top>=46&&bounds.top<100&&bounds.closes.length>0&&bounds.closes.every(b=>b.top>=47&&b.bottom<896&&b.height>=48&&b.hit),bounds);
    for(const supplied of [false,true,false]) {
      await page.evaluate(supplied=>window.focusFixture.goto('/verse/fixture-grunge/feed?focusPostId=9001',supplied?window.focusFixture.location.state:undefined),supplied);
      await page.waitForFunction(()=>!location.search); await settle();
      check(`repeat ${width} ${entry} state=${supplied}`,await page.locator('.v-postFocus').count()===1);
    }
    if(await page.locator('.v-postFocus').count()) {
      await page.evaluate(()=>window.focusFixture.back()); await settle();
      check(`internal Back ${width} ${entry}`,await page.locator('.v-postFocus').count()===0&&new URL(page.url()).pathname==='/verse/fixture-grunge/feed');
    }
  }
  await page.goto(origin+'/verse/fixture-grunge/feed?focusPostId=9001');
  await page.locator('.v-postFocus').waitFor(); await page.waitForFunction(()=>!location.search);
  await page.evaluate(()=>window.focusFixture.goto('/verse/fixture-grunge/feed?focusPostId=9002'));
  await page.waitForFunction(()=>!location.search); await settle();
  check('new target replaces old target',await page.evaluate(()=>window.focusFixture.location.state?.postFocus?.postId==='9002'));
  check('no writes except mocked entry',await page.evaluate(()=>window.focusFixture.fixture.calls.every(c=>c.method==='GET'||c.url.startsWith('/verses/enter/'))));
  check('no errors or external requests',!errors.length&&!external.length,{errors,external});
  return {results,passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass),proof:'fixture only; real components, mocked HTTP/insets; no native phone claim'};
}
