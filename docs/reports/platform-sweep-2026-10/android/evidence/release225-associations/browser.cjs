async page => {
 const errors=[],blocked=[],results=[];let writes=0;
 const assert=(value,message)=>{if(!value)throw Error(message);};
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin==='http://127.0.0.1:5214'&&!/^\/(verses|rora|auth)\//.test(u.pathname))return route.continue();blocked.push(u.pathname);return route.abort();});
 const open=async(query='runtime&cold',width=390,large=false)=>{await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:large?'reduce':'no-preference'});await page.goto('http://127.0.0.1:5214/tests/fixtures/sweep225-entry.html?'+query);if(large)await page.evaluate(()=>document.documentElement.style.fontSize='200%');await page.getByRole('button',{name:'Enter fixture',exact:true}).click();await page.waitForFunction(()=>window.fixturePending().length>0);};
 const kind=async value=>{await page.locator('[data-entry-kind='+value+']').waitFor();};
 const resolve=async(identity,verseId=900010)=>{await page.evaluate(data=>window.fixtureResolve(data),{verseId,identity});await page.waitForFunction(id=>window.fixturePending().some(x=>x.url==='/verses/enter/'+id),verseId);};
 const finish=async()=>{writes+=await page.evaluate(()=>window.fixtureWrites);};
 for(const recipeKey of ['reader','channel_hub','showcase_wall'])for(const large of [false,true]){
  await open('runtime&cold',large?360:390,large);await kind('neutral');assert(await page.locator('.vej-title').innerText()==='Verse','slug exposed');
  await resolve({name:'Canonical '+recipeKey,nativeFontFamily:'Georgia, serif',recipeKey});await kind(recipeKey);
  const geometry=await page.locator('[data-role=verse-entry-loading]').evaluate(n=>({width:n.clientWidth,overflow:n.scrollWidth>n.clientWidth+1,font:getComputedStyle(n.querySelector('.vej-title')).fontFamily,animation:getComputedStyle(n.querySelector('.vej-arrival i')).animationName}));
  assert(!geometry.overflow&&geometry.font.includes('Georgia'),'geometry/font');if(large)assert(geometry.animation==='none','reduced motion');
  await page.screenshot({path:'output/playwright/sweep225-associations/'+recipeKey+(large?'-large':'')+'.png'});
  await page.evaluate(()=>window.fixtureResolve(null,403));await page.getByRole('alert').waitFor();assert(await page.locator('[data-role=verse-entry-loading]').count()===0,'recipe metadata bypassed refusal');
  assert((await page.evaluate(()=>window.fixtureRequests)).filter(x=>x.method==='post').length===1,'automatic retry');
  await page.getByRole('button',{name:'Leave Verse',exact:true}).click();await page.getByText('Fixture Verse list',{exact:true}).waitFor();
  await finish();results.push({case:'cold canonical recipe, native font, refusal/Leave',recipeKey,large,geometry});
 }
 for(const recipeKey of [null,undefined,'unknown_recipe']){
  await open('runtime&recipe=reader');await kind('reader');await resolve({name:'Current title',nativeFontFamily:'Georgia, serif',recipeKey});await kind('neutral');assert(await page.locator('.vej-title').innerText()==='Current title','canonical name lost');await finish();results.push({case:'warm recipe retired by unavailable canonical metadata',recipeKey:recipeKey===undefined?'omitted':recipeKey});
 }
 await open('runtime&recipe=reader');await kind('reader');await resolve({name:'Current hub',recipeKey:'channel_hub'});await kind('channel_hub');
 await page.evaluate(()=>window.fixtureEnter('next-target',null));await page.waitForFunction(()=>window.fixturePending().some(x=>x.url==='/verses/resolve/next-target'));await kind('neutral');
 await page.evaluate(()=>window.fixtureResolve({verse:{name:'Late previous content'}}));await kind('neutral');
 await page.evaluate(()=>window.fixtureResolve({verseId:900012,identity:{name:'Next gallery',recipeKey:'showcase_wall'}}));await page.waitForFunction(()=>window.fixturePending().some(x=>x.url==='/verses/enter/900012'));await kind('showcase_wall');
 assert((await page.evaluate(()=>window.fixtureRequests)).filter(x=>x.method==='post').length===2,'stale/duplicate entry dispatch');await finish();results.push({case:'canonical replaces warm; route replacement retires presentation and ignores late entry'});
 await open();await page.evaluate(()=>window.fixtureEnter('next-target',null));await page.waitForFunction(()=>window.fixturePending().length===2);
 await page.evaluate(()=>window.fixtureResolve({verseId:900011,identity:{name:'Stale resolver',recipeKey:'reader'}}));await kind('neutral');assert(await page.locator('.vej-title').innerText()==='Verse','stale resolver applied');
 await page.evaluate(()=>window.fixtureLeave());await page.getByText('Fixture closed',{exact:true}).waitFor();assert((await page.evaluate(()=>window.fixturePending()))[0].aborted,'unmount failed abort');
 await page.evaluate(()=>window.fixtureResolve({verseId:900012,identity:{name:'Late resolver',recipeKey:'showcase_wall'}}));assert(await page.locator('[data-role=verse-entry-loading]').count()===0,'late unmount remount');await finish();results.push({case:'stale resolver and unmount ignore late recipe/title'});
 await open('runtime&recipe=aesthetic');await kind('aesthetic');await resolve(null,1);await kind('aesthetic');assert(await page.locator('.vej-title').innerText()==='Aesthetic Verse','predefined changed');await finish();results.push({case:'predefined identity omission preserves declared Aesthetic'});
 const payloads=[];for(const file of ['apple-app-site-association','assetlinks.json'])payloads.push(await page.evaluate(async file=>{const response=await fetch('/.well-known/'+file,{redirect:'error'});const bytes=await response.arrayBuffer();const digest=await crypto.subtle.digest('SHA-256',bytes);return {file,status:response.status,redirected:response.redirected,sha256:[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join(''),json:JSON.parse(new TextDecoder().decode(bytes))};},file));
 assert(payloads[0].sha256==='ef68f6b2683b5288e5ebababb71255df4638daf8bd70bb0bd257a4648c8728e2','AASA bytes');assert(payloads[1].sha256==='d73a6d9c4aba05b7230d55bbe6074c370c228e36fd0dcbe6dcb92ab5f95e6171','assetlinks bytes');assert(payloads.every(x=>x.status===200&&!x.redirected),'local delivery');
 results.push({case:'local Vite serves exact public bytes, without redirects or SPA fallback',payloads});
 assert(!errors.length&&!blocked.length&&!writes,'errors/external/writes '+JSON.stringify({errors,blocked,writes}));
 return {results,errors,blocked,writes,physicalProof:false,proof:'actual VerseNav with mocked HTTP and local public-file delivery; Vercel routing checked as source, no hosting proof'};
}
