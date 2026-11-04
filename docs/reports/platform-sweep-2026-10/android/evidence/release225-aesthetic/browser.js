async page => {
 const results=[],errors=[],external=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>{const url=route.request().url();if(!url.startsWith('http://127.0.0.1:5224/')&&!url.startsWith('data:')&&!url.startsWith('blob:')){external.push(url);return route.abort();}return route.continue();});
 const check=(name,pass,detail)=>{results.push({name,pass:Boolean(pass),detail});if(!pass)throw Error(name+': '+JSON.stringify(detail));};
 const open=async(surface,base=false,width=390)=>{
  await page.setViewportSize({width,height:844});
  await page.goto(`http://127.0.0.1:5224/tests/fixtures/sweep225-aesthetic.html?surface=${surface}${base?'&base':''}`);
  await page.waitForFunction(()=>window.aestheticFixture);
  await page.waitForTimeout(650);
 };
 const pull=async(selector,dx=0,dy=180,cancel=false)=>page.locator(selector).first().evaluate((node,{dx,dy,cancel})=>{
  const event=(type,x,y)=>{const e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperty(e,'touches',{value:type==='touchend'||type==='touchcancel'?[]:[{clientX:x,clientY:y}]});node.dispatchEvent(e);};
  event('touchstart',28,200);event('touchmove',28+dx,200+dy);event(cancel?'touchcancel':'touchend',28+dx,200+dy);
 },{dx,dy,cancel});
 for(const base of [true,false]){
  await open('feed',base);await page.waitForSelector('[data-role="phone-feed"]');
  const count=()=>page.evaluate(()=>aestheticFixture.reads.filter(x=>x.url==='/verses/feed').length);
  const before=await count();await pull('[data-role="phone-feed"]');await page.waitForTimeout(850);
  check(`${base?'base':'current'} feed pull`,(await count())===before+(base?0:1),{before,after:await count()});
  await open('profile',base);await page.waitForSelector('[data-role="phone-profile"]');
  const pcount=()=>page.evaluate(()=>aestheticFixture.reads.length);
  const start=await pcount();await pull('[data-role="phone-profile"]');await page.waitForTimeout(850);
  check(`${base?'base':'current'} profile pull`,(await pcount())===start+(base?0:4),{before:start,after:await pcount()});
  await open('shell',base);await page.waitForSelector('[data-role="phone-shell"]');
  const back=await page.evaluate(()=>({handled:aestheticFixture.back(),goesBack:aestheticFixture.goesBack()}));
  check(`${base?'base':'current'} native root Back`,back.handled===!base&&!back.goesBack,back);
  await open('guard',base);await page.evaluate(()=>history.back());await page.waitForTimeout(100);
  check(`${base?'base':'current'} browser boundary`,new URL(page.url()).pathname===(base?'/fixture-origin':'/verse/aesthetics/feed'),page.url());
  await open('focus',base);await page.waitForSelector('[data-role="post-focus-related"]');
  const box=await page.locator('[data-role="post-focus-related"]').boundingBox();
  check(`${base?'base':'current'} related width`,base?box.width<360:Math.abs(box.width-390)<2,box);
  // Actual touch listeners, synthetic coordinates: physical parity is separate.
  await pull('.av-phone-postFocus__drawer',220,1);await page.waitForTimeout(450);
  const close=await page.evaluate(()=>aestheticFixture.intents.some(x=>x.type==='CLOSE_POST_FOCUS'));
  check(`${base?'base':'current'} post swipe Back`,close===!base,close);
 }
 for(const surface of ['feed','profile']){
  await open(surface);const selector=`[data-role="phone-${surface}"]`;
  const before=await page.evaluate(()=>aestheticFixture.reads.length);
  await pull(selector,170,10);await pull(selector,0,180,true);await pull(selector,0,40);await page.waitForTimeout(450);
  check(`${surface} horizontal/cancel/short pull no refresh`,await page.evaluate(()=>aestheticFixture.reads.length)===before);
  await page.evaluate(()=>{aestheticFixture.fail=503;});await pull(selector);await page.waitForTimeout(850);
  check(`${surface} failure stays in place`,await page.locator(selector).count()===1 && await page.locator(`${selector} [role="alert"]`).count()>0);
  check(`${surface} draft preserved`,await page.getByRole('textbox',{name:'Preserved draft'}).inputValue()==='Keep this draft');
  await page.evaluate(()=>{aestheticFixture.fail=0;aestheticFixture.hold=true;});await pull(selector);await page.waitForTimeout(70);
  const held=await page.evaluate(()=>aestheticFixture.reads.length);await pull(selector);await page.waitForTimeout(70);
  check(`${surface} single flight`,await page.evaluate(()=>aestheticFixture.reads.length)===held);
  await page.evaluate(()=>{aestheticFixture.unmount();aestheticFixture.held.forEach(x=>x());});await page.waitForTimeout(150);
  check(`${surface} late response after unmount`,await page.locator(selector).count()===0);
 }
 await open('guard');
 await page.evaluate(()=>aestheticFixture.navigate('/verse/aesthetics/feed/item?postId=71'));await page.waitForTimeout(80);
 await page.evaluate(()=>history.back());await page.waitForTimeout(80);
 check('internal Back returns to feed',new URL(page.url()).pathname==='/verse/aesthetics/feed');
 await page.evaluate(()=>history.back());await page.waitForTimeout(80);
 check('repeated Back remains in Verse',new URL(page.url()).pathname==='/verse/aesthetics/feed');
 await page.evaluate(()=>aestheticFixture.exit());await page.waitForTimeout(80);
 check('explicit Exit leaves Verse',new URL(page.url()).pathname==='/fixture-exit');
 for(const width of [360,768,1440]){
  await open('focus',false,width);await page.waitForSelector('[data-role="post-focus-related"]');
  if(width===360)await page.evaluate(()=>document.documentElement.style.fontSize='32px');
  const box=await page.locator('[data-role="post-focus-related"]').boundingBox();
  check(`related full width ${width}`,Math.abs(box.width-width)<2,box);
 }
 await page.emulateMedia({reducedMotion:'reduce'});await open('focus');
 await pull('.av-phone-postFocus__gallery',220,1);await page.waitForTimeout(100);
 check('carousel retains sideways gesture',await page.evaluate(()=>aestheticFixture.intents.every(x=>x.type!=='CLOSE_POST_FOCUS')));
 await pull('.av-phone-postFocus__drawer',220,1);await page.waitForTimeout(100);
 check('reduced motion swipe returns',await page.evaluate(()=>aestheticFixture.intents.some(x=>x.type==='CLOSE_POST_FOCUS')));
 check('no page errors',errors.length===0,errors);check('no external requests',external.length===0,external);
 check('no unexpected fixture request',await page.evaluate(()=>aestheticFixture.unexpected.length)===0);
 return {results,pageErrors:errors,externalRequests:external,proof:'Actual React consumers and history boundary; mock HTTP; synthetic touch events, not physical touch or full signed-in runtime.'};
}
