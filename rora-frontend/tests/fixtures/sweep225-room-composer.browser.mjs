async page => {
 const results=[],errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{if(!route.request().url().startsWith('http://127.0.0.1:5226/')&&!route.request().url().startsWith('data:')){external.push(route.request().url());return route.abort();}return route.continue();});
 const check=(name,ok,detail)=>{results.push({name,pass:!!ok,detail});if(!ok)throw Error(name+': '+JSON.stringify(detail));};
 const field=()=>page.locator('[data-role="phone-chat-input"]');
 const refresh=()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
 const open=async base=>{await page.goto('http://127.0.0.1:5226/tests/fixtures/sweep225-room-composer.html'+(base?'?base=1':''));await page.locator('[data-role="phone-chat-empty"]').waitFor();};
 const seed=()=>page.evaluate(()=>{roomFixture.rows=[{id:'00000000-0000-4000-8000-000000000002',content:'Private fixture row',sender_subaccount_id:900003,created_at:new Date().toISOString()}];});
 try {
 await page.setViewportSize({width:390,height:844});await open(true);
 const sizes=await page.locator('[data-role="phone-chat-send"]').boundingBox();check('baseline composer control below48',sizes.height<48,sizes);
 await seed();await refresh();await page.getByText('Private fixture row',{exact:true}).waitFor();
 await page.evaluate(()=>{roomFixture.fail=403;});const n=await page.evaluate(()=>roomFixture.calls.length);await refresh();await page.waitForFunction(n=>roomFixture.calls.length>n,n);
 check('baseline denied history retained',await page.getByText('Private fixture row',{exact:true}).count()===1);
 for(const viewport of [{width:390,height:844},{width:360,height:800},{width:768,height:1024}]){
  await page.setViewportSize(viewport);await open(false);await field().fill('keep fixture draft');
  if(viewport.width===360)await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  for(const [mode,top,inset] of [['closed',0,0],['overlay',0,330],['panned',44,286],['restored',0,0]]){
   await page.evaluate(({top,inset})=>{const s=document.querySelector('.rora-verse-runtime').style;s.setProperty('--mobile-visible-top',top+'px');s.setProperty('--mobile-keyboard-inset',inset+'px');},{top,inset});
   await field().focus();
   const bounds=await page.evaluate(()=>{const r=s=>{const a=document.querySelector(s).getBoundingClientRect();return {x:a.x,y:a.y,width:a.width,height:a.height,bottom:a.bottom};};return{form:r('[data-role="phone-chat-composer"]'),input:r('[data-role="phone-chat-input"]'),send:r('[data-role="phone-chat-send"]'),attach:r('[data-role="phone-chat-attach"]'),scrollX:window.scrollX,scrollY:window.scrollY};});
   check(viewport.width+' '+mode+' empty composer visible',Math.abs(bounds.form.bottom-(viewport.height-inset))<2&&bounds.input.y>=top&&bounds.input.bottom<=viewport.height-inset&&bounds.send.height>=48&&bounds.attach.height>=48&&bounds.input.x>=0&&bounds.input.x+bounds.input.width<=bounds.send.x-7,bounds);
   check(viewport.width+' '+mode+' draft retained',await field().inputValue()==='keep fixture draft');
  }
 }
 await page.setViewportSize({width:390,height:844});await open(false);await field().fill('keep denied draft');await seed();await refresh();await page.getByText('Private fixture row',{exact:true}).waitFor();
 await page.evaluate(()=>{roomFixture.fail=500;});await refresh();await page.waitForFunction(()=>roomFixture.calls.filter(c=>c.url==='/verses/chat/messages').length>=3);
 check('transient refresh retains history and draft',await page.getByText('Private fixture row',{exact:true}).count()===1&&await field().inputValue()==='keep denied draft');
 await page.evaluate(()=>{roomFixture.fail=403;});await refresh();await page.getByText('This conversation is restricted.',{exact:true}).waitFor();
 check('denial clears history and disables send without deleting draft',await page.getByText('Private fixture row',{exact:true}).count()===0&&await field().inputValue()==='keep denied draft'&&await field().isDisabled()&&await page.locator('[data-role="phone-chat-send"]').isDisabled());
 await page.evaluate(()=>{roomFixture.fail=0;roomFixture.rows=[];});await page.getByRole('button',{name:'Retry',exact:true}).click();await page.locator('[data-role="phone-chat-empty"]').waitFor();
 check('authorized empty history recovers same draft',await field().isEnabled()&&await field().inputValue()==='keep denied draft');
 await page.evaluate(()=>{roomFixture.hold=true;roomFixture.rows=[{id:'00000000-0000-4000-8000-000000000003',content:'Departed row'}];});await refresh();await page.waitForFunction(()=>roomFixture.held.length===1);
 await page.evaluate(()=>{roomFixture.hold=false;roomFixture.rows=[];roomFixture.room(3);});await page.locator('[data-role="phone-chat-empty"]').waitFor();await page.evaluate(()=>roomFixture.held.splice(0).forEach(f=>f()));
 check('room change ignores delayed previous response',await page.getByText('Departed row',{exact:true}).count()===0);
 await field().fill('second room draft');await page.evaluate(()=>roomFixture.room(2));await page.locator('[data-role="phone-chat-empty"]').waitFor();
 check('room return restores only its own draft',await field().inputValue()==='keep denied draft');
 await page.evaluate(()=>{roomFixture.hold=true;});await refresh();await page.waitForFunction(()=>roomFixture.held.length===1);await page.evaluate(()=>roomFixture.mount(false));await field().waitFor({state:'hidden'});await page.evaluate(()=>roomFixture.held.splice(0).forEach(f=>f()));
 const requests=await page.evaluate(()=>roomFixture.calls.length);await refresh();check('unmount leaves no visible interaction or further read',await page.evaluate(n=>roomFixture.calls.length===n,requests));
 check('no unexpected HTTP',await page.evaluate(()=>roomFixture.unexpected.length===0));
 }catch(e){results.push({name:'failure',pass:false,error:e.message});}
 return {results,errors,external,proof:'Actual React detail, mock HTTP and synthetic viewport insets; no physical IME or full runtime certification.'};
}