const sheet=document.querySelector('.main-share-sheet-overlay'),card=sheet?.querySelector('.main-share-sheet-card'),centre=document.querySelector('.main-shared-verse-dialog');
const rect=el=>el?.getBoundingClientRect().toJSON();
const r=card?.getBoundingClientRect();
return {path:location.pathname,sheet:rect(sheet),card:r?.toJSON(),z:sheet&&getComputedStyle(sheet).zIndex,
 topmost:!!r&&sheet.contains(document.elementFromPoint(r.left+r.width/2,Math.max(r.top+60,r.bottom-120))),
 centreInert:!!centre?.closest('[inert]'),focusInSheet:!!card?.contains(document.activeElement),
 buttons:[...sheet?.querySelectorAll('button')||[]].map(b=>({text:b.textContent,label:b.getAttribute('aria-label'),rect:rect(b)})),
 inputs:[...sheet?.querySelectorAll('input')||[]].map(b=>({placeholder:b.placeholder,rect:rect(b)})),
 viewport:visualViewport&&{height:visualViewport.height,offsetTop:visualViewport.offsetTop},
 text:card?.innerText};
