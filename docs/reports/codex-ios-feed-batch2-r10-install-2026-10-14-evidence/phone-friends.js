// Existing fixture only. Inspector activation and DOM scroll are not trusted finger input.
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,msg)=>{const end=Date.now()+12000;while(Date.now()<end){if(fn())return;await wait(100);}throw Error(msg);};
if(location.pathname!='/main/feed'||document.querySelector('[role="dialog"]'))throw Error('Feed must be unobstructed');
const opener=document.querySelector('[aria-label="Open Friends Corner"]');if(!opener)throw Error('No Friends control');
opener.click();await until(()=>document.querySelector('.main-friends-sheet .main-friends-list')?.clientHeight,'No Friends list');await wait(700);
let sheet=document.querySelector('.main-friends-sheet'),list=sheet.querySelector('.main-friends-list');
const rows=list.querySelectorAll('.main-friend-sticky').length;const geometry={rows,height:list.clientHeight,total:list.scrollHeight,overflow:getComputedStyle(list).overflowY};
list.scrollTop=10000;const target=list.scrollTop;geometry.actualRange=target;
if(rows<=5&&target!==0)throw Error('Ordinary short Friends list still scrolls: '+JSON.stringify(geometry));
const friend=list.querySelector('.main-friend-sticky');friend.click();await until(()=>location.pathname.startsWith('/profile/'),'Profile navigation missing');await wait(700);
const profileSettled=!!document.querySelector('.main-profile-page,.main-profile-section');history.back();
await until(()=>location.pathname==='/main/feed'&&document.querySelector('.main-friends-sheet .main-friends-list')?.clientHeight,'Friends not restored');await wait(900);
sheet=document.querySelector('.main-friends-sheet');list=sheet.querySelector('.main-friends-list');
const restored={scroll:list.scrollTop,target,focused:sheet.contains(document.activeElement),inert:!!document.querySelector('.main-feed-section')?.closest('[inert]')};
let laterScroll={available:target>0};
if(target>0){list.dispatchEvent(new Event('touchstart',{bubbles:true}));list.scrollTop=target/2;const wanted=list.scrollTop;await wait(600);laterScroll={available:true,wanted,actual:list.scrollTop};}
sheet.querySelector('[aria-label="Close"]').click();await until(()=>!document.querySelector('.main-friends-sheet'),'Dismissal did not finish');await wait(150);
const cleanup={inert:document.querySelectorAll('[inert]').length,dialogs:document.querySelectorAll('[role="dialog"]').length,bodyOverflow:document.body.style.overflow,htmlOverflow:document.documentElement.style.overflow,focus:document.activeElement?.getAttribute('aria-label'),focusTag:document.activeElement?.tagName};
return {at:new Date().toISOString(),method:'Installed WKWebView, inspector control activation/history Back; no physical gesture claim',geometry,profileSettled,restored,laterScroll,cleanup,pass:profileSettled&&restored.scroll===target&&restored.focused&&restored.inert&&cleanup.inert===0&&cleanup.dialogs===0&&cleanup.focus==='Open Friends Corner'};
