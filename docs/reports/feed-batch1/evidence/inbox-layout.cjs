async (page) => {
  const toggle=page.locator('.is-delete-toggle');
  const color=()=>toggle.evaluate(n=>getComputedStyle(n).color);
  const before=await color(); await toggle.click(); await page.waitForTimeout(220); const active=await color(); await toggle.click(); const after=await color();
  if(before!==after || before===active || await toggle.getAttribute('class').then(s=>s.includes('is-active'))) throw Error(JSON.stringify({before,active,after}));
  await page.evaluate(()=>{window.__feedInbox.ok=true;document.documentElement.style.fontSize='24px'});
  await page.waitForTimeout(120);
  const pills=await page.locator('.main-inbox-tabs').evaluate(n=>({height:n.clientHeight,width:n.clientWidth,scroll:n.scrollWidth,items:[...n.children].map(c=>({text:c.textContent,height:c.clientHeight,width:c.clientWidth,scroll:c.scrollWidth}))}));
  if(pills.items.length!==6 || pills.scroll>pills.width || pills.items.some(p=>p.scroll>p.width)) throw Error(JSON.stringify(pills));
  await page.getByRole('button',{name:'Mark all read',exact:true}).click(); await page.waitForTimeout(820);
  const green=await page.locator('.main-inbox-mark-read.is-success').evaluate(n=>getComputedStyle(n).color);
  if(green!=='rgb(112, 181, 139)') throw Error(green);
  await page.screenshot({path:'output/playwright/feed-batch1/inbox-large-text.png'});
  await page.evaluate(()=>document.documentElement.style.fontSize='');
  await page.locator('.main-inbox-head-actions .is-close').click(); await page.waitForTimeout(380);
  return {before,active,after,pills,green};
}
