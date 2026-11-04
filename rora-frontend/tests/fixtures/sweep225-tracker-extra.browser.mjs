async page=>{
 const results=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 const check=(name,pass,detail)=>{results.push({name,pass,detail});if(!pass)throw Error(name);};
 try {
 await page.goto('http://127.0.0.1:5225/tests/fixtures/sweep225-tracker.html?surface=both');await page.getByRole('heading',{name:'Shapes 7',exact:true}).waitFor();
 await page.evaluate(()=>{trackerFixture.revision=8;});await page.getByRole('button',{name:'Refresh tracker',exact:true}).click();
 await page.waitForFunction(()=>trackerFixture.calls.length>=4&&trackerFixture.patches.length>=4);
 check('phone refresh updates mounted card through current persona context',(await page.locator('body').innerText()).includes('Shapes 8')&&!(await page.locator('body').innerText()).includes('Shapes 7'));
 await page.goto('http://127.0.0.1:5225/tests/fixtures/sweep225-tracker.html?surface=probe');await page.waitForFunction(()=>!!trackerFixture.load&&document.querySelector('[data-probe]').textContent.includes('hasLoaded'));
 await page.evaluate(()=>{trackerFixture.source='superseded';trackerFixture.revision=8;return trackerFixture.load({force:true});});
 let state=JSON.parse(await page.locator('[data-probe]').innerText());check('shared hook retains source and revision',state.source==='superseded'&&state.tracker.snapshot.revision===8,state);
 await page.evaluate(()=>{trackerFixture.hold=true;trackerFixture.load({force:true});trackerFixture.load({force:true});});await page.waitForFunction(()=>trackerFixture.held.length===1);
 check('shared hook coalesces duplicate refresh',await page.evaluate(()=>trackerFixture.calls.length===3));
 await page.evaluate(()=>{trackerFixture.unmount();});const before=await page.evaluate(()=>trackerFixture.patches.length);await page.evaluate(()=>trackerFixture.held.forEach(fn=>fn()));
 check('unmounted tracker does not publish',await page.evaluate(()=>trackerFixture.patches.length)===before);
 await page.setViewportSize({width:360,height:800});await page.goto('http://127.0.0.1:5225/tests/fixtures/sweep225-tracker.html');await page.getByRole('heading',{name:'Shapes 7',exact:true}).waitFor();
 await page.addStyleTag({content:'html {font-size:200%}'});await page.evaluate(()=>{trackerFixture.stale=true;});await page.getByRole('button',{name:'Refresh tracker',exact:true}).click();await page.getByText(/latest signals could not be refreshed/).waitFor();
 const box=await page.getByRole('button',{name:'Refresh tracker',exact:true}).boundingBox();check('phone refresh remains 48px at enlarged text',box.width>=48&&box.height>=48,box);
 const back=await page.getByRole('button',{name:'Back to profile'}).boundingBox(),title=await page.locator('.av-phone-fullroute__bar > span').boundingBox();check('tracker title does not overlap Back',back.x+back.width<=title.x,{back,title});
 await page.screenshot({path:'docs/reports/platform-sweep-2026-10/android/evidence/release225-tracker/phone-stale-large.png',fullPage:true});
 await page.goto('http://127.0.0.1:5225/tests/fixtures/sweep225-tracker.html?base=1');await page.getByRole('heading',{name:'Shapes 7',exact:true}).waitFor();
 await page.addStyleTag({content:'html {font-size:200%}'});const baseBox=await page.getByRole('button',{name:'Refresh tracker',exact:true}).boundingBox();
 check('BASE compact tracker action is below48',baseBox.height<48,baseBox);
 check('errors',errors.length===0,errors);
 }catch(error){results.push({name:'runner',pass:false,error:error.message});}
 return {results,errors};
}
