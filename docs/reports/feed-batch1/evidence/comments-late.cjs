async (page) => {
  await page.reload();
  let delay=0, sends=0;
  await page.route('**/rora/main/feed/posts/a-0/interactions',async route=>{
    await new Promise(r=>setTimeout(r,delay));
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({interactions:[]})});
  });
  await page.route('**/rora/main/feed/posts/a-0/interaction',async route=>{
    sends++;
    await new Promise(r=>setTimeout(r,200));
    const body=route.request().postDataJSON();
    await route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({comment:{id:'late-proof',text:body.text,createdAt:new Date().toISOString(),userId:1,username:'rora'}})});
  });
  const trigger=page.locator('.main-media-tile').first().getByRole('button',{name:/^\d+ comments?$/});
  await trigger.click();await page.waitForTimeout(350);
  await page.getByRole('button',{name:'Close',exact:true}).click();await page.waitForTimeout(300);
  delay=800;
  await trigger.click();await page.waitForTimeout(100);
  await page.getByRole('textbox',{name:'Write a comment',exact:true}).fill('Acknowledged despite old read');
  await page.getByRole('textbox',{name:'Write a comment',exact:true}).press('Enter');
  await page.waitForTimeout(950);
  const body=await page.locator('.main-comments-sheet .main-mobile-sheet-body').innerText();
  if(!body.includes('Acknowledged despite old read') || body.includes('No comments yet') || sends!==1)throw Error(JSON.stringify({body,sends}));
  await page.evaluate(()=>{const root=document.querySelector('.main-shell-root');root.style.setProperty('--mobile-visible-height','400px');root.style.setProperty('--mobile-keyboard-inset','444px');});
  await page.waitForTimeout(80);
  const keyboard=await page.locator('.main-comments-sheet').evaluate(n=>{const r=n.getBoundingClientRect(),t=n.querySelector('textarea').getBoundingClientRect();return{top:r.top,height:r.height,bottom:r.bottom,composerTop:t.top,composerBottom:t.bottom};});
  await page.screenshot({path:'output/playwright/feed-batch1/comments-keyboard-proxy.png'});
  if(keyboard.height>201 || keyboard.composerBottom>400 || keyboard.composerTop<keyboard.top)throw Error(JSON.stringify(keyboard));
  await page.evaluate(()=>{const root=document.querySelector('.main-shell-root');root.style.removeProperty('--mobile-visible-height');root.style.removeProperty('--mobile-keyboard-inset');});
  return {lateReadPreservedAck:true,sends,keyboard};
}
