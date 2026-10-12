async(page)=>{
 await page.setViewportSize({width:414,height:896});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:47841'?r.continue():r.abort());
 await page.goto('http://127.0.0.1:47841/output/playwright/c7batch/fullscreen.html');await page.waitForSelector('video');await page.waitForTimeout(2100);
 const read=()=>page.evaluate(()=>{const s=document.querySelector('#list'),v=document.querySelector('[data-fixture-video="40"]');return {top:s.scrollTop,videoY:v.getBoundingClientRect().top,height:s.scrollHeight,fullscreen:!!document.fullscreenElement,route:location.pathname}});
 const before=await read();
 await page.evaluate(()=>{window.fullscreenEvents=[];document.addEventListener('fullscreenchange',()=>{const s=document.querySelector('#list');window.fullscreenEvents.push({at:performance.now(),element:document.fullscreenElement?.tagName,top:s.scrollTop,height:s.scrollHeight})});const b=document.createElement('button');b.textContent='Enter real video fullscreen';b.style.top='30px';b.onclick=()=>document.querySelector('[data-fixture-video="40"]').requestFullscreen();document.body.append(b)});
 await page.getByRole('button',{name:'Enter real video fullscreen',exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);
 await page.waitForFunction(()=>window.fullscreenEvents.length===1);
 await page.evaluate(()=>document.querySelector('#list').scrollTop-=1770);await page.waitForTimeout(80);const during=await read();
 const consumed=await page.evaluate(async()=>{const {createFullscreenBackDismiss}=await import('/src/platform/fullscreenBack.js');return createFullscreenBackDismiss(document)()});
 await page.waitForFunction(()=>!document.fullscreenElement);await page.waitForTimeout(150);const after=await read();
 return {before,during,consumed,after,events:await page.evaluate(()=>window.fullscreenEvents),pass:consumed&&Math.abs(before.videoY-after.videoY)<=2&&before.route===after.route,
  limit:'Desktop Chromium actual HTML video Fullscreen API, production scroll hook and unchanged Android exit helper; no claim of native iOS fullscreen or decoded-media playback.'};
}
