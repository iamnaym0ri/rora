async page => {
 const results=[], errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
 const assert=(yes,message)=>{if(!yes)throw Error(message);};
 const go=async(query='',width=390)=>{await page.setViewportSize({width,height:844});await page.goto('http://127.0.0.1:5194/tests/fixtures/sweep225-feed.html'+query);await page.locator(query.includes('profile')?'.main-profile-section':'.main-packet-list').waitFor();await page.waitForTimeout(70);};
 const pull=async({dx=0,dy=160,cancel=false,target=null,multi=false,release=true}={})=>page.evaluate(o=>{
  const root=document.querySelector('.main-packet-list')||document.querySelector('.main-profile-section');
  const node=o.target?root.querySelector(o.target):root.querySelector('.main-feed-pull-content')||root;
  const event=(type,x,y)=>{const touch=new Touch({identifier:1,target:node,clientX:x,clientY:y});node.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'||type==='touchcancel'?[]:o.multi?[touch,touch]:[touch],changedTouches:[touch]}));};
  event('touchstart',100,150);event('touchmove',100+o.dx,150+o.dy);if(o.release)event(o.cancel?'touchcancel':'touchend',100+o.dx,150+o.dy);
 },{dx,dy,cancel,target,multi,release});
 const pending=()=>page.evaluate(()=>window.fixturePending.length);
 const settle=()=>page.waitForFunction(()=>!document.querySelector('.main-profile-pull-indicator.is-refreshing'));
 await go();
 const geometry=await page.locator('.main-packet-list').evaluate(n=>({height:n.clientHeight,total:n.scrollHeight,scrollbar:getComputedStyle(n).scrollbarWidth,webkit:getComputedStyle(n,'::-webkit-scrollbar').display}));
 assert(geometry.total>geometry.height&&geometry.scrollbar==='none'&&geometry.webkit==='none','scrollbar/scroll owner');
 await pull();await page.waitForFunction(()=>window.fixturePending.length===1);
 await page.waitForTimeout(850);assert(await page.locator('[aria-label="Refreshing feed"]').count()===1,'spinner ends before response');
 assert(await page.locator('[id="main-feed-packet-feed-fixture-1-0"]').count()===1,'cached content removed');
 await pull();assert(await pending()===1,'duplicate refresh');
 const held=await page.locator('.main-packet-list').evaluate(n=>({pull:n.style.getPropertyValue('--profile-pull'),transform:getComputedStyle(n.querySelector('.main-feed-pull-content')).transform,body:document.scrollingElement.scrollTop}));
 await page.evaluate(()=>window.fixtureResolve());await settle();await page.waitForFunction(()=>document.querySelector('[id="main-feed-packet-feed-fixture-2-0"]'));
 results.push({case:'pending keeps spinner and old cards; one fresh read; new cards settle',geometry,held});
 for(const input of [{dy:70},{dx:150,dy:25},{dy:-90},{cancel:true},{multi:true},{target:'button'}]){await page.waitForTimeout(550);await pull(input);assert(await pending()===0,'invalid gesture dispatched');}
 await page.locator('.main-packet-list').evaluate(n=>n.scrollTop=200);await pull();assert(await pending()===0,'mid-list dispatched');
 await page.locator('.main-packet-list').evaluate(n=>n.scrollTop=0);results.push({case:'short/horizontal/up/cancel/multi/control/scrolled excluded'});
 await page.waitForTimeout(550);await pull();await page.waitForFunction(()=>window.fixturePending.length===1);await page.evaluate(()=>window.fixtureReject());await settle();
 assert(await page.getByText('Could not refresh this feed. Pull down to try again.').count()===1,'offline error absent');
 assert(await page.locator('[id="main-feed-packet-feed-fixture-2-0"]').count()===1,'offline lost cards');
 await page.waitForTimeout(550);await pull();await page.waitForFunction(()=>window.fixturePending.length===1);await page.evaluate(()=>window.fixtureResolve(3));await settle();
 results.push({case:'network failure retains cards; explicit retry succeeds'});
 await page.waitForTimeout(550);await pull();await page.waitForFunction(()=>window.fixturePending.length===1);await page.evaluate(()=>window.fixtureReject(403));await page.locator('[data-feed-access-denied="true"]').waitFor();
 assert(await page.locator('.main-feed-packet-shell').count()===0,'denial retained projection');results.push({case:'403 clears cards and pull listener surface'});
 await go('?empty');await pull();await page.waitForFunction(()=>window.fixturePending.length===1);await page.evaluate(()=>window.fixtureResolve(4,2));await settle();assert(await page.locator('.main-feed-packet-shell').count()===2,'empty refresh');results.push({case:'empty feed can refresh'});
 await go();await pull();await page.waitForFunction(()=>window.fixturePending.length===1);await page.evaluate(()=>window.fixtureUnmount());await page.evaluate(()=>window.fixtureResolve(5));await page.waitForTimeout(850);assert(await page.locator('.main-feed-section').count()===0,'unmount stale render');results.push({case:'unmount retires pending response'});
 await go('',1280);await pull();assert(await pending()===0,'desktop pull installed');assert(await page.locator('.main-packet-list').evaluate(n=>getComputedStyle(n).scrollbarWidth)==='none','desktop scrollbar');results.push({case:'desktop scrollbar hidden; no pull handler'});
 for(const query of ['', '?look']){await go(query);const b=page.getByRole('button',{name:'Back to conversations'});const style=await b.evaluate(n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return{width:r.width,height:r.height,border:s.borderTopWidth,radius:s.borderRadius,background:s.backgroundColor};});assert(style.width===48&&style.height===48&&style.border==='0px'&&style.radius==='0px'&&style.background==='rgba(0, 0, 0, 0)','DM back geometry');await b.click();assert(await page.evaluate(()=>window.fixtureBacks)===1,'back callback');results.push({case:'plain DM Back '+query,style});}
 await go('?profile');await pull();await page.waitForFunction(()=>window.fixturePending.length===1);assert(await page.locator('.main-profile-pull-indicator.is-refreshing').count()===1,'profile shared behavior');await page.evaluate(()=>window.fixtureResolve());await settle();results.push({case:'profile shared gesture preserved'});
 assert(errors.length===0,'page errors '+errors.join(';'));assert(await page.evaluate(()=>window.fixtureWrites)===0,'unexpected mutation');
 return {results,errors,physicalProof:false,proof:'actual FeedSection; shared Profile hook; DM header CSS wrapper'};
}
