const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const before = localStorage.getItem('rora.recovery.v1');
if (document.querySelector('[role=dialog]') || document.activeElement?.matches('input,textarea,[contenteditable=true]')) throw Error('Busy overlay/editor boundary');
const read = (surface, handle, body) => {
  const s = getComputedStyle(surface), h = getComputedStyle(handle), bar = handle.querySelector('span');
  const sr = surface.getBoundingClientRect(), hr = handle.getBoundingClientRect(), br = body.getBoundingClientRect();
  return {surface:sr.toJSON(),handle:hr.toJSON(),bar:bar?.getBoundingClientRect().toJSON(),body:br.toJSON(),
    bottomRegion:sr.bottom-br.bottom,belowHandle:sr.bottom-hr.bottom,belowBar:sr.bottom-(bar?.getBoundingClientRect().bottom||0),
    paddingBottom:s.paddingBottom,safeBottom:s.getPropertyValue('--mobile-safe-bottom'),handlePadding:h.padding,handleMargin:h.margin,
    historyRows:surface.querySelectorAll('.main-recent-search-item').length,bodyScrollHeight:body.scrollHeight,bodyClientHeight:body.clientHeight};
};
const searchTrigger=document.querySelector('[aria-label="Open Search users"]');
if (!searchTrigger) throw Error('Feed Search trigger absent');
searchTrigger.focus();searchTrigger.click();await sleep(500);
const search=document.querySelector('.main-mobile-search-sheet');
if(!search)throw Error('Search did not open');
await Promise.all(search.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{})));await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
const searchResult=read(search,search.querySelector('.main-mobile-sheet-handle'),search.querySelector('.main-mobile-sheet-body'));
search.querySelector('[aria-label="Close"]').click();await sleep(400);
const inboxTrigger=[...document.querySelectorAll('button')].find(button=>/^Open inbox/.test(button.getAttribute('aria-label')||''));
if(!inboxTrigger)throw Error('Inbox trigger absent');
inboxTrigger.focus();inboxTrigger.click();await sleep(700);
const inbox=document.querySelector('.main-inbox-overlay.is-mobile-sheet');
if(!inbox)throw Error('Inbox did not open');
await Promise.all(inbox.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{})));await new Promise(requestAnimationFrame);
const inboxResult=read(inbox,inbox.querySelector('.main-inbox-mobile-swipe-handle'),inbox.querySelector('.main-inbox-surface'));
const list=inbox.querySelector('.main-inbox-list');
inboxResult.list=list?list.getBoundingClientRect().toJSON():null;
inbox.querySelector('.main-inbox-mobile-swipe-handle').click();await sleep(450);
return {at:new Date().toISOString(),R:'8de78a8b100e91055ed02401c9864bdb53af21c2',method:'Actual installed WKWebView; inspector activation, no trusted finger claim',search:searchResult,inbox:inboxResult,
  journalUnchanged:before===localStorage.getItem('rora.recovery.v1'),dialogs:document.querySelectorAll('[role=dialog]').length,inert:document.querySelectorAll('[inert]').length,
  commentButtons:[...document.querySelectorAll('button')].filter(button=>/comments?/.test(button.getAttribute('aria-label')||'')).slice(0,6).map(button=>({label:button.getAttribute('aria-label'),className:button.className,card:button.closest('article')?.className}))};
