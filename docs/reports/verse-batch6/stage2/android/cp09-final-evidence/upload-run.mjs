import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {step,cap,button,back,prefix,tap} from './flow.mjs';
const picker=fileURLToPath(new URL('picker.mjs',import.meta.url));
const [variant='Resources',type='text',suffix='']=process.argv.slice(2);
const run=(...args)=>execFileSync(process.execPath,[picker,...args],{stdio:'inherit'});
run('start',type,variant);run('choose');run('file',type==='image'?'png':type==='text'?'txt':'pdf');
if(variant==='Resources')run('send',type);
else{
 tap("document.querySelector('[data-role=resource-form-submit]')");cap(variant==='Human review'?'row142-awaiting-review':'row'+(variant==='Sweep held'?'88':'89')+suffix+'-admission');
}
