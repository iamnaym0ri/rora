async(page)=>{
 await page.setViewportSize({width:414,height:896});
 await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:47841'?r.continue():r.abort());
 await page.goto('http://127.0.0.1:47841/output/playwright/c7batch/fullscreen.html');
 await page.waitForSelector('video');await page.waitForTimeout(2200);
 const read=()=>page.evaluate(()=>{const s=document.querySelector('#list'),v=document.querySelector('[data-fixture-video="40"]');return {top:s.scrollTop,height:s.scrollHeight,client:s.clientHeight,videoY:v.getBoundingClientRect().top,olderCalls:window.olderCalls}});
 const before=await read();
 // Model a native presentation scroll displacement. This is controlled input,
 // not a claim to reproduce UIKit's internal initiating event on desktop.
 await page.evaluate(()=>{const v=document.querySelector('[data-fixture-video="40"]');v.dispatchEvent(new Event('pointerdown',{bubbles:true}));v.dispatchEvent(new Event('webkitbeginfullscreen'));document.querySelector('#list').scrollTop-=1770});
 await page.waitForTimeout(100);const during=await read();
 await page.evaluate(()=>document.querySelector('[data-fixture-video="40"]').dispatchEvent(new Event('webkitendfullscreen')));
 await page.waitForTimeout(150);const after=await read();
 return {case:'native-event-modeled-1770px-shift',before,during,after,pass:Math.abs(after.videoY-before.videoY)<=2,
   limit:'Actual production React hook and DOM; synthetic WebKit video events and deliberate native-scroll model. Not physical iOS or root initiating-event proof.'};
}
