async(page)=>{
 const results=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 const assert=(v,m)=>{if(!v)throw Error(m);};
 for(const layout of ['HOME_RAIL','PROMENADE','CABINET']){
  await page.goto('http://127.0.0.1:5192/tests/fixtures/sweep225-showcase.html?layout='+layout);
  await page.getByRole('button',{name:'Open discussion',exact:true}).click();
  await page.getByRole('textbox',{name:'Add to the discussion'}).waitFor();
  const geometry=()=>page.evaluate(()=>{const s=document.querySelector('.sw-disc-sheet'),r=s.getBoundingClientRect(),field=s.querySelector('textarea').getBoundingClientRect(),scroller=document.querySelector('[data-showcase-scroll-owner]');return {height:r.height,top:r.top,bottom:r.bottom,fieldBottom:field.bottom,scroll:scroller.scrollTop,backgroundTop:scroller.getBoundingClientRect().top,bodyScroll:s.querySelector('.main-mobile-sheet-body').scrollHeight};});
  await page.waitForFunction(()=>Math.abs(document.querySelector('.sw-disc-sheet').getBoundingClientRect().bottom-innerHeight)<1);
  const before=await geometry();
  await page.getByRole('textbox',{name:'Add to the discussion'}).focus();
  await page.evaluate(()=>window.fixtureKeyboard(510));
  await page.waitForFunction(()=>document.querySelector('.sw-disc-sheet').getBoundingClientRect().bottom<=511);
  const after=await geometry();
  assert(Math.abs(before.height-after.height)<1,'sheet height');assert(after.fieldBottom<=510,'composer above keyboard');assert(before.scroll===after.scroll&&before.backgroundTop===after.backgroundTop,'background fixed');
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.sw-disc-sheet'));
  assert(await page.evaluate(()=>window.fixtureMutations)===0,'mutation');results.push({layout,test:'actual native discussion shared half-sheet keyboard geometry',before,after});
 }
 await page.goto('http://127.0.0.1:5192/tests/fixtures/sweep225-showcase.html?layout=HOME_RAIL');
 await page.getByRole('button',{name:'View full screen',exact:true}).click();
 const cdp=await page.context().newCDPSession(page);
 const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([id,x,y])=>({id,x,y}))});
 await touch('touchStart',[[1,140,400],[2,240,400]]);
 await touch('touchMove',[[1,80,400],[2,300,400]]);
 await page.waitForFunction(()=>document.querySelector('.sw-fullview-stage').dataset.zoomed==='true');
 await touch('touchMove',[[1,140,400],[2,240,400]]);
 await touch('touchEnd',[[1,140,400]]);
 await touch('touchMove',[[1,310,400]]);await touch('touchEnd',[]);
 assert(await page.locator('.sw-fullview').count()===1,'pinch tail must not dismiss');
 await touch('touchStart',[[1,100,400]]);await touch('touchMove',[[1,250,400]]);await touch('touchCancel',[]);
 assert(await page.locator('.sw-fullview').count()===1,'cancel must not dismiss');
 await touch('touchStart',[[1,100,400]]);await touch('touchMove',[[1,270,400]]);await touch('touchEnd',[]);
 await page.waitForFunction(()=>!document.querySelector('.sw-fullview'));results.push({test:'pinch preserves Full, remaining finger/cancel stay, fresh touch swipe exits'});
 await page.getByRole('button',{name:'View full screen',exact:true}).click();
 await page.evaluate(()=>window.fixtureUnmount());await page.waitForFunction(()=>!document.querySelector('.sw-fullview'));
 assert(await page.evaluate(()=>!document.getElementById('root').inert&&window.fixtureDepth()===0&&document.body.style.overflow!=='hidden'),'route unmount cleanup');results.push({test:'route unmount releases modal, inert, scroll lock and Back stack'});
 await cdp.detach();assert(!errors.length,errors.join(';'));return {results,errors};
}