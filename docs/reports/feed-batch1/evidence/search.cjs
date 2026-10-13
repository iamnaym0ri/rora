async (page) => {
  await page.route('**/rora/main/users/search?*', async route => {
    const q = new URL(route.request().url()).searchParams.get('q');
    if (q === 'slow') await new Promise(resolve=>setTimeout(resolve,800));
    const users = q === 'none' ? [] : Array.from({length:24},(_,i)=>({userId:100+i,username:`${q}${i}`,displayName:`Person ${i}`,profilePicture:null}));
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({users})});
  });
  await page.getByRole('textbox',{name:'Search users',exact:true}).fill('person');
  await page.waitForFunction(()=>document.querySelectorAll('.main-mobile-search-results button').length>=24);
  const metrics = await page.locator('.main-mobile-search-results').evaluate(node=>{
    node.scrollTop=node.scrollHeight;
    const handle = document.querySelector('.main-mobile-sheet-handle');
    const close = document.querySelector('.main-subtle-close');
    return {height:node.clientHeight,total:node.scrollHeight,scroll:node.scrollTop,handleHeight:handle.offsetHeight,handleColor:getComputedStyle(handle).backgroundColor,closeColor:getComputedStyle(close).color};
  });
  await page.screenshot({path:'output/playwright/feed-batch1/search-long.png'});
  await page.getByRole('textbox',{name:'Search users',exact:true}).fill('slow');
  await page.waitForTimeout(200);
  await page.getByRole('textbox',{name:'Search users',exact:true}).fill('fast');
  await page.waitForTimeout(1000);
  const text = await page.locator('.main-mobile-search-results').innerText();
  if (text.includes('slow') || !text.includes('fast23')) throw new Error('stale search or incomplete list');
  return {metrics, staleRejected:true,completeList:true};
}
