const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
if (location.pathname !== "/profile/neo.keem") throw Error('Expected settled existing friend profile');
const target = 10;
history.back();
const deadline = Date.now() + 15000;
let sheet, list;
while (Date.now() < deadline) {
  sheet = document.querySelector('.main-friends-sheet'); list = sheet?.querySelector('.main-friends-list');
  if (location.pathname === '/main/feed' && list?.isConnected && list.clientHeight && list.clientWidth) break;
  await wait(100);
}
await wait(1200);
sheet = document.querySelector('.main-friends-sheet'); list = sheet?.querySelector('.main-friends-list');
if (!list?.isConnected || !list.clientHeight || !list.clientWidth) throw Error('Returned Friends unavailable or unmeasurable');
const restored = {target,actual:list.scrollTop,clientHeight:list.clientHeight,scrollHeight:list.scrollHeight,connected:list.isConnected,focusInside:sheet.contains(document.activeElement),feedInert:!!document.querySelector('.main-feed-section')?.closest('[inert]')};
return {at:new Date().toISOString(),path:location.pathname,backMethod:'Browser history Back from settled profile in installed WKWebView',restored,pass:location.pathname==='/main/feed' && Math.abs(restored.actual-target)<=1 && (target===0 || restored.actual>0) && restored.focusInside && restored.feedInert};
