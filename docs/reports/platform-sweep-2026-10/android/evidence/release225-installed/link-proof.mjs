import {execFileSync} from 'node:child_process';
import {existsSync,writeFileSync} from 'node:fs';
const [name,mode,url]=process.argv.slice(2), out=new URL(name+'.json',import.meta.url);
if(!/^[a-z0-9-]+$/.test(name)||existsSync(out)||!['cold','warm'].includes(mode))throw Error('Invalid or repeated proof');
const u=new URL(url);if(u.origin!=='https://rorasocial.com'||!/^\/verse\/(aesthetics|broadr)\//.test(u.pathname))throw Error('Out of scope link');
const phone=(...args)=>JSON.parse(execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs',...args],{encoding:'utf8',timeout:30000}));
const adb=(...args)=>execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P',...args],{encoding:'utf8'}).trim();
const r={at:new Date().toISOString(),mode,url,status:phone('status'),samples:[]};
const check=phone('web','eval',`JSON.stringify({route:location.pathname,dialogs:document.querySelectorAll('[role=dialog]').length,call:[...document.querySelectorAll('button')].some(e=>/Hang up|End call|Answer call/i.test(e.getAttribute('aria-label')||'')&&e.getBoundingClientRect().width>0)})`);
r.before=check;const b=JSON.parse(check.value);if(b.call)throw Error('Active call guard');
r.intentAt=Date.now();writeFileSync(out,JSON.stringify(r,null,2)+'\n');
if(mode==='cold')r.forceStop=adb('shell','am','force-stop','com.rorasocial.app');
// No package/component restriction: Android must resolve the verified web link.
r.launch=adb('shell','am','start','-W','-a','android.intent.action.VIEW','-d',url);
const expr=`(()=>{const s='.v-postFocus,[data-role="phone-post-focus"],[data-role="reader-view"],[data-role="showcase-workview"],[data-role="entry-ledger"],[data-role="dl-detail"]';return {route:location.pathname,query:location.search,viewport:{width:innerWidth,height:innerHeight,top:visualViewport?.offsetTop,heightVisible:visualViewport?.height},focus:[...document.querySelectorAll(s)].map(e=>({role:e.getAttribute('data-role'),id:e.getAttribute('data-post-id'),rect:e.getBoundingClientRect().toJSON(),tagged:e.textContent.includes('[sweep-test] R225')})),tagged:document.body.textContent.includes('[sweep-test] R225')}})()`;
for(let i=0;i<12;i++){try{const p=phone('web','eval',expr);r.samples.push(p);if(p.value?.focus?.some(e=>e.tagged)){if(i>1)break;}}catch{r.samples.push({at:new Date().toISOString(),notReady:true});}await new Promise(resolve=>setTimeout(resolve,400));}
r.finalStatus=phone('status');r.finishedAt=new Date().toISOString();writeFileSync(out,JSON.stringify(r,null,2)+'\n');process.stdout.write(JSON.stringify(r)+'\n');
