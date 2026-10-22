import {pause,save,read,byLabel,key,tap,scale,capture,enter,exit,command} from './matrix.mjs';
const mode=process.argv[2]||'final';
for(const palette of mode==='baseline'?['whiteCube']:['whiteCube','mossAtelier']){
 const prefix='E-chooser-'+mode+'-'+palette,origin=await enter(`${palette==='whiteCube'?'White Cube':'Moss Atelier'} homeRail V2`);
 await command('showcase:new-work','Add a new work');
 const expected=read(`({background:getComputedStyle(document.querySelector('.sw-phone')).backgroundColor,color:getComputedStyle(document.querySelector('.sw-phone')).color})`);
 for(const size of [100,200]){
  scale(size,prefix);await tap(`document.querySelector('label[for="sw-compose-file"]')`);await pause(250);
  await capture(prefix+'-'+size,'.rora-device-panel');
  const appearance=read(`({background:getComputedStyle(document.querySelector('.rora-device-panel')).backgroundColor,color:getComputedStyle(document.querySelector('.rora-device-panel')).color,marked:!!document.querySelector('[data-verse-device]'),cancel:document.querySelector('.rora-device-cancel').innerText})`);
  save(prefix+'-'+size+'-appearance',{expected,appearance});
  if(mode==='final'&&(appearance.background!==expected.background||appearance.color!==expected.color||!appearance.marked||appearance.cancel))throw Error('Verse chooser appearance');
  await key('BACK');if(!read(`!!document.querySelector('#sw-compose-title')&&!document.querySelector('.rora-device-panel')`))throw Error('Chooser Back lost editor');
 }
 scale(100,prefix);await tap(byLabel('Close editor and keep draft'));await exit(prefix,origin);
}
