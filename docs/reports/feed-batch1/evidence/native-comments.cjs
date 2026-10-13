async (page) => {
  if(await page.locator('.main-comments-sheet').count()) { await page.locator('.main-comments-sheet').getByRole('button',{name:'Close',exact:true}).click(); await page.waitForTimeout(300); }
  const reads = [], sends = [];
  let committed = null, canComment = true;
  const sendJson = (route, data, status=200) => route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  await page.route('**/verses/20/reader/works/*/discussion*', async route => {
    const req=route.request(), url=new URL(req.url());
    if(req.method()==='POST') {
      const body=req.postDataJSON(), key=req.headers()['idempotency-key'];
      sends.push({body,key,path:url.pathname});
      if(!body.operationId || body.operationId!==key) throw Error('unpaired native operation');
      await new Promise(resolve=>setTimeout(resolve,250));
      committed={id:'native-ack-1',text:body.text,parentId:body.parentId||null,createdAt:new Date().toISOString(),canManage:true,author:{subaccountId:81,displayName:'Reader persona',avatar:null}};
      await route.abort('failed'); return;
    }
    reads.push(url.pathname+url.search);
    const threads=url.searchParams.has('cursor') || committed ? [{id:'native-root',text:'Existing native thread',createdAt:'2026-10-10',canManage:false,author:{subaccountId:82,displayName:'Verse member'},replies:[]},...(committed?[committed]:[])] : [];
    await sendJson(route,{ok:true,threads,nextCursor:threads.length?null:'filtered-page',capabilities:{canComment,canReply:canComment}});
  });
  await page.route('**/rora/main/actions/main_comment/*',route=>sendJson(route,{state:'committed',committed:true,result:{interaction:{id:committed.id,postId:'reader-1',text:committed.text,parentCommentId:committed.parentId,createdAt:committed.createdAt,username:'DO-NOT-USE-MAIN-PERSONA',pfp:'main-avatar'}}}));
  const card=page.locator('article').filter({has:page.locator('.main-reader-work-trigger')}).first();
  await card.getByRole('button',{name:/comment/}).click();
  const sheet=page.locator('.main-comments-sheet');
  await sheet.getByText('Existing native thread',{exact:true}).waitFor();
  if(!reads.some(path=>path.endsWith('?cursor=filtered-page'))) throw Error('did not advance empty filtered page');
  const input=sheet.getByRole('textbox',{name:'Write a comment',exact:true});
  await input.fill('Recovered native text');
  await sheet.getByRole('button',{name:'Send comment',exact:true}).click();
  await page.locator('.main-pending-comment').waitFor();
  await page.locator('.main-pending-comment').evaluate(n=>n.parentElement.dataset.pendingProof='same-row');
  await input.fill('New native draft');
  await page.waitForTimeout(1000);
  if(sends.length!==1) throw Error('duplicate native POST');
  const content=await sheet.innerText();
  if(content.includes('DO-NOT-USE-MAIN-PERSONA') || !content.includes('Reader persona')) throw Error('native persona not hydrated');
  if(await sheet.getByText('Recovered native text',{exact:true}).count()!==1 || await input.inputValue()!=='New native draft') throw Error('ack duplicate or draft lost');
  if(!await sheet.locator('[data-pending-proof="same-row"]').count()) throw Error('ack replaced outer row');
  await page.screenshot({path:'output/playwright/feed-batch1/native-comments.png'});
  await sheet.getByRole('button',{name:'Close',exact:true}).click();
  await page.waitForTimeout(300);
  canComment=false;
  await card.getByRole('button',{name:/comment/}).click();
  await page.waitForTimeout(250);
  if(!await sheet.getByRole('button',{name:'Send comment',exact:true}).isDisabled()) throw Error('Reader write capability ignored');
  if(!await sheet.getByText('Existing native thread',{exact:true}).count()) throw Error('disabled writing hid readable comments');
  await sheet.getByRole('button',{name:'Close',exact:true}).click();
  await page.waitForTimeout(300);
  return {sends:sends.length,pairedId:true,emptyPageAdvanced:true,sameAckRow:true,nativePersona:true,newerDraftPreserved:true,disabledWriteReadable:true,reads};
}
