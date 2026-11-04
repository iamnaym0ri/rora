async page => {
 await page.clock.install();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:5213/tests/fixtures/sweep225-counts.html?mode=quiet');await page.getByTestId('count-scroller').waitFor();
 await page.evaluate(()=>{countFixture.hold=true;});await page.clock.fastForward(30000);await page.waitForFunction(()=>countFixture.pending.length===1);
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});document.dispatchEvent(new Event('visibilitychange'));countFixture.pending.shift()({data:{items:[{postId:'42',counts:countFixture.totals}]}});});await page.waitForTimeout(50);
 if(await page.evaluate(()=>countFixture.applied.length)!==0)throw Error('hidden late response applied');
 await page.evaluate(()=>{countFixture.hold=false;Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'});document.dispatchEvent(new Event('visibilitychange'));});await page.clock.fastForward(30000);await page.waitForFunction(()=>countFixture.applied.length===1);
 if(errors.length)throw Error(JSON.stringify(errors));return {case:'actual quiet hook retires hidden read and refreshes after visible return',errors};
}
