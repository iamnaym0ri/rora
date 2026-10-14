// Inspector control activation, existing account/rows only. No social mutations.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
if (location.pathname !== '/main/feed') throw Error('Expected Main Feed; inspect current navigation first');
if (document.activeElement?.matches('input,textarea,[contenteditable=true]')) throw Error('Editable active');
if (document.querySelector('[role="dialog"]')) throw Error('Existing dialog; preserve owner state');
const open = document.querySelector('[aria-label="Open Friends Corner"]');
if (!open) throw Error('Friends control unavailable');
open.click();
await wait(1600);
const sheet = document.querySelector('.main-friends-sheet');
const list = sheet?.querySelector('.main-friends-list');
if (!list?.isConnected || !list.clientWidth || !list.clientHeight) throw Error('Friends list unavailable/unmeasurable');
const r = list.getBoundingClientRect();
return {at:new Date().toISOString(),method:'Bounded USB inspector DOM activation',path:location.pathname,rows:list.querySelectorAll('.main-friend-sticky').length,clientHeight:list.clientHeight,scrollHeight:list.scrollHeight,integerRange:list.scrollHeight-list.clientHeight,scrollTop:list.scrollTop,rect:{x:r.x,y:r.y,width:r.width,height:r.height},focusInside:sheet.contains(document.activeElement),feedInert:!!document.querySelector('.main-feed-section')?.closest('[inert]')};
