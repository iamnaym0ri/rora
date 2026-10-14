// Read-only existing Search/Inbox data; activate accessible grip controls, no physical drag claim.
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,msg)=>{const end=Date.now()+10000;while(Date.now()<end){if(fn())return;await wait(100);}throw Error(msg);};
const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
if(document.querySelector('[role="dialog"]'))throw Error('Unexpected existing modal');
const observations=[];
for(const mode of ['search','inbox']){
 const opener=mode==='search'?document.querySelector('[aria-label="Open Search users"]'):document.querySelector('[aria-label^="Open inbox"]');
 if(!opener)throw Error('No '+mode+' opener');opener.click();
 const selector=mode==='search'?'.main-mobile-search-sheet':'.main-inbox-overlay';
 await until(()=>document.querySelector(selector)?.getClientRects().length,'No visible '+mode);await wait(650);
 const sheet=document.querySelector(selector),handle=sheet.querySelector(mode==='search'?'.main-mobile-sheet-handle':'.main-inbox-mobile-swipe-handle');
 const content=sheet.querySelector(mode==='search'?'.main-mobile-search-results':'.main-inbox-list,.main-inbox-body,[role="tabpanel"]');
 const before={surface:rect(sheet),handle:rect(handle),bar:rect(handle.querySelector('span')),focusInside:sheet.contains(document.activeElement),content:content?{height:content.clientHeight,total:content.scrollHeight,overflow:getComputedStyle(content).overflowY}:null};
 if(content){content.dispatchEvent(new Event('touchmove',{bubbles:true,cancelable:true}));await wait(100);}
 before.contentDidNotDismiss=!!document.querySelector(selector)&&!sheet.classList.contains('is-closing');
 handle.click();await wait(60);const exit={transform:getComputedStyle(sheet).transform,connected:sheet.isConnected};
 await until(()=>!document.querySelector(selector),'Grip activation did not close '+mode);await wait(120);
 observations.push({mode,before,exit,cleanup:{dialogs:document.querySelectorAll('[role="dialog"]').length,inert:document.querySelectorAll('[inert]').length,bodyOverflow:document.body.style.overflow,focus:document.activeElement?.getAttribute('aria-label')}});
}
return {at:new Date().toISOString(),method:'Installed WKWebView geometry and accessible grip activation; synthetic content event, not finger arbitration proof',observations,pass:observations.every(x=>x.before.handle.width>=100&&x.before.handle.height>=36&&x.before.contentDidNotDismiss&&x.cleanup.dialogs===0&&x.cleanup.inert===0)};
