async (page) => {
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const until=async(fn)=>{for(let i=0;i<60;i++){if(await fn())return;await page.waitForTimeout(50);}throw Error('Timed out waiting for action');};
  let reads=0,likes=0,saves=0,mode='fail';
  await page.route('**/rora/main/feed/posts/reader-1/like',r=>{likes++;return likes===1?r.abort('failed'):r.fulfill({json:{liked:false,likeCount:2}});});
  await page.route('**/verses/20/reader/works/reader-1/save',r=>{saves++;return saves===1?r.abort('failed'):r.fulfill({json:{saved:false}});});
  await page.route('**/rora/main/feed/joined-verses**',r=>{
    reads++;if(mode==='fail')return r.abort('failed');
    const fresh={packetId:'recipe-packet-reader-1',meta:mode==='malformed'?{}:{isSaved:mode==='save'},payload:{stats:{likeCount:mode==='like'?3:2,commentCount:1},actions:[{key:'like',active:mode==='like'}]}};
    return r.fulfill({json:{packets:[fresh],hasMore:false,nextCursor:null}});
  });
  const card=page.locator('.main-recipe-card.is-reader').first();
  await card.getByRole('button',{name:/^Like post/}).click();await until(()=>reads===1);await page.waitForTimeout(80);
  await card.getByRole('button',{name:'Save',exact:true}).click();await until(()=>reads===2);await page.waitForTimeout(80);
  mode='like';await card.getByRole('button',{name:/^Like post/}).click();await until(()=>reads===3);
  await card.getByRole('button',{name:'Unlike post, 3 likes',exact:true}).waitFor();
  mode='malformed';await card.getByRole('button',{name:'Save',exact:true}).click();await until(()=>reads===4);await page.waitForTimeout(80);
  assert(likes===1&&saves===1,'One reconciliation cleared another uncertainty and replayed a write');
  mode='save';await card.getByRole('button',{name:'Save',exact:true}).click();await until(()=>reads===5);
  await card.getByRole('button',{name:'Saved',exact:true}).waitFor();
  assert(await card.getByRole('button',{name:'Unlike post, 3 likes',exact:true}).count()===1,'Save read reset like state');
  assert(likes===1&&saves===1,'Recovery blindly repeated a toggle');
  await card.getByRole('button',{name:/^Unlike post/}).click();await until(()=>likes===2);
  await card.getByRole('button',{name:'Saved',exact:true}).click();await until(()=>saves===2);
  return {reads,likes,saves,noBlindWrites:true,malformedReadKeepsUncertainty:true,likeReadDoesNotClearSave:true,saveReadPreservesLike:true,subsequentIntentionalWrites:true};
}
