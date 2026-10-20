async (page) => {
  const results = [], errors = [];
  const check = (ok, label, value) => { if (!ok) throw Error(`${label}: ${JSON.stringify(value)}`); results.push({label,value}); };
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => /^(http:\/\/127\.0\.0\.1:5194\/|data:|blob:)/.test(route.request().url()) ? route.continue() : route.abort());
  const url = 'http://127.0.0.1:5194/tests/fixtures/batch5-owner-extras.html';
  await page.setViewportSize({width:390,height:844});
  const menu = () => page.getByRole('button',{name:'More post actions',exact:true}).first();
  const centre = () => page.getByRole('dialog',{name:'Shared post',exact:true});
  for (const suffix of ['', '?media']) {
    await page.goto(url + suffix);
    await menu().click();
    check(await page.getByRole('menuitem',{name:'Unsave',exact:true}).count() === 1 && await page.getByRole('menuitem',{name:'Report',exact:true}).count() === 1, 'Saved tile exposes Unsave and Report: '+suffix);
    check(await centre().count() === 0, 'Menu does not open centre: '+suffix);
    await page.getByRole('menuitem',{name:'Report',exact:true}).click();
    await page.getByRole('dialog').waitFor();
    check((await page.getByRole('dialog').innerText()).includes('Spam'), 'Saved Report opens actual report form: '+suffix);
    check((await page.evaluate(()=>window.calls)).every(call=>call.method==='get'), 'Opening menu/report performs no social mutation');
  }
  await page.goto(url);
  await menu().click();
  await page.getByRole('menuitem',{name:'Unsave',exact:true}).click();
  await page.getByText('No saved Verse content.').waitFor();
  const ownCalls = await page.evaluate(()=>window.calls);
  check(ownCalls.some(c=>c.method==='put' && c.body.saved===false) && ownCalls.filter(c=>c.method==='put').length===1, 'Own Reader unsave uses desired-state endpoint once',ownCalls);

  await page.goto(url+'?own=0&media');
  await menu().click();
  await page.getByRole('menuitem',{name:'Save',exact:true}).click();
  await page.getByText('Saved',{exact:true}).waitFor();
  check(await page.locator('[data-saved-tile]').count()===1,'Saving from another profile retains its tile');
  const otherCalls = await page.evaluate(()=>window.calls);
  check(otherCalls[0].method==='get' && otherCalls.filter(c=>c.method==='post').length===1,'Viewer state read precedes generic save',otherCalls);

  await page.goto(url+'?own=0&media');
  await page.evaluate(()=>{window.failSave=true;});
  await menu().click(); await page.getByRole('menuitem',{name:'Save',exact:true}).click();
  await page.getByText('Could not confirm the save state. Tap again to check.',{exact:true}).waitFor();
  await menu().click(); await page.getByRole('menuitem',{name:'Save',exact:true}).click();
  await menu().click();
  await page.getByRole('menuitem',{name:'Unsave',exact:true}).waitFor();
  const retryCalls = await page.evaluate(()=>window.calls);
  check(retryCalls.filter(c=>c.method==='post').length===1 && retryCalls.filter(c=>c.method==='get').length===2,'Lost acknowledgment retry reads status without another toggle',retryCalls);

  await page.goto(url+'?delay');
  await page.getByRole('button',{name:'Open saved content: Fixture work',exact:true}).click();
  await centre().getByText('Opening post…',{exact:true}).waitFor();
  const opening = await page.evaluate(async()=>{
    const el=document.querySelector('.main-shared-verse-overlay'), samples=[],start=performance.now();
    while(performance.now()-start<240){samples.push(Number(getComputedStyle(el).opacity));await new Promise(requestAnimationFrame);}
    return samples;
  });
  check(opening.some(value=>value>0 && value<1) && opening.at(-1)===1,'Opening fades through intermediate frames',opening);
  const close = centre().getByRole('button',{name:'Close post',exact:true});
  const geometry = await close.evaluate(el=>{
    const box=el.getBoundingClientRect(), svg=el.querySelector('svg').getBoundingClientRect(), content=el.parentElement.getBoundingClientRect(), style=getComputedStyle(el);
    return {width:box.width,height:box.height,rightGap:content.right-box.right,dx:(svg.left+svg.width/2)-(box.left+box.width/2),dy:(svg.top+svg.height/2)-(box.top+box.height/2),border:style.borderTopWidth,color:style.borderTopColor,radius:style.borderRadius};
  });
  check(geometry.width===geometry.height && Math.abs(geometry.dx)<1 && Math.abs(geometry.dy)<1 && Math.abs(geometry.rightGap)<1 && geometry.border==='1px' && geometry.color==='rgb(255, 255, 255)' && geometry.radius==='50%','Circular white-border X is centred and right aligned',geometry);
  const heights = await page.evaluate(async()=>{
    const el=document.querySelector('.main-shared-verse-dialog'), samples=[];
    window.releasePacket(); const start=performance.now();
    while(performance.now()-start<450) {samples.push(el.getBoundingClientRect().height);await new Promise(requestAnimationFrame);}
    return samples;
  });
  check(new Set(heights.map(Math.round)).size>4 && heights.at(-1)>heights[0]+30,'Delayed content expands through intermediate sizes',heights);
  await page.screenshot({path:'output/playwright/b5-owner-extras-loaded.png'});
  const growth = await page.evaluate(async()=>{
    const el=document.querySelector('.main-shared-verse-dialog'), samples=[];
    window.growFixtureContent();const start=performance.now();
    while(performance.now()-start<400){samples.push(el.getBoundingClientRect().height);await new Promise(requestAnimationFrame);}
    return samples;
  });
  check(new Set(growth.map(Math.round)).size>4 && growth.at(-1)>growth[0]+150,'Later content expansion is smooth',growth);
  await page.screenshot({path:'output/playwright/b5-owner-extras-centre.png'});
  await close.click();
  check(await page.locator('.main-shared-verse-overlay.is-closing').count()===1,'Close retains mounted exit animation');
  await centre().waitFor({state:'detached'});
  check(await page.evaluate(()=>!document.querySelector('[data-saved-tile]').closest('[inert]')),'Background interaction restored after exit');
  await page.getByRole('button',{name:'Open saved content: Fixture work',exact:true}).click();
  await centre().waitFor(); await page.keyboard.press('Escape');
  check(await page.locator('.main-shared-verse-overlay.is-closing').count()===1,'Escape also uses animated exit');
  await centre().waitFor({state:'detached'});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.getByRole('button',{name:'Open saved content: Fixture work',exact:true}).click();
  const reduced=await centre().evaluate(el=>({transform:getComputedStyle(el).transform,transition:getComputedStyle(el).transitionDuration,animation:getComputedStyle(el).animationName}));
  check(reduced.transform==='none' && reduced.transition==='0s' && reduced.animation==='main-shared-verse-fade-in','Reduced motion uses short fade without zoom or resizing animation',reduced);
  await close.click(); await centre().waitFor({state:'detached'});
  await page.emulateMedia({reducedMotion:'no-preference'});
  check(errors.length===0,'No runtime errors',errors);
  return {passed:results.length,results};
}
