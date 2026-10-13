async (page) => {
  let sends=0, readDelay=0;
  await page.route('**/rora/main/feed/posts/a-0/interactions',async route=>{
    if(readDelay) await new Promise(r=>setTimeout(r,readDelay));
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({interactions:[]})});
  });
  await page.route('**/rora/main/feed/posts/a-0/interaction',async route=>{
    sends++;
    await new Promise(r=>setTimeout(r,350));
    const body=route.request().postDataJSON();
    await route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({comment:{id:'comment-1',text:body.text,createdAt:new Date().toISOString(),userId:1,username:'rora',parentCommentId:body.parentCommentId||null}})});
  });
  await page.locator('.main-media-tile').first().getByRole('button',{name:'1 comment',exact:true}).click();
  await page.locator('.main-comments-sheet').waitFor();
  await page.waitForTimeout(300);
  const input=page.getByRole('textbox',{name:'Write a comment',exact:true});
  await input.fill('IME retained');
  await input.dispatchEvent('compositionstart');
  await input.dispatchEvent('keydown',{key:'Enter',code:'Enter',isComposing:true,keyCode:229});
  await page.waitForTimeout(80);
  if(sends) throw Error('IME sent');
  await input.dispatchEvent('compositionend');
  await input.press('Shift+Enter');
  await page.waitForTimeout(70);
  await input.press('Enter');
  if(!await page.locator('.main-pending-comment').count()) throw Error('no optimistic row');
  await input.fill('Newer draft');
  await page.waitForTimeout(450);
  const text=await page.locator('.main-comments-sheet .main-mobile-sheet-body').innerText();
  const draft=await input.inputValue();
  const metrics=await page.locator('.main-comments-sheet').evaluate(n=>({height:n.getBoundingClientRect().height,max:innerHeight/2,composerBottom:n.querySelector('textarea').getBoundingClientRect().bottom}));
  await page.screenshot({path:'output/playwright/feed-batch1/comments.png'});
  if(sends!==1 || !text.includes('IME retained') || draft!=='Newer draft') throw Error(JSON.stringify({sends,text,draft}));
  return {sends,imeGuard:true,ackRetained:true,newerDraftKept:true,metrics};
}
