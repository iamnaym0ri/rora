async(page)=>{
 await page.setViewportSize({width:414,height:896});
 await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:47841'?r.continue():r.abort());
 const results=[];
 const read=(id='40')=>page.evaluate(id=>{const s=document.querySelector('#list'),v=document.querySelector(`[data-fixture-video="${id}"]`);return {top:s.scrollTop,height:s.scrollHeight,client:s.clientHeight,distance:s.scrollHeight-s.scrollTop-s.clientHeight,videoY:v?.getBoundingClientRect().top,olderCalls:window.olderCalls,key:s.dataset.key}},id);
 const emit=(type,id='40')=>page.evaluate(({type,id})=>document.querySelector(`[data-fixture-video="${id}"]`).dispatchEvent(new Event(type)),{type,id});
 const reset=async(motion='reduce')=>{await page.emulateMedia({reducedMotion:motion});await page.goto('http://127.0.0.1:47841/output/playwright/c7batch/fullscreen.html');await page.waitForSelector('video');await page.waitForTimeout(2100)};
 const check=(ok,message)=>{if(!ok)throw Error(message)};
 const run=async(name,fn)=>{try{results.push({name,pass:true,...await fn()})}catch(e){results.push({name,pass:false,error:String(e)})}};
 for(const motion of ['no-preference','reduce'])await run('latest-return-'+motion,async()=>{
  await reset(motion);const before=await read();
  await emit('webkitbeginfullscreen');
  await page.evaluate(()=>document.querySelector('#list').scrollTop-=1770);await page.waitForTimeout(80);
  const during=await read();await emit('webkitendfullscreen');await page.waitForTimeout(100);const after=await read();
  check(Math.abs(before.videoY-after.videoY)<=2,'latest video moved');check(during.top===before.top-1770,'presentation model was overridden');return {before,during,after};
 });
 await run('older-video-resize-late-growth-user-takeover',async()=>{
  await reset();await page.locator('#list').hover();
  const delta=await page.evaluate(()=>document.querySelector('[data-message-id="21"]').offsetTop-180-document.querySelector('#list').scrollTop);
  await page.mouse.wheel(0,delta);await page.waitForTimeout(180);const before=await read('21');
  check(before.videoY>=70&&before.videoY<700,'older fixture is not visible');
  await emit('webkitbeginfullscreen','21');await page.evaluate(()=>{const s=document.querySelector('#list');s.style.height='450px';s.firstElementChild.style.height='600px';s.scrollTop-=800});
  await page.waitForTimeout(80);await page.evaluate(()=>document.querySelector('#list').style.height='689px');await emit('webkitendfullscreen','21');await page.waitForTimeout(150);const after=await read('21');
  check(Math.abs(before.videoY-after.videoY)<=2,'older video offset lost');
  await page.evaluate(()=>document.querySelector('#list').firstElementChild.style.height='800px');await page.waitForTimeout(150);const grown=await read('21');
  check(Math.abs(before.videoY-grown.videoY)<=2,'late growth pulled the restored video');
  await page.locator('#list').hover();await page.mouse.wheel(0,-240);await page.waitForTimeout(150);const user=await read('21');
  await page.evaluate(()=>document.querySelector('#list').firstElementChild.style.height='1000px');await page.waitForTimeout(150);const released=await read('21');
  check(Math.abs(user.top-released.top)<=2,'restore fought user takeover');return {before,after,grown,user,released};
 });
 await run('arrivals-duplicate-and-mismatched-events-then-jump',async()=>{
  await reset();const before=await read();await emit('webkitbeginfullscreen');
  await page.evaluate(()=>{document.querySelector('#list').scrollTop=0;window.fixture.append()});await page.waitForTimeout(150);
  await emit('webkitbeginfullscreen');await emit('webkitendfullscreen','21');const during=await read();
  check(during.top===0&&during.olderCalls===0,'fullscreen allowed automatic follow/older loading');
  await emit('webkitendfullscreen');await page.waitForTimeout(150);const after=await read();
  check(Math.abs(before.videoY-after.videoY)<=2,'arrival or duplicate begin changed watched position');
  await emit('webkitendfullscreen');await page.getByRole('button',{name:'Jump',exact:true}).click();await page.waitForTimeout(100);
  await page.evaluate(()=>document.querySelector('#list').lastElementChild.style.height='440px');await page.waitForTimeout(150);const latest=await read();check(latest.distance<=2,'Jump/late growth failed');
  await page.locator('#list').hover();await page.mouse.wheel(0,-500);await page.waitForTimeout(150);const older=await read();
  await page.evaluate(()=>document.querySelector('#list').lastElementChild.style.height='640px');await page.waitForTimeout(150);const final=await read();check(Math.abs(final.top-older.top)<=2,'latest follow fought later reader');return {before,during,after,latest,older,final};
 });
 await run('route-change-and-stale-end',async()=>{
  await reset();await emit('webkitbeginfullscreen');await page.evaluate(()=>window.fixture.switch());await page.waitForFunction(()=>document.querySelector('#list').dataset.key==='second');
  await page.locator('#list').hover();await page.mouse.wheel(0,-500);await page.waitForTimeout(150);const before=await read();
  await emit('webkitendfullscreen');await page.waitForTimeout(100);const after=await read();check(Math.abs(before.top-after.top)<=2,'old presentation changed new conversation');return {before,after};
 });
 await run('removed-video-releases-owner',async()=>{
  await reset();await emit('webkitbeginfullscreen');await page.evaluate(()=>{document.querySelector('[data-fixture-video="40"]').remove();document.querySelector('#list').scrollTop-=1000});await page.waitForTimeout(100);
  await page.getByRole('button',{name:'Jump',exact:true}).click();await page.waitForTimeout(100);const after=await read();check(after.distance<=2,'removed video left scrolling suspended');return {after};
 });
 await run('presentation-mode-and-inline-pip-noninterference',async()=>{
  await reset();const before=await read();
  const mode=async(value)=>page.evaluate(value=>{const v=document.querySelector('[data-fixture-video="40"]');Object.defineProperty(v,'webkitPresentationMode',{value,configurable:true});v.dispatchEvent(new Event('webkitpresentationmodechanged'))},value);
  await mode('fullscreen');await page.evaluate(()=>document.querySelector('#list').scrollTop-=1770);await page.waitForTimeout(80);await mode('inline');await page.waitForTimeout(100);const after=await read();check(Math.abs(before.videoY-after.videoY)<=2,'presentation mode did not restore');
  await mode('picture-in-picture');await page.locator('#list').hover();await page.mouse.wheel(0,-500);await page.waitForTimeout(150);const pip=await read();await mode('inline');await page.waitForTimeout(100);const final=await read();check(Math.abs(pip.top-final.top)<=2,'inline/PiP unexpectedly captured fullscreen');return {before,after,pip,final};
 });
 return {browser:await page.evaluate(()=>navigator.userAgent),results,pass:results.every(r=>r.pass),limit:'Synthetic native events and controlled DOM/layout changes using the production hook. Physical iOS presentation remains unverified.'};
}
