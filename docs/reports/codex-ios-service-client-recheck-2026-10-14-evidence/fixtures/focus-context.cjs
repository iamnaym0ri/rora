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
 return await (async page => {
  const checks = [];
  const assert = (ok, message) => { if (!ok) throw Error(message); checks.push(message); };
  const modal = page.locator('.rora-service-dialog');
  const fresh = async (outcome = 503) => {
    await page.goto('http://127.0.0.1:4186/__service'); await page.locator('#read').waitFor();
    await page.evaluate(value => window.__serviceProbe.set('/fixture/feed', value), outcome);
  };
  const settled = () => page.waitForFunction(() => document.querySelector('.rora-service-dialog')?.contains(document.activeElement));
  const dismissed = async () => { await modal.waitFor({ state: 'detached' }); await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))); };
  for (const action of ['Escape', 'Close', 'scrim', 'Back', 'recovery']) {
    await fresh(); await page.locator('#read').click(); await modal.waitFor(); await settled();
    await page.evaluate(value => { window.__focusPhase = value; }, action);
    if (action === 'Escape') await page.keyboard.press('Escape');
    if (action === 'Close') await modal.getByRole('button', { name: 'Close', exact: true }).click();
    if (action === 'scrim') await page.locator('.rora-service-layer').click({ position: { x: 4, y: 4 } });
    if (action === 'Back') await page.evaluate(async () => (await import('/src/platform/backStack.js')).dismissNativeTop());
    if (action === 'recovery') {
      await page.evaluate(() => window.__serviceProbe.set('/fixture/feed', 200));
      await modal.getByRole('button', { name: 'Try again', exact: true }).click();
    }
    await dismissed(); assert(await page.locator('#read').evaluate(n => n === document.activeElement), 'Pointer ' + action + ' restores live trigger without prefocus');
    assert(await page.locator('#root').evaluate(n => !n.inert), action + ' releases background');
  }
  await fresh(); await page.locator('#read').click(); await modal.waitFor(); await settled(); await modal.getByRole('button', { name: 'Close', exact: true }).click(); await dismissed();
  await page.evaluate(() => { window.__focusPhase = 'reopen'; });
  await page.locator('.rora-service-resume').click(); await modal.waitFor(); await settled(); await page.keyboard.press('Escape'); await dismissed();
  assert(await page.locator('.rora-service-resume').evaluate(n => n === document.activeElement), 'Reopened notice returns to its live status control');
  await fresh(); await page.locator('#read').click(); await modal.waitFor(); await settled();
  await page.evaluate(() => { window.__focusPhase = 'new-focus'; });
  await page.evaluate(() => {
    const other = document.createElement('button'); other.id = 'new-focus'; other.textContent = 'Current context'; document.querySelector('#fixture-background').append(other);
    const root = document.querySelector('#root');
    const observer = new MutationObserver(() => { if (!root.inert) { observer.disconnect(); other.focus(); } });
    observer.observe(root, { attributes: true, attributeFilter: ['inert'] });
  });
  await page.keyboard.press('Escape'); await dismissed();
  assert(await page.locator('#new-focus').evaluate(n => n === document.activeElement), 'Exit does not steal newer live focus');
  await fresh('hold'); await page.locator('#read').click();
  await page.evaluate(() => { window.__focusPhase = 'typing'; });
  await page.waitForFunction(() => window.__serviceProbe.held.has('/fixture/feed'));
  const draft = page.getByRole('textbox', { name: 'Draft', exact: true }); await draft.focus(); await draft.evaluate(n => n.setSelectionRange(2, 5));
  await page.evaluate(() => window.__serviceProbe.held.get('/fixture/feed')(503));
  await page.waitForFunction(() => window.__serviceProbe.store.getSnapshot().failures.length === 1);
  assert(await modal.count() === 0 && await draft.evaluate(n => document.activeElement === n && n.selectionStart === 2 && n.selectionEnd === 5), 'Late response preserves newer typing and selection');
  await draft.evaluate(n => n.blur()); await modal.waitFor(); await settled(); await page.keyboard.press('Escape'); await dismissed();
  assert(await page.locator('#read').evaluate(n => n !== document.activeElement), 'Interrupted activation cannot reclaim its old trigger');
  await fresh('hold'); await page.locator('#read').click(); await page.waitForFunction(() => window.__serviceProbe.held.has('/fixture/feed'));
  await page.evaluate(() => { window.__focusPhase = 'detached'; });
  await page.evaluate(() => { document.querySelector('#read').remove(); window.__serviceProbe.held.get('/fixture/feed')(503); });
  await modal.waitFor(); await settled(); await page.keyboard.press('Escape'); await dismissed();
  assert(await page.evaluate(() => document.activeElement === document.body), 'Detached activation never restores a stale node');
  await fresh(200); await page.locator('#read').click();
  await page.evaluate(() => { window.__focusPhase = 'old-click'; });
  await page.waitForFunction(() => document.querySelector('[data-testid=content]').textContent === 'Recovered content');
  await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(20);
  await page.evaluate(async () => { window.__serviceProbe.set('/fixture/feed', 503); await window.__serviceProbe.load(); });
  await modal.waitFor(); await settled(); await page.keyboard.press('Escape'); await dismissed();
  assert(await page.locator('#read').evaluate(n => n !== document.activeElement), 'Background read cannot borrow an old unrelated click');
  await fresh(); await page.locator('#read').click(); await modal.waitFor(); await settled();
  await page.evaluate(() => { window.__focusPhase = 'session'; });
  await page.evaluate(() => window.__serviceProbe.sessionReset()); await dismissed();
  assert(await page.locator('#read').evaluate(n => n !== document.activeElement), 'Session change retires activation focus');
  return { checks, passed: checks.length };
}
)(page); }