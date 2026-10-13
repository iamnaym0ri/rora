const wait=ms=>new Promise(r=>setTimeout(r,ms));
const opener=document.querySelector('[aria-label="Open Search users"]');if(!opener)throw Error('Search opener missing');
opener.focus();opener.click();await wait(1800);
const s=document.querySelector('.main-mobile-search-sheet');if(!s)throw Error('Search missing');
const r=s.getBoundingClientRect(), close=s.querySelector('[aria-label="Close"]'), handle=s.querySelector('.main-mobile-sheet-handle'), input=s.querySelector('input');
const out={at:new Date().toISOString(),rect:r.toJSON(),transform:getComputedStyle(s).transform,animationCount:s.getAnimations().length,handle:handle.getBoundingClientRect().toJSON(),closeStyle:{color:getComputedStyle(close).color,radius:getComputedStyle(close).borderRadius},queryChars:input.value.length,focusInside:s.contains(document.activeElement),resultsOverflow:getComputedStyle(s.querySelector('.main-mobile-search-results')).overflowY,viewport:{innerHeight,visualHeight:visualViewport.height,offsetTop:visualViewport.offsetTop}};
handle.click();await wait(700);
out.closed=!document.querySelector('.main-mobile-search-sheet');out.focusRestored=document.activeElement===opener;out.inert=document.querySelectorAll('[inert]').length;
out.pass=r.y>=-1&&r.height>0&&out.focusInside&&out.closed&&out.focusRestored&&out.inert===0;return out;
