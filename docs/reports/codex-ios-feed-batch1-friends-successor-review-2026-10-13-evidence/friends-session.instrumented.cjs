async (page) => {
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  await page.route('**/rora/main/friends-corner',r=>r.fulfill({json:{friends:Array.from({length:10},(_,i)=>({userId:900+i,username:`friend${i}`,displayName:`Friend ${i}`,recentVerses:[],unseenCount:0}))}}));
  await page.route('**/rora/main/pullUser',r=>r.fulfill({json:{fUser:{id:902,username:'friend2',canOpenProfile:true}}}));
  await page.reload();await page.locator('.main-feed-section').waitFor();
  await page.getByRole('button',{name:'Open Friends Corner'}).click();
  const list=page.locator('.main-feed-mobile-friends-sheet .main-friends-list'),sheet=page.locator('.main-friends-sheet');
  await list.waitFor();await list.evaluate(n=>Promise.all(n.closest('.main-friends-sheet').getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
  const key=await list.evaluate(n=>{n.scrollTop=120;return window.history.state?.key||'default';});
  await list.getByRole('button',{name:"Open Friend 2's profile",exact:true}).click();await page.waitForURL('**/profile/friend2');
  await page.evaluate(()=>{const s=document.createElement('style');s.id='review-session-zero';s.textContent='.main-feed-mobile-friends-sheet .main-friends-list{height:0!important;max-height:0!important;min-height:0!important;overflow:hidden!important}';document.head.append(s);});
  await page.evaluate(()=>{
    window.__sessionScrollWrites=[];const d=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop');
    Object.defineProperty(Element.prototype,'scrollTop',{...d,set(value){d.set.call(this,value);if(this.matches?.('.main-friends-list'))window.__sessionScrollWrites.push({value,actual:d.get.call(this),connected:this.isConnected,height:this.clientHeight,total:this.scrollHeight,stack:new Error().stack?.slice(0,1000)});}});
  });
  await page.goBack();await sheet.waitFor();assert(await list.evaluate(n=>n.isConnected&&n.clientHeight===0),'Session fixture was not pending in a live zero-layout list');
  const invalidation=await page.evaluate(async key=>{
    const boundary=(await import('/src/platform/sessionBoundary.js')).nativeSessionBoundary;
    const friends=await import('/src/main/feed/friendsReturn.js');
    const before=friends.readFriendsReturn('friends:1001:'+key);const saved=before?.scrollTop;
    const previous=boundary.account();boundary.reset(1002,{reason:'account_change'});
    const retired=friends.readFriendsReturn('friends:1001:'+key)===null;
    document.getElementById('review-session-zero').remove();
    return{previous,saved,retired,account:boundary.account()};
  },key);
  assert(invalidation.saved===120 && invalidation.retired && invalidation.account===1002,'Real boundary failed to invalidate the old snapshot: '+JSON.stringify(invalidation));
  await page.waitForTimeout(180);
  const revealed=await list.evaluate(n=>({height:n.clientHeight,width:n.clientWidth,scroll:n.scrollTop,total:n.scrollHeight,connected:n.isConnected,style:n.getAttribute('style'),wrapperStyle:n.parentElement.getAttribute('style'),focus:document.activeElement?.outerHTML.slice(0,300),writes:window.__sessionScrollWrites}));
  assert(revealed.height>0&&revealed.scroll===0,'Session reset allowed a late restoration: '+JSON.stringify(revealed));
  await list.evaluate(n=>{n.style.width='93%';});await page.waitForTimeout(120);
  assert(await list.evaluate(n=>n.scrollTop)===0,'Late resize resurrected a retired session target');
  await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});
  assert(await page.locator('[inert]').count()===0,'Session probe close leaked modal isolation');
  return{...invalidation,revealed,lateRestoreSuppressed:true,lateResizeSuppressed:true,cleanup:true,scope:'Isolated browser fixture boundary, not a real account switch'};
}
