async page => {
  const assert=(ok,m)=>{if(!ok)throw Error(m);};
  const settle=async n=>n.evaluate(n=>Promise.all(n.getAnimations({subtree:true}).filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
  await page.route('**/verses/20/reader/works/reader-1/discussion',r=>r.fulfill({json:{threads:Array.from({length:20},(_,i)=>({id:`c${i}`,text:`Ordinary short entry ${i}`,createdAt:`2026-10-${String(10+i%5).padStart(2,'0')}`,author:{displayName:'Verse member'},replies:[]})),capabilities:{canComment:true,canReply:true}}}));
  await page.locator('.main-recipe-card.is-reader').first().getByRole('button',{name:/open discussion/}).click();
  const sheet=page.locator('.main-comments-sheet'),body=sheet.locator('.main-mobile-sheet-body');await sheet.getByText('Ordinary short entry 0',{exact:true}).waitFor();await settle(sheet);
  const initial=await sheet.evaluate(n=>({height:n.getBoundingClientRect().height,expanded:n.dataset.sheetExpanded}));
  assert(initial.height<450&&initial.expanded==='false','Sheet did not start half-screen');
  const observations=[];
  await sheet.getByRole('textbox').fill('Keyboard and detent retained draft');
  // Fixed layout viewport, visual viewport shifted, then WK-style already
  // shrunken fixed viewport. offsetTop must not be added a second time.
  for(const fixture of [{layout:844,inner:844,height:510,top:0,bottom:510},{layout:844,inner:744,height:510,top:100,bottom:610},{layout:481,inner:481,height:481,top:415,bottom:481}]) {
    await page.setViewportSize({width:390,height:fixture.layout});
    await page.evaluate(({height,top,inner})=>{document.querySelector('.main-shell-root').style.setProperty('--mobile-safe-bottom','34px');Object.defineProperty(window,'innerHeight',{configurable:true,get:()=>inner});Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>height});Object.defineProperty(visualViewport,'offsetTop',{configurable:true,get:()=>top});visualViewport.dispatchEvent(new Event('resize'));},fixture);
    await page.waitForFunction(({height,top})=>{const n=document.querySelector('.main-shell-root');return n.dataset.mobileKeyboard==='open'&&n.style.getPropertyValue('--mobile-visible-top')===`${top}px`&&n.style.getPropertyValue('--mobile-visible-height')===`${height}px`;},fixture);await settle(sheet);
    const m=await sheet.evaluate(n=>{const b=n.querySelector('.main-mobile-sheet-body'),rs=[...n.querySelector('.main-comments-threads').children].slice(0,2),rect=n.getBoundingClientRect();return {bottom:rect.bottom,height:rect.height,body:b.clientHeight,twoRows:rs[1].getBoundingClientRect().bottom-rs[0].getBoundingClientRect().top,composerBottom:n.querySelector('textarea').getBoundingClientRect().bottom,expanded:n.dataset.sheetExpanded};});
    assert(Math.abs(m.bottom-fixture.bottom)<1,'Viewport displacement counted twice: '+JSON.stringify({fixture,m}));
    assert(m.bottom-m.composerBottom<=10,'Safe area remained above keyboard');
    assert(m.body+1>=m.twoRows,'Two ordinary rows do not fit though height permits: '+JSON.stringify(m));observations.push({fixture,...m});
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{delete window.innerHeight;delete visualViewport.height;delete visualViewport.offsetTop;visualViewport.dispatchEvent(new Event('resize'));});
  await page.waitForFunction(()=>document.querySelector('.main-shell-root').dataset.mobileKeyboard!=='open');await settle(sheet);
  await body.evaluate(n=>n.scrollTop=220);const before=await body.evaluate(n=>n.scrollTop);
  const drag=async dy=>{const b=await sheet.locator('.main-mobile-sheet-handle').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2+dy,{steps:8});await page.mouse.up();await settle(sheet);};
  await drag(-90);assert(await sheet.getAttribute('data-sheet-expanded')==='true','Grip up did not expand');
  const full=await sheet.evaluate(n=>({body:n.querySelector('.main-mobile-sheet-body').clientHeight,scroll:n.querySelector('.main-mobile-sheet-body').scrollTop}));
  assert(full.scroll===before,'Expansion reset reading anchor');
  await body.dispatchEvent('touchmove',{touches:[{identifier:1,clientX:170,clientY:250}],bubbles:true,cancelable:true});assert(await sheet.getAttribute('data-sheet-expanded')==='true','Content changed detent');
  await drag(90);assert(await sheet.getAttribute('data-sheet-expanded')==='false'&&await body.evaluate(n=>n.scrollTop)===before,'Collapse lost state');
  await page.emulateMedia({reducedMotion:'reduce'});await drag(-90);assert(await sheet.getAttribute('data-sheet-expanded')==='true','Reduced-motion expansion failed');
  assert(await sheet.getByRole('textbox').inputValue()==='Keyboard and detent retained draft','Transition lost draft');
  await page.keyboard.press('Escape');await sheet.waitFor({state:'detached'});assert(await page.locator('[inert]').count()===0,'Keyboard sheet cleanup leaked');await page.emulateMedia({reducedMotion:'no-preference'});
  return {initial,observations,full,readingAnchor:before,contentIsolated:true,reducedMotion:true,draftPreserved:true};
}
