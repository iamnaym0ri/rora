import {pause,save,read,byLabel,tap,scale,capture,enter,exit} from './matrix.mjs';
for(const [layout,palette] of [['homeRail','whiteCube'],['homeRail','mossAtelier'],['promenade','whiteCube']]){
 const prefix='E-media-'+layout+'-'+palette,origin=await enter(`${palette==='whiteCube'?'White Cube':'Moss Atelier'} ${layout} V2`);
 await pause(500);
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-home-'+size,'.sw-phone');}
 const rendered=read(`[...document.querySelectorAll('.sw-phone img')].map(e=>({src:e.src,state:e.dataset.mediaState,w:e.naturalWidth,h:e.naturalHeight}))`);
 save(prefix+'-loaded',rendered);if(!rendered.some(i=>i.src.startsWith('blob:')&&i.w===1600&&i.h===900))throw Error('Landscape native bytes missing');
 if(layout==='promenade'){scale(100,prefix);await exit(prefix,origin);continue;}
 scale(100,prefix);await tap(`document.querySelector('button[aria-label^="Open An Extremely Long"]')`);await pause(400);
 for(const size of [100,200]){scale(size,prefix);await capture(prefix+'-portrait-'+size,'.sw-phone');}
 const portrait=read(`[...document.querySelectorAll('.sw-phone img')].map(e=>({src:e.src,state:e.dataset.mediaState,w:e.naturalWidth,h:e.naturalHeight}))`);
 save(prefix+'-portrait-loaded',portrait);if(!portrait.some(i=>i.src.startsWith('blob:')&&i.w===900&&i.h===1400))throw Error('Portrait native bytes missing');
 scale(100,prefix);await tap(`document.querySelector('.sw-phone-chrome button')`);await tap(byLabel('Open Winter Ledger'));await pause(250);
 await capture(prefix+'-unavailable','.sw-phone');save(prefix+'-requests',read('window.__B6_DEVICE_FIXTURE__'));
 await exit(prefix,origin);
}
