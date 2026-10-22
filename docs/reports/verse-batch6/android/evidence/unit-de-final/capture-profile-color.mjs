import {pause,save,read,byLabel,key,tap,scale,textButton,capture,enter,exit} from './matrix.mjs';
for(const palette of ['foundry','porcelain']){
 const prefix='D-final-color-'+palette,origin=await enter(palette==='foundry'?'Kiln Assembly':'Open Bench');
 if(read(`document.querySelector('.ch-phone')?.dataset.phoneView`)==='floor')await tap(`document.querySelector('.ch-phone-channel')`);
 await tap(textButton('People'));await tap(`[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')?.startsWith('Open profile for'))`);await pause(250);
 await tap(byLabel('Edit profile'));
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-'+size,'.chp-panel');
  const colors=read(`({backdrop:getComputedStyle(document.querySelector('.chp-backdrop')).backgroundColor,panel:getComputedStyle(document.querySelector('.chp-panel')).backgroundColor,top:document.querySelector('.chp-panel').getBoundingClientRect().top})`);
  save(prefix+'-'+size+'-colors',colors);if(colors.backdrop!==colors.panel||colors.top<36)throw Error('Profile safe area colour');
 }
 await tap(byLabel('Close profile'));await key('BACK');scale(100,prefix);await exit(prefix,origin);
}
