async page => {
  const results = [];
  const check = (ok, label, detail) => { if (!ok) throw Error(label + ': ' + JSON.stringify(detail)); results.push({label,detail}); };
  const base = 'http://127.0.0.1:5197/tests/fixtures/';
  for (const width of [390,834,1440]) {
    await page.setViewportSize({width,height:844});
    for (const [state,label] of [['in_development','Join'],['locked','Join'],['requestable','Request to join'],['requested','Request sent']]) {
      await page.goto(base+'batch5-round3-contracts.html?catalog=1&status-down=1&state='+state);
      await page.locator('.main-myverses-overlayEnterBtn').first().waitFor();
      check(await page.locator('.main-myverses-overlayEnterBtn').first().textContent() === label, width+' catalog '+state+' seeded label');
      check(await page.locator('.main-myverses-showcaseStatsBlock').count()===0,width+' catalog no fabricated stats');
      check(await page.locator('.main-verse-preview-productCard').count()===0,width+' catalog no fabricated product');
      check(await page.locator('.main-verse-preview-railNav').count()===0,width+' catalog no product nav');
      if (state==='locked'||state==='in_development') {
        await page.locator('.main-myverses-overlayEnterBtn').first().evaluate(e=>e.click());
        await page.getByText(state==='locked'?'This verse is locked':'This verse is in development. Coming soon.',{exact:true}).waitFor();
        check(await page.evaluate(()=>window.fixture.calls.every(call=>call.method==='get')),width+' catalog refusal read only');
      }
      const details = page.getByRole('button',{name:'Show verse details',exact:true});
      if (await details.isVisible()) { await details.click(); await page.waitForTimeout(400); }
      const description = page.locator('.main-myverses-showcaseDescription').filter({hasText:'The authoritative owner description.'});
      check(await description.first().isVisible(),width+' catalog owner description');
      check(await page.locator('.main-verse-preview-productCard').count()===0,width+' details no product');
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(base+'batch5-round3-overlays.html');
  await page.locator('#ordinary').click();
  await page.waitForTimeout(450);
  const surface = page.locator('.main-surface-modal-card');
  const before = await surface.boundingBox();
  check(await surface.evaluate(e=>e.parentElement.parentElement.classList.contains('main-shell-root')),'surface escapes transformed ancestor');
  await page.getByLabel('Unsaved text').focus();
  await page.evaluate(()=>{
    Object.defineProperty(window.visualViewport,'height',{configurable:true,get:()=>480});
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.waitForTimeout(150);
  const during = await surface.boundingBox();
  const field = await page.getByLabel('Unsaved text').boundingBox();
  check(Math.abs(before.y-during.y)<1&&Math.abs(before.height-during.height)<1,'generic sheet fixed with keyboard',{before,during});
  check(Math.abs(during.y+during.height-844)<1,'generic background reaches bottom',during);
  check(field.y+field.height<=472.5&&field.y>0,'only active field lifted',field);
  await page.getByLabel('Subject',{exact:true}).focus();
  await page.waitForTimeout(100);
  check(await page.getByLabel('Subject',{exact:true}).getAttribute('data-keyboard-toolbar')==='true','field focus switches toolbar');
  check(await page.getByLabel('Unsaved text').getAttribute('data-keyboard-toolbar')===null,'previous field restored');
  await page.evaluate(()=>{delete window.visualViewport.height;window.visualViewport.dispatchEvent(new Event('resize'));});
  await page.waitForTimeout(150);
  const after = await surface.boundingBox();
  check(Math.abs(before.y-after.y)<1&&Math.abs(before.height-after.height)<1,'keyboard close restores layout',{before,after});
  await page.getByRole('button',{name:'Close modal',exact:true}).click();

  // Synthetic fixture touch events validate decisions and transforms only.
  // Samsung native input and iPhone observations are separate evidence.
  await page.evaluate(()=>window.fixtureNativeSwipe());
  const gesture = async ({x=4,y=430,dx=180,delay=80,target='stage'}) => {
    await page.evaluate(({x,y,target})=>{
      const e=target==='stage'?document.querySelector('.main-shell-root'):target==='sibling'?document.querySelector('#ordinary'):document.querySelector('#swipe-page');
      window.gestureTarget=e;
      const t=new Touch({identifier:1,target:e,clientX:x,clientY:y,pageX:x,pageY:y});
      e.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[t]}));
    },{x,y,target});
    await page.waitForTimeout(delay);
    await page.evaluate(({x,y,dx})=>{
      const e=window.gestureTarget,t=new Touch({identifier:1,target:e,clientX:x+dx,clientY:y,pageX:x+dx,pageY:y});
      e.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,cancelable:true,touches:[t]}));
    },{x,y,dx});
    const translate=await page.locator('#swipe-page').evaluate(e=>e.style.translate);
    await page.evaluate(()=>window.gestureTarget.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[]})));
    await page.waitForTimeout(1700);
    return translate;
  };
  await page.evaluate(()=>{window.backs=0;});
  check(await gesture({dx:200})==='200px','gutter follows finger');
  check(await page.evaluate(()=>window.backs)===1,'gutter long swipe completes');
  await gesture({dx:60,delay:10});
  check(await page.evaluate(()=>window.backs)===2,'gutter fast flick completes');
  check(await gesture({dx:25,delay:180})==='25px','short gutter drag follows');
  check(await page.evaluate(()=>window.backs)===2,'short slow drag springs back');
  check(await page.locator('#swipe-page').evaluate(e=>!e.style.translate),'spring returns transform');
  await gesture({x:100,dx:200,target:'page'});
  await gesture({y:40,dx:200});
  await gesture({target:'sibling',dx:200});
  check(await page.evaluate(()=>window.backs)===2,'nonedge, outside vertical bounds, sibling rejected');
  await page.locator('#ordinary').click();
  await gesture({dx:200});
  check(await page.evaluate(()=>window.backs)===2,'open modal blocks gutter swipe');
  return {passed:results.length,results};
}
