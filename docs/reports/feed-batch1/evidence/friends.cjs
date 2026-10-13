async (page) => {
  await page.getByRole('button',{name:'Close preview'}).click();
  await page.waitForTimeout(300);
  await page.route('**/rora/main/friends-corner',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({friends:Array.from({length:10},(_,i)=>({userId:900+i,username:`friend${i}`,displayName:`Friend ${i}`,recentVerses:[],unseenCount:0}))})}));
  await page.reload();
  await page.getByRole('button',{name:'Open Friends Corner'}).click();
  await page.waitForTimeout(350);
  const ordinary=await page.locator('.main-feed-mobile-friends-sheet .main-friends-list').evaluate(n=>{
    const r=n.getBoundingClientRect(); n.scrollTop=200;
    return {height:r.height,rows:[...n.children].slice(0,6).map(c=>c.getBoundingClientRect().height),total:n.scrollHeight,scroll:n.scrollTop};
  });
  await page.route('**/rora/main/pullUser',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({fUser:{id:902,username:'friend2',canOpenProfile:true}})}));
  await page.getByRole('button',{name:"Open Friend 2's profile",exact:true}).last().click();
  await page.waitForURL('**/profile/friend2');
  await page.goBack();
  await page.locator('.main-friends-sheet').waitFor();
  await page.waitForTimeout(400);
  const restored=await page.locator('.main-feed-mobile-friends-sheet .main-friends-list').evaluate(n=>n.scrollTop);
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.waitForTimeout(300);
  await page.reload();
  const dismissed=await page.locator('.main-friends-sheet').count()===0;
  if(restored!==ordinary.scroll || !dismissed) throw Error(JSON.stringify({ordinary,restored,dismissed}));
  return {ordinary,restored,dismissed};
}
