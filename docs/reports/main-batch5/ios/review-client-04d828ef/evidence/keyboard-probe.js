const box=el=>el&&({class:el.className,rect:el.getBoundingClientRect().toJSON(),client:el.clientHeight,scroll:el.scrollHeight,top:el.scrollTop,border:getComputedStyle(el).borderColor});
const sheet=document.querySelector('.main-share-sheet-overlay');
return {viewport:{height:visualViewport.height,offset:visualViewport.offsetTop,scale:visualViewport.scale},
 focus:document.activeElement?.placeholder,value:document.activeElement?.value,
 overlay:box(sheet),card:box(document.querySelector('.main-share-sheet-card')),
 boxes:['.main-share-sheet-body','.main-share-recipient-list','.main-share-send-island'].map(s=>box(document.querySelector(s))),
 rows:[...document.querySelectorAll('.main-share-recipient-list button')].map(b=>b.getBoundingClientRect().toJSON()),
 input:box(document.querySelector('.main-share-sheet-card input'))};
