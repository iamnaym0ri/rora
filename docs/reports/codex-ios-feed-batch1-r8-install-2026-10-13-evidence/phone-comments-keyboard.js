const s=document.querySelector('.main-comments-sheet'),t=s?.querySelector('textarea');
if(!s||!t)throw Error('Expected comments composer');
const viewport={height:visualViewport.height,top:visualViewport.offsetTop,inner:innerHeight};
const sheet=s.getBoundingClientRect(),composer=t.getBoundingClientRect();
return {at:new Date().toISOString(),viewport,sheet:sheet.toJSON(),composer:composer.toJSON(),focus:document.activeElement===t,textChars:t.value.length,capPass:sheet.height<=viewport.height*.5+1,composerVisible:composer.top>=viewport.top&&composer.bottom<=viewport.top+viewport.height+1,keyboardInset:getComputedStyle(s).getPropertyValue('--mobile-keyboard-inset')};
