async page => {
  await page.goto('http://127.0.0.1:5197/tests/fixtures/batch5-media-sections.html');
  await page.setViewportSize({width:390,height:844});
  const video=page.locator('#zoom-video'); await video.scrollIntoViewIfNeeded();
  await video.evaluate(async n=>{Object.defineProperty(n,'showPopover',{value:undefined});await n.play();});
  const before=await video.evaluate(n=>({paused:n.paused,time:n.currentTime,scroll:document.querySelector('.main-shell-root').scrollTop,parent:n.parentElement.className}));
  const b=await video.boundingBox();const x=b.x+b.width/2,y=b.y+b.height/2;
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,x:x-30,y},{id:1,x:x+30,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:0,x:x-80,y:y+20},{id:1,x:x+80,y:y+20}]});
  await page.waitForTimeout(120);
  const during=await video.evaluate(n=>({paused:n.paused,time:n.currentTime,parent:n.parentElement.className}));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(400);
  const after=await video.evaluate(n=>({paused:n.paused,time:n.currentTime,scroll:document.querySelector('.main-shell-root').scrollTop,parent:n.parentElement.className}));
  if(during.paused||after.paused||after.parent!==before.parent||after.scroll!==before.scroll||after.time<before.time)throw new Error(JSON.stringify({before,during,after}));
  await video.evaluate(n=>n.pause());await cdp.detach();
  return {passed:true,before,during,after,note:'Chromium with top-layer API disabled; not physical WebKit evidence'};
}
