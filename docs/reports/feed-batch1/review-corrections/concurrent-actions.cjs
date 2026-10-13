async (page) => {
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const until=async(fn)=>{for(let i=0;i<60;i++){if(await fn())return;await page.waitForTimeout(50);}throw Error('Timed out waiting for action');};
  let reads=0,likes=0,saves=0,posts=0,releaseLikeRead,releaseCommentRead;
  const oldLike=new Promise(r=>releaseLikeRead=r),oldComment=new Promise(r=>releaseCommentRead=r);
  await page.route('**/rora/main/feed/posts/reader-1/like',async r=>{likes++;await r.abort('failed');});
  await page.route('**/verses/20/reader/works/reader-1/save',r=>{saves++;return r.fulfill({json:{saved:true}});});
  await page.route('**/rora/main/feed/joined-verses**',async r=>{
    const read=++reads;if(read===1)await oldLike;if(read===2)await oldComment;
    const fresh={packetId:'recipe-packet-reader-1',meta:{isSaved:false},payload:{stats:{likeCount:read===1?3:2,commentCount:read===1?1:read===2?2:3,shareCount:0},actions:[{key:'like',active:read===1}]}};
    await r.fulfill({json:{packets:[fresh],hasMore:false,nextCursor:null}});
  });
  await page.route('**/verses/20/reader/works/reader-1/discussion*',r=>{
    if(r.request().method()==='POST') {posts++;const body=r.request().postDataJSON();return r.fulfill({json:{ok:true,comment:{id:'count-ack-'+posts,text:body.text,parentId:null,createdAt:new Date().toISOString(),canManage:true,author:{subaccountId:81,displayName:'Verse persona'}}}});}
    return r.fulfill({json:{ok:true,threads:[],nextCursor:null,capabilities:{canComment:true,canReply:true}}});
  });
  const card=page.locator('.main-recipe-card.is-reader').first();
  await card.getByRole('button',{name:/^Like post/}).click();await until(()=>reads===1);
  await card.getByRole('button',{name:'Save',exact:true}).click();await card.getByRole('button',{name:'Saved',exact:true}).waitFor();
  await card.getByRole('button',{name:/comment/}).click();
  const sheet=page.locator('.main-comments-sheet'),input=sheet.getByRole('textbox',{name:'Write a comment',exact:true});
  await input.fill('First count acknowledgment');await input.press('Enter');await until(()=>reads===2);
  await input.fill('Second count acknowledgment');await input.press('Enter');await until(()=>reads===3);
  await sheet.getByText('Second count acknowledgment',{exact:true}).waitFor();
  releaseCommentRead();releaseLikeRead();await page.waitForTimeout(150);
  await page.keyboard.press('Escape');await sheet.waitFor({state:'detached'});
  assert(await card.getByRole('button',{name:'Saved',exact:true}).count()===1,'Old count/like read overwrote Saved');
  assert(await card.getByRole('button',{name:'Unlike post, 3 likes',exact:true}).count()===1,'Comment read overwrote like acknowledgment');
  assert(await card.getByRole('button',{name:'3 comments, open comments',exact:true}).count()===1,'Old count/like read overwrote newer comment acknowledgment');
  assert(likes===1&&saves===1&&posts===2,'Duplicate action write');
  return {reads,likes,saves,posts,final:{saved:true,liked:true,likes:3,comments:3},olderCommentReadRetired:true,unrelatedFieldsPreserved:true};
}
