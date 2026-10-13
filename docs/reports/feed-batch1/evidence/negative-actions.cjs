async (page) => {
  await page.goto('http://127.0.0.1:5193/main/feed');
  const json=(r,data,status=200)=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  let likes=0,mode='denied',comments=0;
  await page.route('**/rora/main/feed/posts/reader-1/like',async r=>{likes++; await new Promise(x=>setTimeout(x,220)); if(mode==='lost') await r.abort('failed'); else await json(r,{error:'Mock denied'},403);});
  const card=page.locator('article').filter({has:page.locator('.main-reader-work-trigger')}).first();
  const like=card.locator('.main-recipe-card-actions button').first();
  await like.click(); await like.dispatchEvent('click');
  await page.waitForTimeout(330);
  if(likes!==1 || await like.getAttribute('aria-pressed')!=='false' || !/2 likes/.test(await like.getAttribute('aria-label'))) throw Error(JSON.stringify({likes,pressed:await like.getAttribute('aria-pressed'),label:await like.getAttribute('aria-label')}));
  mode='lost';
  await like.click(); await page.waitForTimeout(600);
  if(likes!==2 || await like.getAttribute('aria-pressed')!=='false') throw Error('uncertain like not reconciled');
  await page.route('**/verses/30/showcase/works/showcase-1/discussion',async r=>{
    if(r.request().method()==='POST') {comments++; await json(r,{message:'Mock membership removed'},403);return;}
    await json(r,{ok:true,threads:[{id:'81',text:'Gallery root',createdAt:'2026-10-10',canManage:false,author:{subaccountId:9,displayName:'Gallery persona',avatar:null},replies:[{id:'82',parentId:'81',text:'Gallery reply',createdAt:'2026-10-11',canManage:true,author:{subaccountId:8,displayName:'My Verse persona',avatar:null}}]}],nextCursor:null,capabilities:{canComment:true,canReply:true}});
  });
  await page.locator('.main-recipe-card.is-showcase').getByRole('button',{name:/comment/}).click();
  const sheet=page.locator('.main-comments-sheet');
  await sheet.getByText('Gallery reply',{exact:true}).waitFor();
  if(await sheet.locator('[data-role="showcase-comment"]').count()!==2 || await sheet.getByRole('button',{name:'Edit',exact:true}).count()!==1) throw Error('native presentation/permissions lost');
  await sheet.getByRole('button',{name:'Reply',exact:true}).click();
  const input=sheet.getByRole('textbox',{name:'Write a reply'});
  await input.fill('Denied reply kept');
  await sheet.getByRole('button',{name:'Send comment'}).click();
  await sheet.getByText('Not sent — text kept',{exact:true}).waitFor();
  if(comments!==1 || await input.inputValue()!=='Denied reply kept') throw Error('denial lost draft');
  await page.screenshot({path:'output/playwright/feed-batch1/showcase-denial.png'});
  await sheet.getByRole('button',{name:'Close',exact:true}).click(); await page.waitForTimeout(300);
  await page.locator('.main-recipe-card.is-showcase').getByRole('button',{name:/comment/}).click(); await page.waitForTimeout(180);
  if(await sheet.getByRole('textbox',{name:'Write a reply'}).inputValue()!=='Denied reply kept') throw Error('reopen lost draft/parent');
  await sheet.getByRole('button',{name:'Clear saved attempt'}).click();
  await sheet.getByRole('button',{name:'Close',exact:true}).click(); await page.waitForTimeout(300);
  return {likes,likeRollback:true,likeLostResponseRead:true,nativeRows:2,managementControls:1,comments,denialDraftAndReplyRetained:true};
}
