async page => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  await page.getByRole('button', {name: 'Open panel', exact: true}).click();
  const sizes=[];
  for (const width of [360,384,430]) {
    await page.setViewportSize({width,height:832});
    const value=await page.evaluate(()=>{
      const controls=[...document.querySelectorAll('.main-vmw-control')].map(e=>({key:e.dataset.control,...e.getBoundingClientRect().toJSON()}));
      const inner=document.querySelector('.main-vmw-body');
      const image=document.querySelector('.main-vmw-hero .main-overview-verse-background img');
      const rail=document.querySelector('.main-overview-mobile-slot-chip.is-selected img');
      return {width:innerWidth,controls,innerOverflow:getComputedStyle(inner).overflowY,mediaMatch:image?.complete&&image.naturalWidth===360&&image.src===rail?.src};
    });
    assert(value.controls.length===6&&value.controls.every(r=>r.height>=48&&r.width>=48),'48px controls');
    assert(value.controls.slice(0,4).every(r=>r.top===value.controls[0].top),'first four in one row');
    assert(value.controls[4].top===value.controls[5].top&&value.controls[4].width===value.controls[5].width,'equal destructive row');
    assert(value.innerOverflow==='visible'&&value.mediaMatch,'one scroll owner and exact image');
    sizes.push(value);
  }
  await page.setViewportSize({width:384,height:832});
  const box=await page.locator('.main-overview-subaccount-sheet > .main-mobile-sheet-body').boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height*.7);
  await page.mouse.wheel(0,2000);
  await page.waitForFunction(()=>document.querySelector('.main-overview-subaccount-sheet > .main-mobile-sheet-body').scrollTop>0);
  const scroll=await page.evaluate(()=>({outer:document.querySelector('.main-overview-subaccount-sheet > .main-mobile-sheet-body').scrollTop,inner:document.querySelector('.main-vmw-body').scrollTop,document:document.scrollingElement.scrollTop}));
  assert(scroll.outer>0&&scroll.inner===0&&scroll.document===0,'scroll stays in sheet');
  await page.screenshot({path:'../output/playwright/sweep225-controls-final.png'});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>document.querySelector('.main-vmw-hero canvas'));
  const reduced=await page.locator('.main-vmw-hero canvas').evaluate(e=>[...e.getContext('2d').getImageData(180,90,1,1).data]);
  assert(reduced[1]===119&&reduced[3]===255,'configured banner freezes instead of disappearing');
  await page.getByRole('button',{name:'Enter',exact:true}).click();
  assert(new URL(page.url()).pathname==='/verse/aesthetics','predefined direct entry');
  assert(await page.locator('.main-enter-verse-overlay').count()===0,'no confirmation');
  await page.getByRole('button',{name:'Exit Verse',exact:true}).click();
  assert(new URL(page.url()).pathname==='/main/overview','Overview return');
  await page.getByRole('button',{name:'Select Fixture Showcase subaccount',exact:true}).click();
  await page.getByRole('button',{name:'Enter verse',exact:true}).click();
  assert(new URL(page.url()).pathname==='/verse/fixture-showcase/feed','self Verse direct entry');
  await page.getByRole('button',{name:'Exit Verse',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.main-overview-mobile-slot-chip.is-selected')?.dataset.subId==='315');
  const returned=await page.evaluate(()=>({path:location.pathname,selected:document.querySelector('.main-overview-mobile-slot-chip.is-selected')?.dataset.subId,posts:window.fixtureCalls.filter(c=>c.method==='POST').map(c=>c.url)}));
  assert(returned.path==='/main/overview'&&returned.selected==='315','restored exact selection');
  assert(returned.posts.length===2&&returned.posts.every(u=>u==='/rora/main/verses/event'),'no mutation or duplicate entry event');
  return {evidence:'isolated-browser-fixture',sizes,scroll,reduced,returned};
}
