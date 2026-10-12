async(page)=>{
 await page.setViewportSize({width:414,height:896});await page.emulateMedia({reducedMotion:'no-preference'});
 await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:47841'?r.continue():r.abort());
 await page.goto('http://127.0.0.1:47841/output/playwright/c7batch/fullscreen.html');await page.waitForSelector('video');await page.waitForTimeout(2100);
 await page.locator('#list').hover();await page.mouse.wheel(0,-1500);await page.waitForTimeout(200);
 await page.evaluate(()=>{window.fixture.jump();document.querySelector('[data-fixture-video="40"]').dispatchEvent(new Event('webkitbeginfullscreen'));document.querySelector('#list').scrollTop=1000});
 await page.waitForTimeout(1750);
 const during=await page.evaluate(()=>({top:document.querySelector('#list').scrollTop,olderCalls:window.olderCalls}));
 await page.evaluate(()=>document.querySelector('[data-fixture-video="40"]').dispatchEvent(new Event('webkitendfullscreen')));await page.waitForTimeout(100);
 await page.getByRole('button',{name:'Jump',exact:true}).click();await page.waitForTimeout(1750);
 const after=await page.evaluate(()=>{const s=document.querySelector('#list');return {top:s.scrollTop,distance:s.scrollHeight-s.scrollTop-s.clientHeight}});
 return {during,after,pass:during.top===1000&&during.olderCalls===0&&after.distance<=2,limit:'Modeled presentation interrupts production smooth Jump; no native presentation claim.'};
}
