async page => {
 page.setDefaultTimeout(7000);
 const results=[],errors=[],external=[],unexpected=[];const check=(v,m)=>{if(!v)throw Error(m);};
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{const u=new URL(r.request().url());if(!['127.0.0.1','localhost'].includes(u.hostname)&&!['data:','blob:'].includes(u.protocol)){external.push(u.origin);return r.abort();}return r.continue();});
 const tick=()=>page.waitForTimeout(400),save=()=>page.getByRole('button',{name:'Save to device',exact:true}),modal=()=>page.locator('dialog:modal');
 const go=async(mode='tile',width=390,extra='')=>{await page.setViewportSize({width,height:844});await page.goto('http://127.0.0.1:5222/tests/fixtures/sweep225-main-'+(mode==='profile'?'profile':'images')+'.html?mode='+mode+extra);await tick();};
 const open=async mode=>{const sel=mode==='tile'?'.main-media-asset':mode==='legacy'?'.v-carouselMedia':mode==='profile'?'.main-profile-focused-media-asset':'img.main-feed-post-overlay-media';const target=page.locator(sel).filter({visible:true}).first();const box=await target.boundingBox();await target.click({position:{x:box.width/2,y:Math.min(8,box.height/4)}});await modal().waitFor();await tick();};
 const swipe=async dx=>{await page.locator('.rora-post-image-stage').evaluate((n,dx)=>{for(const[t,x]of[['pointerdown',160],['pointermove',160+dx],['pointerup',160+dx]])n.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:1,pointerType:'touch',clientX:x,clientY:300}));},dx);await tick();};
 for(const mode of ['tile','open','saved','legacy','profile']){
  await go(mode,mode==='legacy'?1200:390);await open(mode);await save().waitFor();
  const img=modal().locator('img'),b=await img.boundingBox(),w=page.viewportSize().width;
  check(Math.abs(b.width-w)<1,mode+' width '+b.width);check(Math.abs(b.y+b.height/2-422)<2,mode+' centred '+JSON.stringify(b));
  const close=modal().getByRole('button',{name:'Close image',exact:true}),cb=await close.boundingBox();check(cb.width>=48&&cb.height>=48,mode+' 48px');
  await save().click();check(await page.evaluate(()=>window.imageFixture.exports.length)===1,mode+' saves');
  await close.click();await tick();check(await modal().count()===0,mode+' close');
  check(await page.evaluate(()=>document.activeElement!==document.body),mode+' focus restored');
  if(mode!=='profile')check(await page.locator('textarea[aria-label="Preserved draft"]').inputValue()==='Keep this draft',mode+' draft');
  unexpected.push(...await page.evaluate(()=>window.imageFixture.unexpected));results.push({name:mode+' actual modal / natural full width / 48px / selected save / close focus and draft',pass:true});
  await open(mode);await swipe(-100);check((await modal().innerText()).includes('2/'),mode+' next');await save().click();check((await page.evaluate(()=>window.imageFixture.exports)).at(-1).url.includes(mode==='profile'?'37734b':'second'),mode+' second saved');
  if(mode!=='profile'){await modal().getByRole('button',{name:'Next media',exact:true}).click();await tick();check(await modal().locator('video[controls]').count()===1,mode+' video controls');check(await save().count()===0,mode+' no video image save');await modal().getByRole('button',{name:'Previous media',exact:true}).click();}
  await swipe(100);check(await modal().count()===0,mode+' right closes');results.push({name:mode+' swipe next / correct image / mixed media controls / right exit',pass:true});
 }
 for(const mode of ['tile','open','saved','legacy']){
  await go(mode);await page.evaluate(()=>window.imageFixture.allow=false);await open(mode);await page.getByText('The owner has restricted downloading',{exact:true}).waitFor();check(await save().count()===0,mode+' restrict');results.push({name:mode+' Verse restriction hides Save',pass:true});
  await go(mode);await open(mode);await save().waitFor();await page.evaluate(()=>window.imageFixture.allow=false);await save().click();await tick();check(await page.evaluate(()=>window.imageFixture.exports.length)===0,mode+' fresh policy');results.push({name:mode+' policy rechecked on Save',pass:true});
  await go(mode);await open(mode);await save().waitFor();await page.evaluate(()=>window.imageFixture.hold=true);await save().click();await page.keyboard.press('Escape');await tick();await page.evaluate(()=>window.imageFixture.held.splice(0).forEach(f=>f()));await tick();check(await page.evaluate(()=>window.imageFixture.exports.length)===0,mode+' late close');results.push({name:mode+' late Save cannot export after close',pass:true});
 }
 for(const action of ['account','replace','verse','remove','unmount']){
  await go();await open('tile');await page.evaluate(a=>window.imageFixture[a](),action);await tick();check(await modal().count()===0,'scope '+action);results.push({name:'Feed '+action+' retires gallery',pass:true});
 }
 await go();await page.locator('.main-media-asset').first().dblclick();await tick();check(await modal().count()===0,'double tap does not open');check(await page.evaluate(()=>window.imageFixture.writes.length)===1,'one like');results.push({name:'existing double tap remains one like without gallery',pass:true});
 await go();await page.locator('.main-media-tile-media').focus();await page.keyboard.press('Enter');await modal().waitFor();await page.evaluate(()=>window.imageFixture.back());await tick();check(await modal().count()===0,'Back');results.push({name:'phone Feed keyboard activation and native Back stack',pass:true});
 for(const width of [360,768,1440]){
  await go('profile',width);await page.evaluate(()=>document.documentElement.style.fontSize='32px');await page.emulateMedia({reducedMotion:'reduce'});await open('profile');const b=await modal().getByRole('button',{name:'Close image',exact:true}).boundingBox();check(b.x>=0&&b.x+b.width<=width&&b.y>=0,'large close');await page.keyboard.press('Tab');check(await page.evaluate(()=>!!document.activeElement.closest('dialog')),'focus trap');await page.screenshot({path:'output/main-images-profile-'+width+'.png'});results.push({name:'actual Profile '+width+' enlarged text / focus isolation / reachable close',pass:true});
 }
 await go('profile');await open('profile');await page.evaluate(()=>window.imageFixture.account());await tick();check(await modal().count()===0,'Profile account');results.push({name:'actual Profile account retirement',pass:true});
 check(errors.length===0,errors.join('\n'));check(external.length===0,external.join('\n'));check(unexpected.length===0,unexpected.join('\n'));
 return {results,pageErrors:errors,externalRequests:external,unexpected,liveWrites:0,proof:'Actual isolated consumers with mock HTTP/export and synthetic gestures; not full app, physical touch, real video playback or OS save.'};
}
