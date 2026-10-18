async (page) => {
  const root = 'C:/rw/main-b4/docs/reports/main-batch5/android/media-sections-evidence/';
  const proof = {checks:[]};
  const check = (value, message) => { if (!value) throw new Error(message); proof.checks.push(message); };
  await page.setViewportSize({width:390,height:844});
  await page.goto('http://127.0.0.1:5197/tests/fixtures/batch5-media-sections.html');
  await page.locator('#zoom-image').waitFor();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', {enabled:true,maxTouchPoints:2});
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', {type,touchPoints:points.map((p,id)=>({id,x:p[0],y:p[1],radiusX:2,radiusY:2,force:1}))});
  async function pinch(selector, playing) {
    await page.locator(selector).scrollIntoViewIfNeeded();
    if (selector === '#zoom-video') await page.locator(selector).evaluate(async (n,play)=>{if(play) await n.play();else n.pause();}, playing);
    const b = await page.locator(selector).boundingBox();
    const y=b.y+b.height*.5, x=b.x+b.width*.5;
    const before=await page.locator(selector).evaluate(n=>({parent:n.parentElement.className,scroll:document.querySelector('.main-shell-root').scrollTop,time:n.currentTime,paused:n.paused}));
    check(before.scroll > 0, selector+' regression starts at nonzero feed scroll');
    await touch('touchStart',[[x-30,y],[x+30,y]]);
    for(let i=1;i<=8;i++) {await touch('touchMove',[[x-30-i*3,y+i*2],[x+30+i*7,y+i*2]]);await page.waitForTimeout(16);}
    const lifted=await page.locator(selector).evaluate(n=>({open:n.matches(':popover-open'),transform:getComputedStyle(n).transform,parent:n.parentElement.className,paused:n.paused,time:n.currentTime}));
    check(lifted.open,selector+' lifts in top layer');
    check(lifted.parent===before.parent,selector+' retains original DOM parent');
    check(!lifted.transform.startsWith('matrix(1,'),selector+' scales around fingers');
    if(selector==='#zoom-video') check(lifted.paused===!playing,'Video '+(playing?'playing':'paused')+' state preserved during zoom');
    await page.screenshot({path:root+(selector==='#zoom-image'?'image-lift':'video-lift')+'.png'});
    await touch('touchEnd',[]); await page.waitForTimeout(350);
    const after=await page.locator(selector).evaluate(n=>({open:n.matches(':popover-open'),style:n.getAttribute('style'),scroll:document.querySelector('.main-shell-root').scrollTop,paused:n.paused}));
    check(!after.open,selector+' returns after release');
    check(Math.abs(after.scroll-before.scroll)<=1,selector+' keeps feed scroll');
    check(await page.evaluate(()=>window.fixture.clicks)===0,'No tap-through '+selector);
    if(selector==='#zoom-video') check(after.paused===!playing,'Video state preserved after return');
    await page.waitForTimeout(400);
  }
  await pinch('#zoom-image'); await pinch('#zoom-video',false); await pinch('#zoom-video',true);
  await page.locator('#zoom-video').evaluate(n=>n.pause());
  await page.locator('#attachments').scrollIntoViewIfNeeded();
  proof.preview=await page.locator('.main-chat-compose-file').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();const media=n.querySelector('img,video');return {width:r.width,height:r.height,text:n.innerText,fit:getComputedStyle(media).objectFit};}));
  check(proof.preview.every(n=>n.width===n.height&&n.fit==='cover'&&!n.text.includes('fixture-')),'All previews square, fill, no visible filename');
  const a=await page.locator('[data-attachment-id="photo-0"]').boundingBox(),b=await page.locator('[data-attachment-id="photo-1"]').boundingBox();
  await touch('touchStart',[[a.x+40,a.y+40]]);await page.waitForTimeout(270);
  for(let i=1;i<=10;i++){await touch('touchMove',[[a.x+40+(b.x-a.x)*i/10,a.y+40]]);await page.waitForTimeout(16);}
  await touch('touchEnd',[]);await page.waitForTimeout(100);
  check((await page.evaluate(()=>window.fixture.files())).join(',')==='photo-1,photo-0,photo-2,video','Held touch drag reorders same draft IDs');
  await page.screenshot({path:root+'attachments-390.png'});
  for(const width of [360,390,430]) {
    await page.setViewportSize({width,height:844});
    await page.getByRole('tab',{name:'Verse Activity',exact:true}).scrollIntoViewIfNeeded();
    const metrics=await page.locator('.profile-activity-deck').evaluate(n=>({
      tabs:[...n.querySelectorAll('.profile-activity-deck-tab')].map(t=>({width:t.clientWidth,scroll:t.scrollWidth})),
      timeline:(()=>{const t=n.querySelector('.profile-verse-timeline-list');return {h:t.clientHeight,scroll:t.scrollHeight,overflow:getComputedStyle(t).overflowY};})(),
      verse:(()=>{const v=n.querySelector('.profile-verse-card');return{h:v.clientHeight,scroll:v.scrollHeight};})(),
      outer:[...n.querySelectorAll('.profile-activity-deck-slide')].map(t=>getComputedStyle(t).overflowY),
      content:[...n.querySelectorAll('.profile-activity-card-content')].map(t=>getComputedStyle(t).overflowY)
    }));
    proof['deck'+width]=metrics;
    check(metrics.tabs.every(t=>t.scroll<=t.width+1),'Tab labels fit at '+width);
    check(metrics.verse.scroll<=metrics.verse.h+1&&metrics.timeline.scroll<=metrics.timeline.h+1&&metrics.timeline.overflow==='visible','Verse timeline fits without nested scrolling at '+width);
    check(metrics.outer.every(x=>x==='hidden')&&metrics.content.every(x=>x==='auto'),'Only card contents scroll at '+width);
  }
  await page.screenshot({path:root+'connections-430.png'});
  await page.waitForTimeout(600);
  await page.locator('#open-creator').click();
  check(await page.locator('.vg-assemble').evaluate(n=>getComputedStyle(n).backgroundColor)==='rgb(92, 24, 34)', 'Actual Assemble flow uses maroon');
  await touch('touchStart',[[30,200]]);for(let x=40;x<=260;x+=20){await touch('touchMove',[[x,200]]);await page.waitForTimeout(16);}await touch('touchEnd',[]);await page.waitForTimeout(350);
  check(await page.locator('[data-testid=verse-generate]').count()===0,'Creator modal swipe invokes close and returns to host');
  await cdp.detach();
  console.log(JSON.stringify(proof,null,2)); return proof;
}
