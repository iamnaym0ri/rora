async (page) => {
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const until=async(fn,message)=>{for(let i=0;i<80;i++){if(await fn())return;await page.waitForTimeout(25);}throw Error(message);};
  await page.route('**/rora/main/friends-corner',r=>r.fulfill({json:{friends:Array.from({length:10},(_,i)=>({userId:900+i,username:`friend${i}`,displayName:`Friend ${i}`,recentVerses:[],unseenCount:0}))}}));
  await page.route('**/rora/main/pullUser',r=>r.fulfill({json:{fUser:{id:902,username:'friend2',canOpenProfile:true}}}));
  await page.reload();await page.locator('.main-feed-section').waitFor();
  const list=page.locator('.main-feed-mobile-friends-sheet .main-friends-list'),sheet=page.locator('.main-friends-sheet');
  const baseline=await page.evaluate(()=>document.body.style.overflow);
  const open=async()=>{
    await page.getByRole('button',{name:'Open Friends Corner'}).click();await list.waitFor();
    await list.evaluate(n=>Promise.all(n.closest('.main-friends-sheet').getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
  };
  const visit=async()=>{
    await list.evaluate(n=>{n.scrollTop=120;});
    await list.getByRole('button',{name:"Open Friend 2's profile",exact:true}).click();await page.waitForURL('**/profile/friend2');
  };
  const hideReturnLayout=()=>page.evaluate(()=>{const s=document.createElement('style');s.id='review-zero-list';s.textContent='.main-feed-mobile-friends-sheet .main-friends-list{height:0!important;max-height:0!important;min-height:0!important;overflow:hidden!important}';document.head.append(s);});
  const reveal=()=>page.evaluate(()=>document.getElementById('review-zero-list')?.remove());
  await open();await visit();await hideReturnLayout();await page.goBack();await sheet.waitFor();
  assert(await list.evaluate(n=>n.isConnected&&n.clientHeight===0),'Fixture did not hold the connected zero-layout return');
  await reveal();await until(()=>list.evaluate(n=>n.scrollTop===120),'Saved target lost across zero-layout return');
  const live=await sheet.evaluate(n=>({connected:n.isConnected,host:n.parentElement.parentElement===document.querySelector('.main-shell-root.is-phone'),focus:n.contains(document.activeElement),feedInert:!!document.querySelector('.main-feed-section').closest('[inert]')}));
  assert(Object.values(live).every(Boolean),'Focus/isolation did not bind to live returned sheet: '+JSON.stringify(live));
  await list.dispatchEvent('wheel',{deltaY:190,bubbles:true});
  await list.evaluate(n=>{n.scrollTop=310;n.style.width='95%';});
  await page.waitForTimeout(120);assert(await list.evaluate(n=>n.scrollTop)===310,'Later layout fought user scroll');
  await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});
  assert(await page.locator('[inert]').count()===0 && await page.evaluate(()=>document.body.style.overflow)===baseline,'Friends close leaked modal ownership');

  await open();await visit();await hideReturnLayout();await page.goBack();await sheet.waitFor();
  assert(await list.evaluate(n=>n.clientHeight===0),'Dismissal fixture was not pending');
  await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});await reveal();
  await open();assert(await list.evaluate(n=>n.scrollTop)===0,'Dismissed return target resurrected on reopen');
  await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});
  await page.reload();await page.locator('.main-feed-section').waitFor();assert(await sheet.count()===0,'Explicit close did not retire Back snapshot');
  return {live,pendingZeroLayoutRestored:120,userScrollPreserved:310,pendingDismissalRetired:true,reopenStartsAt:0,locksRestored:true};
}
