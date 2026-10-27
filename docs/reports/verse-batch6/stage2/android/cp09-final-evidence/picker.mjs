import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {step,button,prefix,cap,back,tap,text,choose} from './flow.mjs';
const holder='android-managed VERSE-B6S2 android-mvqhdkfl-cie7t';
const phone=(...a)=>{const out=execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs',...a],{encoding:'utf8'});appendFileSync(new URL('picker-actions.jsonl',import.meta.url),JSON.stringify({args:a,result:JSON.parse(out)})+'\n');return JSON.parse(out);};
const [task,type='image',variant='Resources']=process.argv.slice(2);
if(task==='start'){
 step('goto',variant);button('File');choose("document.querySelector('[data-role=resource-upload-type]')",type==='text'?'file':type);text('document.querySelector("input:not([type=file])")',`Synthetic ${type}`);back();tap("document.querySelector('[data-role=resource-file-input]')");
}
if(task==='visual'){
 step('goto',variant==='Resources'?'Appearance':variant);prefix(type==='hero'?'Hero image':type==='background'?'Background image':'Verse search image');tap('document.querySelector(".v-command-panel-design-file")');
}
if(task==='choose'){prefix('Choose files');const ui=phone('ui','--find','rora-cp09|Downloads|Recent|More');if(ui.topActivity.includes('photopicker')){phone('tapnode','^More$','--as',holder);phone('tapnode','^Browse','--as',holder);}}
if(task==='file'){phone('tapnode',`^rora-cp09-synthetic\\.${type}(?:,|$)`,'--as',holder);cap('picker-selected-'+type);}
if(task==='send'){
 tap("document.querySelector('[data-role=resource-form-submit]')");cap(`row50-${type}-receipt`);back();cap(`row50-${type}-back`);choose("document.querySelector('[data-role=resource-type-filter]')",type==='text'?'file':type);cap(`row50-${type}-fresh`);
}
if(task==='save-visual'){
 prefix('Apply replacement');cap(`row${type==='search'?'65':'64'}-${type}-receipt`);back();prefix(type==='hero'?'Hero image':type==='background'?'Background image':'Verse search image');cap(`row${type==='search'?'65':'64'}-${type}-fresh`);back();cap(`row${type==='search'?'65':'64'}-${type}-back`);
}
