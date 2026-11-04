async page => {
 page.setDefaultTimeout(7000);const results=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 const check=(v,m)=>{if(!v)throw Error(m);};
 for(const mode of ['recipe','generic']){
  await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:5222/tests/fixtures/sweep225-main-images.html?mode='+mode);
  const image=page.getByRole('button',{name:'Open image',exact:true}).first();await image.focus();await page.keyboard.press('Enter');await page.locator('dialog:modal').waitFor();
  await page.getByRole('button',{name:'Save to device',exact:true}).click();check(await page.evaluate(()=>window.imageFixture.exports.length)===1,mode+' save');
  await page.keyboard.press('Escape');check(await page.locator('dialog:modal').count()===0,mode+' close');check(await image.evaluate(n=>n===document.activeElement),mode+' focus');results.push({name:mode+' actual renderer keyboard/view/save/return',pass:true});
 }
 const baselines=[];
 for(const mode of ['tile','open','saved','legacy']){
  await page.goto('http://127.0.0.1:5222/tests/fixtures/sweep225-main-images.html?mode='+mode+'&base');await page.waitForTimeout(500);
  const selector=mode==='tile'?'.main-media-asset':mode==='legacy'?'.v-carouselMedia':'img.main-feed-post-overlay-media';
  const image=page.locator(selector).first();const inert=await image.evaluate(n=>!!n.closest('[inert]'));
  if(!inert){const b=await image.boundingBox();await image.click({position:{x:b.width/2,y:Math.min(8,b.height/4)}});await page.waitForTimeout(400);}
  baselines.push({mode,modalCount:await page.locator('dialog:modal').count(),saveCount:await page.getByRole('button',{name:'Save to device',exact:true}).count(),inertBeforeOpen:inert});
 }
 check(baselines.every(b=>b.modalCount===0&&b.saveCount===0),'baseline omissions');check(baselines.find(b=>b.mode==='open').inertBeforeOpen,'baseline portal repro');
 await page.goto('http://127.0.0.1:5222/tests/fixtures/sweep225-main-profile.html?base');await page.waitForTimeout(500);await page.locator('.main-profile-focused-media-asset').filter({visible:true}).first().click();await page.waitForTimeout(300);baselines.push({mode:'profile',oldOverlay:await page.locator('.main-profile-phone-post-viewer').count(),modalCount:await page.locator('dialog:modal').count(),saveCount:await page.getByRole('button',{name:'Save to device',exact:true}).count()});
 check(baselines.at(-1).oldOverlay===1&&baselines.at(-1).modalCount===0&&baselines.at(-1).saveCount===0,'Profile baseline');check(errors.length===0,errors.join('\n'));return{results,baselines,pageErrors:errors,proof:'Actual baseline modules, current CSS; behavior only, not baseline geometry.'};
}
