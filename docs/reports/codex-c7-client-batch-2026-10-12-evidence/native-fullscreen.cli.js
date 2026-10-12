async(page)=>{
 await page.setViewportSize({width:414,height:896});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:47841'?r.continue():r.abort());
 await page.route('**/local-video.mp4',r=>r.fulfill({status:204,body:''}));
 await page.goto('http://127.0.0.1:47841/output/playwright/c7batch/native.html');await page.waitForSelector('video');await page.waitForTimeout(2200);
 const read=()=>page.evaluate(()=>{const s=document.querySelector('#list'),v=s.querySelector('video');return {top:s.scrollTop,height:s.scrollHeight,videoY:v.getBoundingClientRect().top,anchor:v.closest('[data-message-id]')?.dataset.messageId,pendingAnchor:s.querySelector('.is-pending')?.hasAttribute('data-message-id')}});
 const before=await read();
 await page.evaluate(()=>{document.querySelector('video').dispatchEvent(new Event('webkitbeginfullscreen'));document.querySelector('#list').scrollTop-=1770;window.fixture.append()});await page.waitForTimeout(100);
 await page.evaluate(()=>document.querySelector('video').dispatchEvent(new Event('webkitendfullscreen')));await page.waitForTimeout(150);const after=await read();
 return {before,after,pass:Math.abs(before.videoY-after.videoY)<=2&&after.anchor==='40'&&after.pendingAnchor===false,limit:'Actual native Look Into renderer and production hook; controlled layout/native-event model, no media decoding or phone acceptance.'};
}
