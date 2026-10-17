// Read-only geometry and input metadata. No values, focus, scroll or writes.
const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom};};
const node=e=>{if(!e)return null;const s=getComputedStyle(e);return {tag:e.tagName,id:e.id,classes:String(e.className||''),rect:rect(e),scrollTop:e.scrollTop,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight,overflowY:s.overflowY,position:s.position,touchAction:s.touchAction,overscrollY:s.overscrollBehaviorY,inert:!!e.closest('[inert]')};};
const fields=[...document.querySelectorAll('input,textarea,[contenteditable=true]')].filter(e=>e.getClientRects().length);
const active=document.activeElement;
const vv=visualViewport;
const shell=document.querySelector('.main-shell-root');
const style=shell&&getComputedStyle(shell);
const create=document.querySelector('.vg-root');
const createStyle=create&&getComputedStyle(create);
const ancestors=[];for(let e=active;e&&ancestors.length<14;e=e.parentElement)ancestors.push(node(e));
return {at:new Date().toISOString(),path:location.pathname,layout:{innerWidth,innerHeight,scrollX,scrollY},visual:{width:vv.width,height:vv.height,offsetTop:vv.offsetTop,pageTop:vv.pageTop,scale:vv.scale},
 root:[document.documentElement,document.body,document.getElementById('root')].map(node),shell:node(shell),
 shellVariables:Object.fromEntries(['--mobile-keyboard-inset','--mobile-visible-top','--mobile-visible-height'].map(k=>[k,style?.getPropertyValue(k)])),
 create:node(create),createHeader:node(create?.querySelector('.vs-topbar')),createBody:node(create?.querySelector('.vg-body')),createPanel:node(create?.querySelector('.vg-panel')),
 createVariables:Object.fromEntries(['--vg-visible-top','--vg-visible-height'].map(k=>[k,createStyle?.getPropertyValue(k)])),keyboardAttribute:create?.hasAttribute('data-keyboard-open'),
 textStyles:['.vg-lede','.vg-descriptionField > .vg-label','.vg-descriptionField textarea'].map(selector=>{const e=document.querySelector(selector);return {selector,rect:rect(e),fontSize:e?getComputedStyle(e).fontSize:null,placeholderFontSize:e?.tagName==='TEXTAREA'?getComputedStyle(e,'::placeholder').fontSize:null};}),
 fields:fields.map(e=>({...node(e),label:e.getAttribute('aria-label'),placeholder:e.getAttribute('placeholder'),type:e.type,valueLength:e.value?.length,selectionStart:e.selectionStart,selectionEnd:e.selectionEnd,fontSize:getComputedStyle(e).fontSize,focused:e===active})),
 active:node(active),activeAncestors:ancestors,
 buttons:[...document.querySelectorAll('button,a,[role=button]')].filter(e=>{const r=rect(e);return r.width&&r.height&&r.bottom>0&&r.y<innerHeight;}).map(e=>({label:e.getAttribute('aria-label'),text:e.textContent.trim().slice(0,45),rect:rect(e),inert:!!e.closest('[inert]')})),
 scrollers:[...document.querySelectorAll('*')].filter(e=>e.clientHeight&&e.scrollHeight>e.clientHeight+1&&/auto|scroll/.test(getComputedStyle(e).overflowY)).map(node),
 dialogs:document.querySelectorAll('[role=dialog]').length,inertCount:document.querySelectorAll('[inert]').length};
