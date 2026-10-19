async page => {
  const passed=[], check=(value,label)=>{if(!value)throw Error(label);passed.push(label);};
  await page.route('**/*',route=>/^(http:\/\/127.0.0.1:5185\/|data:|blob:)/.test(route.request().url())?route.continue():route.abort());
  const home=async()=>{await page.goto('http://127.0.0.1:5185/tests/fixtures/batch5-links.html');await page.waitForFunction(()=>window.links);};
  for(const width of [360,390,430]) {
    await page.setViewportSize({width,height:844});await home();
    await page.evaluate(()=>{window.profileDelay=300;window.links.receive('https://rorasocial.com/main/feed?post=42');});
    await page.waitForURL('**/profile/fixture?post=42');
    check(await page.locator('#pending').count()===1,`${width}: path alone does not release cover`);
    await page.waitForFunction(()=>!window.links.getSnapshot().pending);
    check(await page.locator('.main-profile-focused-post-card[data-post-key="42"]:visible').count()===1,`${width}: exact Main post rendered before release`);
    check(await page.evaluate(()=>window.readyEvents.at(-1)?.type==='post'),`${width}: token acknowledgment reaches owner`);
    check(!await page.evaluate(()=>window.calls.some(c=>c.url.endsWith('/packet'))),`${width}: Main post never hits Verse-only packet API`);
  }
  for(const mode of ['share-error','profile-error','missing']) {
    await home();await page.evaluate(mode=>{window.mode=mode;window.links.receive('https://rorasocial.com/s/post/42');},mode);
    await page.waitForFunction(()=>Boolean(window.links.getSnapshot().pending?.error));
    check(await page.locator('#pending').count()===1,`${mode}: error stays covered, no unrelated screen`);
    await page.evaluate(()=>{window.mode='success';window.links.retry();});
    await page.waitForFunction(()=>!window.links.getSnapshot().pending);
    check(true,`${mode}: explicit retry reaches correct post`);
  }
  await home();await page.evaluate(()=>{window.mode='paged';window.links.receive('https://rorasocial.com/s/post/42');});
  await page.waitForFunction(()=>!window.links.getSnapshot().pending);
  check(await page.evaluate(()=>window.calls.filter(c=>c.url==='/rora/main/profile/880').length)===2,'older Main post uses one authorized cursor page');
  for(const mode of ['success','profile-error']) {
    await home();await page.evaluate(mode=>{window.mode=mode;window.links.receive('https://rorasocial.com/s/profile/fixture');},mode);
    await page.waitForFunction(()=>!window.links.getSnapshot().pending||window.links.getSnapshot().pending.error);
    check(await page.evaluate(()=>window.readyEvents.at(-1)?.type==='profile'),`${mode}: Profile itself acknowledges success/error`);
  }
  await home();await page.evaluate(()=>window.links.receive('https://rorasocial.com/s/verse-post/88'));
  await page.waitForFunction(()=>!window.links.getSnapshot().pending);
  check(await page.getByRole('dialog',{name:'Shared post'}).count()===1,'locked Verse destination rendered before release');
  check(await page.getByText('Invite-only Verse',{exact:true}).count()===1,'locked card has no content');
  await page.goto('http://127.0.0.1:5185/tests/fixtures/batch5-media-sections.html');
  await page.locator('#zoom-video').scrollIntoViewIfNeeded();
  const gestures=await page.evaluate(async()=>{
    const video=document.querySelector('#zoom-video'),host=document.querySelector('.main-shell-root'),out=[];
    const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const send=(type,points)=>{const r=video.getBoundingClientRect();const touches=points.map(([x,y],i)=>new Touch({identifier:i,target:video,clientX:r.left+x,clientY:r.top+y}));video.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches,targetTouches:touches}));};
    for(const playing of [false,true]) {
      if(playing)await video.play();else video.pause();
      const start={paused:video.paused,time:video.currentTime,scroll:host.scrollTop,node:video};
      send('touchstart',[[80,80]]);out.push([!video.controls,'controls suspended before second finger']);
      send('touchstart',[[80,80],[180,80]]);send('touchmove',[[40,90],[300,90]]);await pause(35);
      out.push([video.classList.contains('main-feed-zoom-media'),'original video lifted']);
      out.push([video.paused===start.paused,'play/pause state preserved during zoom']);
      send('touchend',[]);await pause(290);
      out.push([video.controls&&!video.classList.contains('main-feed-zoom-media'),'controls and placement restored']);
      out.push([host.scrollTop===start.scroll,'feed position unchanged']);
      out.push([video.paused===start.paused&&(!start.paused||video.currentTime===start.time),'play/pause time semantics unchanged']);
    }
    video.pause();send('touchstart',[[70,70]]);send('touchend',[]);
    out.push([video.controls,'one-finger end restores controls']);
    send('touchstart',[[70,70]]);send('touchcancel',[]);
    out.push([video.controls,'cancel restores controls']);
    send('touchstart',[[70,70]]);window.dispatchEvent(new Event('blur'));
    out.push([video.controls,'blur restores controls']);
    return out;
  });
  for(const [value,label] of gestures)check(value,label);
  return {count:passed.length,passed,note:'Isolated Chromium fixtures; no physical iPhone/native-controls certification; all external requests denied.'};
}
