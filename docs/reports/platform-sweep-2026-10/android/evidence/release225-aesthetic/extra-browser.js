async page=>{
 const results=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 const check=(name,pass,detail)=>{results.push({name,pass:!!pass,detail});if(!pass)throw Error(name+JSON.stringify(detail));};
 const open=async(surface,base=false)=>{await page.setViewportSize({width:390,height:844});await page.goto(`http://127.0.0.1:5224/tests/fixtures/sweep225-aesthetic.html?surface=${surface}${base?'&base':''}`);await page.waitForTimeout(650);};
 const gesture=async(selector,pointer=false)=>page.locator(selector).first().evaluate((n,pointer)=>{
  const touch=(type,x)=>{const e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperty(e,'touches',{value:type==='touchend'?[]:[{clientX:x,clientY:240}]});n.dispatchEvent(e);};
  if(pointer)n.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',clientX:28,clientY:240}));
  touch('touchstart',28);touch('touchmove',228);
  if(pointer)n.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',clientX:228,clientY:240}));
  touch('touchend',228);
 },pointer);
 for(const base of [true,false]){
  await open('focus',base);await gesture('.av-phone-postFocus__drawer',true);await page.waitForTimeout(450);
  const intents=await page.evaluate(()=>aestheticFixture.intents.filter(x=>x.type==='CLOSE_POST_FOCUS'));
  check(`${base?'base':'current'} touch+pointer emits one close`,intents.length===1,intents);
  check(`${base?'base':'current'} return destination`,base?intents[0].payload?.forcePhoneTab==='explore':!intents[0].payload?.forcePhoneTab,intents);
 }
 await open('shell');await page.evaluate(()=>{
  const modal=document.createElement('div');modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.textContent='Fixture modal';
  modal.addEventListener('keydown',e=>{if(e.key==='Escape')modal.remove();});document.body.append(modal);aestheticFixture.back();
 });
 check('root Back closes an unregistered top modal first',await page.getByRole('dialog').count()===0);
 check('root remains after modal closes',await page.locator('[data-role="phone-shell"]').count()===1);
 await open('focus');await page.getByRole('button',{name:'Post actions',exact:true}).click();
 await gesture('.av-phone-postFocus__drawer');await page.waitForTimeout(400);
 check('sheet prevents page swipe',await page.evaluate(()=>aestheticFixture.intents.every(x=>x.type!=='CLOSE_POST_FOCUS')));
 await page.keyboard.press('Escape');
 for(const surface of ['feed','profile']){
  await open(surface);
  const selector=`[data-role="phone-${surface}"]`;
  check(`${surface} positive post before refusal`,await page.locator('img[src*="sweep225-showcase"]').count()>0);
  await page.evaluate(()=>{aestheticFixture.fail=403;});
  await page.locator(selector).evaluate(n=>{for(const [type,y]of[['touchstart',200],['touchmove',390],['touchend',390]]){const e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperty(e,'touches',{value:type==='touchend'?[]:[{clientX:60,clientY:y}]});n.dispatchEvent(e);}});
  await page.waitForTimeout(800);
  check(`${surface} denied refresh removes previously visible post`,await page.locator('img[src*="sweep225-showcase"]').count()===0);
  check(`${surface} denied refresh preserves draft`,await page.getByRole('textbox',{name:'Preserved draft'}).inputValue()==='Keep this draft');
 }
 await open('focus');await page.locator('[data-role="post-focus-related"]').scrollIntoViewIfNeeded();
 await page.screenshot({path:'C:/rw/main-b4/output/playwright/sweep225-aesthetic-related.png'});
 check('no page errors',errors.length===0,errors);
 return {results,errors,physical:false};
}
