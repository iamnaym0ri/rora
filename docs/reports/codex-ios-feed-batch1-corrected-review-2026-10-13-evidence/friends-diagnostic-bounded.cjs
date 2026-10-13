async (page) => {
  await page.route('**/rora/main/friends-corner',r=>r.fulfill({json:{friends:Array.from({length:10},(_,i)=>({userId:900+i,username:`friend${i}`,displayName:`Friend ${i}`,recentVerses:[],unseenCount:0}))}}));
  await page.route('**/rora/main/pullUser',r=>r.fulfill({json:{fUser:{id:902,username:'friend2',canOpenProfile:true}}}));
  await page.reload(); await page.locator('.main-feed-section').waitFor();
  await page.evaluate(()=>{
    window.__scrollProbe=[]; const d=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop');
    Object.defineProperty(Element.prototype,'scrollTop',{...d,set(value){d.set.call(this,value);if(this.matches?.('.main-friends-list'))window.__scrollProbe.push({type:'set',value,actual:d.get.call(this),height:this.clientHeight,total:this.scrollHeight,key:window.history.state?.key,connected:this.isConnected,ancestors:(()=>{const a=[];for(let n=this;n&&a.length<8;n=n.parentElement)a.push({tag:n.tagName,cls:n.className,display:getComputedStyle(n).display});return a;})(),stack:new Error().stack?.slice(0,1000)});}});
    document.addEventListener('click',e=>{if(e.target.closest?.('.main-friend-sticky'))window.__scrollProbe.push({type:'click',value:document.querySelector('.main-feed-mobile-friends-sheet .main-friends-list')?.scrollTop});},true);
    document.addEventListener('scroll',e=>{if(e.target.matches?.('.main-friends-list'))window.__scrollProbe.push({type:'event',value:e.target.scrollTop,key:window.history.state?.key});},true);
  });
  await page.getByRole('button',{name:'Open Friends Corner'}).click();
  const list=page.locator('.main-feed-mobile-friends-sheet .main-friends-list');await list.locator(':scope > *').nth(9).waitFor({state:'attached'});
  const before=await list.evaluate(n=>{n.scrollTop=120;return{scroll:n.scrollTop,height:n.clientHeight,total:n.scrollHeight,key:window.history.state?.key};});
  await list.getByRole('button',{name:"Open Friend 2's profile",exact:true}).click();await page.waitForURL('**/profile/friend2');
  const snapshot=await page.evaluate(async key=>{const s=(await import('/src/main/feed/friendsReturn.js')).readFriendsReturn('friends:1001:'+key);return{scroll:s?.scrollTop,count:s?.friends?.length};},before.key||'default');
  await page.goBack();await page.locator('.main-friends-sheet').waitFor();await page.waitForTimeout(650);
  const after=await list.evaluate(n=>({scroll:n.scrollTop,height:n.clientHeight,total:n.scrollHeight,focus:document.activeElement?.outerHTML.slice(0,220)}));
  const log=await page.evaluate(()=>window.__scrollProbe);return{before,snapshot,after,log};
}
