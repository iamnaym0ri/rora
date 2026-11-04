async (page) => {
 const results=[], errors=[];
 page.on('pageerror', e=>errors.push(e.message));
 const assert=(v,m)=>{if(!v)throw Error(m);};
 const open=async()=>{await page.getByRole('button',{name:'View full screen',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.sw-fullview')?.matches(':modal'));};
 const closed=async()=>{await page.waitForFunction(()=>!document.querySelector('.sw-fullview'));await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='View full screen');};
 const swipe=async(dx,dy=0)=>{await page.mouse.move(100,400);await page.mouse.down();await page.mouse.move(100+dx,400+dy,{steps:8});await page.mouse.up();};
 await page.setViewportSize({width:390,height:844});
 for(const layout of ['HOME_RAIL','PROMENADE','CABINET']){
  await page.goto('http://127.0.0.1:5192/tests/fixtures/sweep225-showcase.html?layout='+layout);
  await page.evaluate(()=>Object.assign(document.querySelector('[data-testid=outside]').style,{width:'150px',height:'100px'}));
  const depth=await page.evaluate(()=>window.fixtureDepth());
  await open();
  const geometry=await page.evaluate(()=>{const d=document.querySelector('.sw-fullview'),c=d.querySelector('button'),r=c.getBoundingClientRect(),img=d.querySelector('img'),ir=img.getBoundingClientRect(),dr=d.getBoundingClientRect();return {bodyPortal:d.parentElement===document.body,topLayer:d.matches(':modal'),backgroundInert:document.getElementById('root').inert,locked:document.body.style.overflow==='hidden',closeCount:d.querySelectorAll('button').length,close:[r.width,r.height,r.top],hit:c.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),rect:[dr.x,dr.y,dr.width,dr.height],image:[ir.width,ir.height],depth:window.fixtureDepth()};});
  assert(geometry.bodyPortal&&geometry.topLayer&&geometry.backgroundInert&&geometry.locked&&geometry.hit,layout+' isolation');
  assert(geometry.closeCount===1&&geometry.close[0]>=48&&geometry.close[1]>=48&&geometry.close[2]>=24,layout+' close');
  assert(JSON.stringify(geometry.rect)==='[0,0,390,844]',layout+' viewport');
  assert(Math.abs(geometry.image[0]/geometry.image[1]-4/3)<.01,layout+' image aspect');
  assert(geometry.depth===depth+1,layout+' dismiss depth');
  await page.keyboard.press('Tab');await page.keyboard.press('Shift+Tab');
  assert(await page.getByRole('button',{name:'Close full screen',exact:true}).evaluate(e=>e===document.activeElement),'focus trap');
  await page.getByRole('button',{name:'Close full screen',exact:true}).click();await closed();
  assert(await page.evaluate(()=>!document.getElementById('root').inert&&document.body.style.overflow!=='hidden'),'close cleanup');
  results.push({layout,test:'top layer, containment, high chrome, one X, focus and cleanup',geometry});
  await open();await page.keyboard.press('Escape');await closed();
  await open();await page.evaluate(()=>window.fixtureBack());await closed();
  assert(await page.evaluate(()=>window.fixtureDepth())===depth,'native Back cleanup');
  results.push({layout,test:'Escape and native-dismiss dispatch close only Full'});
  await open();await swipe(-80);await swipe(20,130);await swipe(40);
  assert(await page.locator('.sw-fullview').count()===1,'negative gestures');
  await swipe(150);await closed();results.push({layout,test:'left/vertical/short stay; right exits'});
  await open();await page.mouse.dblclick(190,420,{delay:80});
  await page.waitForFunction(()=>document.querySelector('.sw-fullview-stage')?.dataset.zoomed==='true');
  await swipe(150);assert(await page.locator('.sw-fullview').count()===1,'zoom pan must not dismiss');
  await page.mouse.dblclick(190,420,{delay:80});
  await page.waitForFunction(()=>document.querySelector('.sw-fullview-stage')?.dataset.zoomed==='false');
  await swipe(150);await closed();results.push({layout,test:'double tap zoom, pan without exit, reset then exit'});
  await open();await page.evaluate(()=>window.fixtureReplaceWork());await page.waitForFunction(()=>!document.querySelector('.sw-fullview'));
  assert(await page.evaluate(()=>!document.getElementById('root').inert&&window.fixtureDepth())===depth,'work replacement cleanup');
  results.push({layout,test:'work replacement retires the old full view'});
  await open();await page.evaluate(()=>window.fixtureRemoveImage());await page.waitForFunction(()=>!document.querySelector('.sw-fullview'));
  assert(await page.getByRole('button',{name:'View full screen',exact:true}).count()===0,'removed image has no Full trigger');
  results.push({layout,test:'unavailable image removes full view and trigger'});
 }
 assert(!errors.length,errors.join(';'));
 return {results,errors};
}