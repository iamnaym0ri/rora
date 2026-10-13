async (page) => {
  await page.evaluate(()=>{const r=document.querySelector('.main-shell-root');r.style.removeProperty('--mobile-visible-height');r.style.removeProperty('--mobile-keyboard-inset');});
  await page.evaluate(async()=>{const f=await import('/output/playwright/feed-batch1/inboxFixture.jsx');f.mount();});
  await page.locator('.main-inbox-overlay.is-visible').waitFor(); await page.waitForTimeout(400);
  const read=page.getByRole('button',{name:'Mark all read',exact:true});
  await read.click(); await read.dispatchEvent('click');
  const pending=await read.getAttribute('aria-busy');
  await page.waitForTimeout(650);
  const success=await page.locator('.main-inbox-mark-read.is-success').count();
  await page.screenshot({path:'output/playwright/feed-batch1/inbox-success.png'});
  await page.waitForTimeout(1200);
  await page.evaluate(()=>window.__feedInbox.ok=false);
  await read.click(); await page.waitForTimeout(650);
  const failed=await page.locator('.main-inbox-list').innerText();
  if(await page.locator('.main-inbox-mark-read.is-success').count()) throw Error('false success');
  const refresh=page.getByRole('button',{name:'Refresh inbox',exact:true});
  await refresh.click(); await refresh.dispatchEvent('click');
  const spinning=await refresh.locator('.main-action-spin').count();
  await page.waitForTimeout(650);
  const stopped=await refresh.locator('.main-action-spin').count()===0;
  const probe=await page.evaluate(()=>window.__feedInbox);
  const metrics=await page.locator('.main-inbox-mobile-swipe-handle').evaluate(n=>({width:n.offsetWidth,height:n.offsetHeight,bezel:n.firstChild.offsetHeight}));
  if(probe.reads!==2 || probe.refreshes!==1 || pending!=='true' || success!==1 || !failed.includes('Mock request failed') || !spinning || !stopped) throw Error(JSON.stringify({probe,pending,success,failed,spinning,stopped}));
  return {probe,pending,success,failed,spinning,stopped,metrics};
}
