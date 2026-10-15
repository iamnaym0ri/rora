const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const wait=async test=>{const end=performance.now()+6500;while(!test()){if(performance.now()>end)throw Error('Bounded UI wait expired');await sleep(50);}};
const settle=async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);};
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text||'')))).map(x=>x.toString(16).padStart(2,'0')).join('');
if(document.querySelector('[role=dialog]')||document.activeElement?.matches('input,textarea,[contenteditable=true]'))throw Error('Busy owner boundary');
const before=localStorage.getItem('rora.recovery.v1'),result={at:new Date().toISOString(),R:'8de78a8b100e91055ed02401c9864bdb53af21c2',method:'Installed WKWebView; inspector activation, no typed text or social submission',recipes:[]};
const packet=node=>{let f=node[Object.keys(node).find(k=>k.startsWith('__reactFiber$'))];for(let i=0;f&&i<45;i++,f=f.return){if(f.memoizedProps?.packet?.content?.contentId)return f.memoizedProps.packet;}return null;};
try {
 for(const [kind,id] of [['aesthetics',3444],['reader',3452],['showcase_wall',2898]]){
  const trigger=[...document.querySelectorAll('button')].find(b=>/comments?|discussion/i.test(b.getAttribute('aria-label')||'')&&String(packet(b)?.content?.contentId)===String(id));
  if(!trigger){result.recipes.push({recipe:kind,contentId:id,fixture:'No rendered trigger'});continue;}
  trigger.focus();trigger.click();await wait(()=>document.querySelector('.main-comments-sheet'));
  const sheet=document.querySelector('.main-comments-sheet'),record={recipe:kind,contentId:id};result.recipes.push(record);
  await settle();const loading=sheet.querySelector('.main-comments-loading'),body=sheet.querySelector('.main-mobile-sheet-body');
  record.loadingObserved=!!loading;
  if(loading){const r=loading.querySelector('svg')?.getBoundingClientRect(),b=body.getBoundingClientRect();record.loading={spinner:!!r,accessibleLabel:!!loading.querySelector('.rora-sr-only'),visibleLoadingText:[...loading.childNodes].some(node=>node.nodeType===3&&/Loading/.test(node.textContent)),centerOffset:r?{x:r.x+r.width/2-(b.x+b.width/2),y:r.y+r.height/2-(b.y+b.height/2)}:null};}
  await wait(()=>!sheet.querySelector('.main-comments-loading'));await settle();
  record.error=!!sheet.querySelector('.main-comments-error');record.emptyObserved=!!sheet.querySelector('.main-comments-empty');
  record.sheet=sheet.getBoundingClientRect().toJSON();record.visualViewport={height:visualViewport.height,offsetTop:visualViewport.offsetTop};
  record.avatars=[];
  for(const img of sheet.querySelectorAll('.main-media-comment-head img,.rd-comment-avatar img,.sw-cmt .av img')){
   if(img.offsetParent===null)continue;
   try{await Promise.race([img.decode(),sleep(3500)]);}catch{}
   const style=getComputedStyle(img),r=img.getBoundingClientRect();
   record.avatars.push({complete:img.complete,decoded:img.naturalWidth>0,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,width:r.width,height:r.height,display:style.display,visibility:style.visibility,opacity:style.opacity,mediaState:img.dataset.mediaState});
  }
  const name=sheet.querySelector('.main-media-comment-head p,.rd-comment-author > span:last-child,.sw-cmt .nm'),text=sheet.querySelector('.main-media-comment-text,.rd-thread-content > p,.sw-cmt .bd');
  if(name&&text){const n=getComputedStyle(name),t=getComputedStyle(text);record.typography={nameSize:n.fontSize,nameWeight:n.fontWeight,nameFont:n.fontFamily,bodySize:t.fontSize,bodyWeight:t.fontWeight,bodyFont:t.fontFamily,fontStatus:document.fonts.status};}
  const toggle=sheet.querySelector('.rora-replies-toggle');
  if(toggle){const expanded=toggle.getAttribute('aria-expanded'),top=toggle.getBoundingClientRect().top;toggle.click();await settle();const opened=toggle.getAttribute('aria-expanded');toggle.click();await settle();record.replies={initiallyCollapsed:expanded==='false',expanded:opened==='true',collapsed:toggle.getAttribute('aria-expanded')==='false',anchorDrift:Math.abs(toggle.getBoundingClientRect().top-top),label:toggle.textContent};}
  const edit=[...sheet.querySelectorAll('button')].find(b=>b.textContent.trim()==='Edit'&&b.offsetParent!==null);
  if(edit){const row=edit.closest('.main-media-comment-item,.rd-thread-content,.rd-reply,.sw-cmt'),original=await hash(row?.textContent);edit.click();await wait(()=>sheet.querySelector('.rora-comment-editor'));await settle();const form=sheet.querySelector('.rora-comment-editor'),field=form.querySelector('textarea'),r=form.getBoundingClientRect(),b=body.getBoundingClientRect();
   record.editor={background:getComputedStyle(field).backgroundColor,cancelColor:getComputedStyle(form.querySelector('.is-cancel')).color,saveColor:getComputedStyle(form.querySelector('.is-save')).color,focused:document.activeElement===field,withinBody:r.top>=b.top-1&&r.bottom<=b.bottom+1,replyAndDeleteHidden:![...row.querySelectorAll('button')].some(b=>['Reply','Delete'].includes(b.textContent.trim())),windowScrollY:scrollY,keyboard:document.querySelector('.main-shell-root')?.getAttribute('data-mobile-keyboard')};
   form.querySelector('.is-cancel').click();await wait(()=>!row.querySelector('.rora-comment-editor'));record.editor.cancelPreservedOriginal=original===await hash(row.textContent);
  }else record.editor={fixture:'No manageable visible comment'};
  record.editedLabels=sheet.querySelectorAll('small,.ts,header>span').length?Array.from(sheet.querySelectorAll('small,.ts,header>span')).filter(n=>/· edited/.test(n.textContent)).length:0;
  sheet.querySelector('[aria-label=Close]').click();await wait(()=>!sheet.isConnected);await settle();
  record.focusReturned=document.activeElement===trigger;
 }
}catch(error){result.error=String(error.message||error).slice(0,160);}
finally{document.querySelector('.main-comments-sheet [aria-label=Close]')?.click();await wait(()=>!document.querySelector('.main-comments-sheet'));await settle();result.cleanup={journalUnchanged:before===localStorage.getItem('rora.recovery.v1'),dialogs:document.querySelectorAll('[role=dialog]').length,inert:document.querySelectorAll('[inert]').length,editable:!!document.activeElement?.matches('input,textarea,[contenteditable=true]')};}
return result;
