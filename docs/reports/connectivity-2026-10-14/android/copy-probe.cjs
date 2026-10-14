async page => {
 page.setDefaultTimeout(10000);
 const results=[], external=[];
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin==='http://127.0.0.1:4186'&&!/^\/(rora|api|verses|uploads|media)(\/|$)/.test(u.pathname))return route.continue();if(u.protocol==='data:')return route.continue();external.push(u.origin+u.pathname);return route.abort('blockedbyclient');});
 await page.routeWebSocket('**/*',ws=>ws.close());
 await page.route('http://127.0.0.1:4186/__availability',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><title>Isolated availability fixture</title><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script></head><body><div id="root"></div><script type="module" src="/output/playwright/connectivity/availabilityFixture.jsx"></script></body></html>'}));
 await page.goto('http://127.0.0.1:4186/__availability');
 await page.locator('[data-testid=projection]').waitFor();
 const set=async(input,online=true)=>{await page.evaluate(({input,online})=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>online});window.dispatchEvent(new Event(online?'online':'offline'));window.__availabilityProbe.setInput(input);},{input,online});await page.waitForFunction(({input})=>{const p=window.__availabilityProbe.projection();return input.success?p.status==='active':input.transport?p.code==='transport_unavailable':p.code===input.code;},{input});};
 const heading=()=>page.locator('#account-state-title').textContent();
 const check=async(name,input,online,expected)=>{await set(input,online);await page.waitForFunction(expected=>document.querySelector('#account-state-title')?.textContent===expected,expected,{timeout:1500}).catch(()=>{});const actual=await heading();const projection=await page.evaluate(()=>window.__availabilityProbe.projection());results.push({name,pass:actual===expected,expected,actual,projection});};
 await check('Captured database503 is a server outage',{status:503,code:'database_unavailable'},true,'Rora is temporarily unavailable');
 const copy=await page.locator('.legal-gate-copy').textContent();results.push({name:'Server failure does not tell connected user to check Wi-Fi',pass:!copy.includes('Check your internet connection')});
 await page.getByRole('button',{name:'Retry',exact:true}).click();await page.waitForFunction(()=>window.__availabilityProbe.projection().retries===1);
 results.push({name:'Retry remains available without sign-out',pass:await page.getByRole('button',{name:'Sign out',exact:true}).count()===0});
 await check('Actual device offline remains distinct',{status:503,code:'database_unavailable'},false,'No internet connection');
 await check('Online event corrects outage wording',{status:503,code:'database_unavailable'},true,'Rora is temporarily unavailable');
 await check('Online unanswered transport remains distinct',{transport:true},true,'Can’t connect to Rora');
 await check('Known backend error',{status:500,code:'backend_error'},true,'Rora is temporarily unavailable');
 await check('Rate limit retains separate message',{status:429,code:'rate_limited'},true,'Please try again shortly');
 await set({status:503,code:'database_unavailable',warm:true});const warm=await page.evaluate(()=>window.__availabilityProbe.projection());results.push({name:'Warm account stays rendered and non-clearing',pass:warm.gate==='render'&&warm.user===30&&!warm.clear});
 await set({status:401,code:'unauthorized'});const anonymous=await page.evaluate(()=>window.__availabilityProbe.projection());results.push({name:'Authoritative401 still requires login',pass:anonymous.gate==='redirect'&&anonymous.clear});
 await set({status:403,code:'account_suspended'});const restricted=await page.evaluate(()=>window.__availabilityProbe.projection());results.push({name:'Authoritative403 remains restricted',pass:restricted.gate==='restricted'&&!restricted.clear});
 await set({success:true});results.push({name:'Authoritative success restores content',pass:await page.getByText('Existing authorized content',{exact:true}).count()===1});
 results.push({name:'No external network request',pass:external.length===0});
 return {atUtc:new Date().toISOString(),results,passed:results.filter(r=>r.pass).length,total:results.length,external};
}
