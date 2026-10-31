async page => {
  const origin='http://127.0.0.1:4256';let checks=0,external=0,realApi=0;const errors=[],measurements=[];
  page.on('pageerror',e=>errors.push(e.message));
  const check=(value,label)=>{if(!value)throw Error(label);checks++;};
  await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin){external++;return route.abort();}if(/^\/(rora|api|verses)\//.test(u.pathname)){realApi++;return route.abort();}if(u.pathname==='/favicon.ico')return route.fulfill({status:204,body:''});return route.continue();});
  const snapshot=()=>page.locator('body').ariaSnapshot();
  const click=async loc=>{await snapshot();await loc.click();};
  const dialog=()=>page.getByRole('dialog');
  const open=async(params='',width=414,height=896,scale=16)=>{
    await page.setViewportSize({width,height});
    await page.goto(`${origin}/tests/fixtures/platform-sweep-settings-keyboard.html?${params}`);
    await page.evaluate(size=>{document.documentElement.style.fontSize=`${size}px`;document.documentElement.setAttribute('data-rora-text-scale',String(size/16));},scale);
    await page.getByRole('button',{name:'Delete account',exact:true}).waitFor();
  };
  const viewport=async(height,top=0)=>{
    await page.evaluate(({height,top})=>{
      Object.defineProperty(window.visualViewport,'height',{configurable:true,value:height});
      Object.defineProperty(window.visualViewport,'offsetTop',{configurable:true,value:top});
      window.visualViewport.dispatchEvent(new Event('resize'));
      window.visualViewport.dispatchEvent(new Event('scroll'));
    },{height,top});
  };
  const geometry=()=>page.evaluate(()=>{
    const m=document.querySelector('[role=dialog]'), f=m.querySelector('textarea'),close=m.querySelector('[aria-label=Close]');
    const r=close.getBoundingClientRect();
    return {modal:m.getBoundingClientRect().toJSON(),field:f?.getBoundingClientRect().toJSON(),scroll:m.scrollTop,
      outer:scrollY,closeHit:close.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
      host:m.parentElement.parentElement.className,headerInert:document.querySelector('.main-settings-top').inert,
      bodyInert:document.querySelector('.main-settings-body').inert,active:document.activeElement?.tagName};
  });
  for(const scenario of [
    {name:'default',width:414,height:896,size:16,visible:508,top:0,kind:'Delete account'},
    {name:'large',width:360,height:740,size:25,visible:390,top:0,kind:'Delete account'},
    {name:'panned',width:414,height:896,size:16,visible:508,top:44,kind:'Deactivate account'},
    {name:'email-code',width:414,height:896,size:20,visible:508,top:0,kind:'Delete account',params:'code'},
  ]){
    await open(scenario.params,scenario.width,scenario.height,scenario.size);
    const opener=page.getByRole('button',{name:scenario.kind,exact:true});await click(opener);await dialog().waitFor();
    await page.waitForTimeout(300);
    const initial=await geometry();
    check(initial.host.includes('main-settings-shell'),'phone overlay escapes content stack');
    check(initial.headerInert&&initial.bodyInert,'whole Settings background inert');
    check(initial.closeHit,'Close hit-test above page header');
    check(await page.evaluate(()=>document.activeElement.getAttribute('aria-label'))==='Close','modal initial focus');
    check(await page.evaluate(()=>window.fixtureDepth())===1,'one dismiss owner');
    await page.evaluate(()=>{const f=document.querySelector('textarea');f.focus({preventScroll:true});});
    await snapshot();await dialog().locator('textarea').fill('[sweep-test] retained optional feedback');
    await page.evaluate(()=>document.querySelector('textarea').setSelectionRange(12,12));
    await viewport(scenario.visible,scenario.top);
    await page.waitForFunction(()=>{
      const m=document.querySelector('[role=dialog]'),f=m.querySelector('textarea'),a=m.getBoundingClientRect(),b=f.getBoundingClientRect();
      return a.top>=visualViewport.offsetTop&&a.bottom<=visualViewport.offsetTop+visualViewport.height+1&&b.top>=a.top&&b.bottom<=a.bottom;
    });
    const g=await geometry();measurements.push({name:scenario.name,...g});
    check(g.modal.top>=scenario.top&&g.modal.bottom<=scenario.top+scenario.visible+1,'modal fits visible viewport');
    check(g.field.top>=g.modal.top&&g.field.bottom<=g.modal.bottom,'focused editor revealed inside modal');
    check(g.outer===0&&g.active==='TEXTAREA','outer page stays still; focus stays in editor');
    check(await dialog().locator('textarea').inputValue()==='[sweep-test] retained optional feedback','text preserved');
    check(await dialog().locator('textarea').evaluate(f=>f.selectionStart)===12,'caret preserved');
    check(g.modal.left>=19&&g.modal.right<=scenario.width-19,'no horizontal dialog overflow');
    if(scenario.name==='default')await page.screenshot({path:'../output/playwright/settings719-keyboard.png'});
    // The reader may scroll away from the field. A later resize must not pull
    // that scroll back until a new field focus or keyboard opening.
    await dialog().dispatchEvent('wheel',{deltaY:-200});
    await dialog().evaluate(m=>{m.scrollTop=0;});
    await viewport(scenario.visible-8,scenario.top);
    await page.waitForTimeout(100);
    check((await geometry()).scroll===0,'manual scroll retires automatic reveal');
    check((await geometry()).closeHit,'Close reachable at top with keyboard');
    await viewport(scenario.height,0);await page.waitForTimeout(100);
    check((await geometry()).modal.bottom<=scenario.height,'keyboard dismissal restores bounds');
    await dialog().evaluate(m=>{m.scrollTop=m.scrollHeight;});
    const cancel=dialog().getByRole('button',{name:'Cancel',exact:true});
    await cancel.focus();await page.keyboard.press('Tab');
    check(await page.evaluate(()=>document.activeElement.getAttribute('aria-label'))==='Close','Tab wraps inside dialog');
    await page.keyboard.press('Shift+Tab');
    check(await cancel.evaluate(el=>el===document.activeElement),'reverse Tab wraps inside dialog');
    await page.keyboard.press('Escape');await dialog().waitFor({state:'detached'});await page.waitForTimeout(30);
    check(await opener.evaluate(el=>el===document.activeElement),'focus returns to opener');
    check(await page.locator('.main-settings-top').evaluate(el=>!el.inert)&&await page.locator('.main-settings-body').evaluate(el=>!el.inert),'isolation restored');
    check(await page.evaluate(()=>window.fixtureDepth())===0,'dismiss owner removed');
    check(await page.evaluate(()=>window.fixtureCalls.every(c=>c.method==='get')),'no lifecycle mutation');
  }
  await open();await click(page.getByRole('button',{name:'Delete account',exact:true}));await dialog().waitFor();
  await page.evaluate(()=>window.fixtureBack());await dialog().waitFor({state:'detached'});
  check(await page.evaluate(()=>window.fixtureDepth())===0,'native Back closes dialog only');
  await click(page.getByRole('button',{name:'Delete account',exact:true}));await dialog().waitFor();
  await page.evaluate(()=>window.fixtureUnmount());await dialog().waitFor({state:'detached'});
  check(await page.evaluate(()=>window.fixtureDepth())===0,'route unmount cleans dismiss ownership');
  await viewport(500);check(await page.locator('[inert]').count()===0,'unmount releases inert holds');

  await open('desktop',1280,900,16);await click(page.getByRole('button',{name:'Delete account',exact:true}));await dialog().waitFor();
  await page.waitForTimeout(300);const desktop=await geometry();
  check(desktop.modal.width===560&&desktop.modal.bottom<=900,'desktop centered bounded modal');
  await click(dialog().getByRole('button',{name:'Cancel',exact:true}));await dialog().waitFor({state:'detached'});

  await open('transfer');
  await snapshot();await page.getByRole('combobox',{name:'Choose Verse or all populated Verses'}).selectOption('9998');
  await page.getByRole('option',{name:'Fixture Adult',exact:true}).waitFor({state:'attached'});
  await snapshot();await page.getByRole('combobox',{name:'Choose the new owner'}).selectOption('9997');
  await click(page.getByRole('button',{name:'Hand over',exact:true}));await dialog().waitFor();await page.waitForTimeout(300);
  check(await dialog().getAttribute('aria-labelledby')==='verse-transfer-confirm-title','handover keeps accessible title');
  check((await geometry()).closeHit&&(await geometry()).headerInert,'handover uses same isolated overlay');
  await click(dialog().getByRole('button',{name:'Cancel',exact:true}));await dialog().waitFor({state:'detached'});
  check(await page.evaluate(()=>window.fixtureCalls.every(c=>c.method==='get')),'no handover submitted');
  await open('probe');await click(page.getByRole('button',{name:'Fixture probe',exact:true}));await dialog().waitFor();
  await page.evaluate(()=>window.fixtureSetBusy(true));await page.waitForFunction(()=>document.querySelector('[role=dialog] button').disabled);
  await page.keyboard.press('Escape');await page.evaluate(()=>window.fixtureBack());
  check(await dialog().count()===1&&await page.evaluate(()=>window.fixtureDepth())===1,'busy dialog absorbs Escape and Back');
  await page.evaluate(()=>window.fixtureSetBusy(false));await page.waitForFunction(()=>!document.querySelector('[role=dialog] button').disabled);
  await page.keyboard.press('Escape');await dialog().waitFor({state:'detached'});
  check(await page.evaluate(()=>window.fixtureDepth())===0,'settled dialog releases Back owner');

  // Exercise the existing Android native-cover branch, with the actual
  // nativeKeyboard module and a fixture-only Capacitor platform probe.
  await page.addInitScript(()=>{if(location.search.includes('native'))window.androidBridge={};});
  await open('native',412,915,16);await click(page.getByRole('button',{name:'Delete account',exact:true}));await dialog().waitFor();
  await page.evaluate(()=>{document.querySelector('textarea').focus({preventScroll:true});window.dispatchEvent(new CustomEvent('rora:keyboard',{detail:{cover:407}}));});
  await page.waitForFunction(()=>document.documentElement.getAttribute('data-rora-keyboard')==='open'&&document.querySelector('[role=dialog]').getBoundingClientRect().bottom<=508);
  const native=await geometry();measurements.push({name:'android-native-cover',...native});
  check(native.modal.bottom<=508&&native.field.bottom<=native.modal.bottom,'native-cover sizes and reveals');
  check(await dialog().evaluate(el=>el.style.paddingBottom===''),'no competing native padding reveal');
  check(native.outer===0&&native.active==='TEXTAREA','native-cover retains outer origin and focus');
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('rora:keyboard',{detail:{cover:0}})));
  await page.waitForFunction(()=>document.documentElement.getAttribute('data-rora-keyboard')==='closed');
  await click(dialog().getByRole('button',{name:'Cancel',exact:true}));await dialog().waitFor({state:'detached'});
  check(await page.evaluate(()=>window.fixtureCalls.every(c=>c.method==='get')),'native fixture makes no mutation');
  check(external===0&&realApi===0,'network isolated');check(errors.length===0,'no runtime errors');
  return {checks,external,realApi,errors,measurements,desktop};
}
