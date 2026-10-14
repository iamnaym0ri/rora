async page => {
  page.setDefaultTimeout(8000);
  const results=[],blocked=[],errors=[];
  const assert=(condition,name)=>{if(!condition)throw Error(name);results.push({name,pass:true});};
  page.on('pageerror',error=>errors.push(String(error)));
  await page.route('**/*',route=>{const u=new URL(route.request().url());
    if(u.origin==='http://127.0.0.1:4186'&&!/^\/(rora|api|verses|uploads|media|health)(\/|$)/.test(u.pathname))return route.continue();
    if(u.protocol==='data:')return route.continue();blocked.push(u.origin+u.pathname);return route.abort('blockedbyclient');
  });
  await page.routeWebSocket('**/*',ws=>ws.close());
  await page.route('http://127.0.0.1:4186/__service*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta name="csrf-token" content="isolated-fixture-only"><title>Service fixture</title><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script></head><body><div id="root"></div><script type="module" src="/output/playwright/service-errors/serviceFixture.jsx"></script></body></html>'}));
  const modal=page.locator('.rora-service-dialog'), title=modal.locator('h2');
  const reset=async()=>{await page.evaluate(()=>{window.__serviceProbe.reset();Object.defineProperty(navigator,'onLine',{configurable:true,value:true});document.activeElement?.blur();});await modal.waitFor({state:'hidden'});};
  const set=async(path,value)=>page.evaluate(({path,value})=>window.__serviceProbe.set(path,value),{path,value});
  const close=async()=>{await modal.getByRole('button',{name:'Close',exact:true}).click();await modal.waitFor({state:'hidden'});};
  await page.goto('http://127.0.0.1:4186/__service');await page.locator('#read').waitFor();
  const observations=[];
  for(const status of [401,403,422,429]) {
    await page.goto('http://127.0.0.1:4186/__service'); await page.locator('#read').waitFor();
    await set('/fixture/feed',503); await page.locator('#read').click(); await modal.waitFor();
    await set('/fixture/feed',status); await modal.getByRole('button',{name:'Try again',exact:true}).click();
    await page.waitForFunction(()=>window.__serviceProbe.requests.length===2&&!window.__serviceProbe.store.getSnapshot().busy);
    await modal.waitFor({state:'detached'});
    const state=await page.evaluate(()=>({label:document.querySelector('.rora-service-dialog h2')?.textContent||null,inline:document.querySelector('[data-testid=error]')?.textContent,failures:window.__serviceProbe.store.getSnapshot().failures.map(f=>({path:f.ticket.path,status:f.details.status,code:f.details.code})),requests:window.__serviceProbe.requests.map(r=>({path:r.path,method:r.method}))}));
    assert(state.label===null&&state.failures.length===0,`HTTP${status} retained stale outage`);assert(state.requests.length===2&&state.requests.every(r=>r.method==='get'),'Wrong retry requests');observations.push({afterStatus:status,...state});
  }
  return {observations,passed:observations.length};
}