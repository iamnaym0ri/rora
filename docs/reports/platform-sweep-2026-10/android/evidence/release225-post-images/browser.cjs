async page => {
 const results=[],errors=[],external=[];const check=(value,message)=>{if(!value)throw Error(message);};
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>{const u=new URL(route.request().url());if(!['127.0.0.1','localhost'].includes(u.hostname)&&!['data:','blob:'].includes(u.protocol)){external.push(u.origin);return route.abort();}return route.continue();});
 const tick=()=>page.waitForTimeout(300),save=()=>page.getByRole('button',{name:'Save to device',exact:true});
 const state=()=>page.evaluate(()=>({exports:window.imageFixture.exports,reads:window.imageFixture.reads,unexpected:window.imageFixture.unexpected}));
 const goto=async(surface='phone',width=390,extra='')=>{await page.setViewportSize({width,height:844});await page.goto('http://127.0.0.1:5221/tests/fixtures/sweep225-post-images.html?surface='+surface+extra);await tick();};
 const open=async surface=>{if(surface==='phone')await page.getByRole('button',{name:'Open immersive media viewer'}).first().click();else if(surface==='tablet')await page.locator('.v-carouselMedia').first().click();else await page.getByRole('button',{name:'Open Shape.png'}).click();await page.locator('dialog:modal').waitFor();await tick();};
 const swipe=async(surface,dx)=>{const selector=surface==='chat'?'.rora-image-viewer-stage':'.rora-post-image-stage';await page.locator(selector).first().evaluate((node,delta)=>{for(const[type,x]of[['pointerdown',160],['pointermove',160+delta],['pointerup',160+delta]])node.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,pointerType:'touch',clientX:x,clientY:300}));},dx);await tick();};
 for(const surface of ['phone','tablet','chat']){
  await goto(surface,surface==='tablet'?1024:390);await open(surface);await save().waitFor();
  const d=page.locator('dialog:modal'),img=d.locator('img').first(),size=await img.boundingBox(),width=page.viewportSize().width;
  check(Math.abs(size.width-width)<1,`${surface} width ${size.width}/${width}`);check(Math.abs(size.y+size.height/2-422)<2,surface+' centred');
  const ratio=await img.evaluate(n=>n.getBoundingClientRect().width/n.getBoundingClientRect().height);check(Math.abs(ratio-800/600)<.02,surface+' aspect');
  const close=d.getByRole('button',{name:surface==='chat'?'Close image':'Close media viewer',exact:true}),box=await close.boundingBox();check(box.width>=48&&box.height>=48,surface+' close target');
  await save().click();check((await state()).exports.length===1,surface+' export');
  await close.click();await tick();check(await page.locator('dialog:modal').count()===0,surface+' close');check(await page.getByRole('textbox',{name:'Preserved draft'}).inputValue()==='Keep this draft','draft retained');
  results.push({name:surface+' full modal / 100vw natural aspect / 48px / save / close and draft',pass:true});
  await open(surface);await swipe(surface,100);check(await page.locator('dialog:modal').count()===0,surface+' right close');results.push({name:surface+' right swipe exits',pass:true});
  await goto(surface,surface==='tablet'?1024:390);await page.evaluate(()=>window.imageFixture.allow=false);await open(surface);await page.getByText('The owner has restricted downloading',{exact:true}).waitFor();check(await save().count()===0,surface+' restricted');results.push({name:surface+' restriction hides Save',pass:true});
  await goto(surface,surface==='tablet'?1024:390);await open(surface);await save().waitFor();await page.evaluate(()=>window.imageFixture.allow=false);await save().click();await page.getByText('The owner has restricted downloading',{exact:true}).waitFor();check((await state()).exports.length===0,surface+' fresh policy');results.push({name:surface+' fresh policy refuses changed permission',pass:true});
  await goto(surface,surface==='tablet'?1024:390);await open(surface);await save().waitFor();await page.evaluate(()=>window.imageFixture.hold=true);await save().click();await page.keyboard.press('Escape');await tick();await page.evaluate(()=>window.imageFixture.held.splice(0).forEach(fn=>fn()));await tick();check((await state()).exports.length===0,surface+' late save');results.push({name:surface+' close while policy pending prevents export',pass:true});
 }
 for(const surface of ['phone','tablet']){
  await goto(surface,surface==='tablet'?1024:390);await open(surface);await swipe(surface,-100);await tick();
  const d=page.locator('dialog:modal');check((await d.innerText()).includes('2/3'),surface+' left next');
  await d.getByRole('button',{name:'Next',exact:true}).click();await tick();check((await d.innerText()).includes('3/3'),surface+' video index');check(await save().count()===0,surface+' no image save for video');check(await d.locator('video[controls]').count()===1,'video controls');
  await d.getByRole('button',{name:'Previous',exact:true}).click();await tick();await save().waitFor();await save().click();check((await state()).exports[0].url.endsWith('?second'),'correct image saved');results.push({name:surface+' left swipe / arrows / video controls / canonical selected image',pass:true});
 }
 for(const action of ['unmount','account','replace','verse']){
  await goto('chat');await open('chat');await page.evaluate(a=>window.imageFixture[a](a==='account'?900002:a==='verse'?82:undefined),action);await tick();check(await page.locator('dialog').count()===0,'chat '+action);results.push({name:'chat '+action+' cannot retain stale image',pass:true});
 }
 await goto('chat',390,'&type=gif');await open('chat');check(await save().count()===0,'provider gif');results.push({name:'provider GIF remains excluded from export',pass:true});
 for(const surface of ['phone','tablet']){
  await goto(surface,360);await page.evaluate(()=>document.documentElement.style.fontSize='32px');await page.emulateMedia({reducedMotion:'reduce'});await open(surface);
  const box=await page.locator('dialog:modal').getByRole('button',{name:'Close media viewer',exact:true}).boundingBox();check(box.x>=0&&box.x+box.width<=360&&box.y>=0&&box.y+box.height<=844,'large close');
  const nav=await page.locator('dialog:modal').getByRole('button',{name:'Next',exact:true}).boundingBox();check(nav.x>=0&&nav.x+nav.width<=360,'large next reachable');await page.screenshot({path:'output/release225-post-images-'+surface+'-large.png'});results.push({name:surface+' enlarged text and reduced motion reachable close',pass:true});
 }
 await goto();await open('phone');await page.screenshot({path:'output/release225-post-images-normal.png'});await page.evaluate(()=>window.imageFixture.back());await tick();check(await page.locator('dialog:modal').count()===0,'native dismiss stack');results.push({name:'shared native Back stack closes viewer',pass:true});
 check(errors.length===0,errors.join('\n'));check(external.length===0,external.join('\n'));check((await state()).unexpected.length===0,'unexpected API');
 return {results,pageErrors:errors,externalRequests:external,liveWrites:0,proof:'Actual phone/tablet PostFocus and mounted chat image component; mocked HTTP/export, synthetic pointer gestures. Not full app, physical phone, OS save or native video playback.'};
}
