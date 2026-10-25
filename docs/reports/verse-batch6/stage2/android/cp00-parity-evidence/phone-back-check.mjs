import { execFileSync } from 'node:child_process';
import { appendFileSync,writeFileSync } from 'node:fs';
const prefix=process.argv[2];
if(!['ch','sw'].includes(prefix))throw Error('Expected ch or sw');
const call=(...args)=>{
 const result=JSON.parse(execFileSync(process.execPath,['fixture-phone.mjs',...args,'--as','android-managed VERSE-B6S2 android-mvodxfiu-ynnwu'],{encoding:'utf8',timeout:30000}));
 appendFileSync('phone-actions.jsonl',JSON.stringify({args,result})+'\n');if(!result.ok)throw Error(result.error);return result.value??result;
};
const metric=call('web','eval',`(()=>{const h=document.querySelector('.${prefix}-phone-chrome'),b=h.querySelector('.${prefix}-phone-back'),r=e=>e?.getBoundingClientRect().toJSON(),box=b.getBoundingClientRect();return {origin:location.origin,route:location.pathname+location.search,header:r(h),back:r(b),glyph:r(b.querySelector('svg')),title:r(h.querySelector('.${prefix}-phone-title')),menu:r(h.querySelector('.${prefix}-phone-menu')),edges:[box.x+1,box.right-1].map(x=>document.elementFromPoint(x,box.y+22)?.closest('button')===b),tap:{x:Math.round((box.right-1)*devicePixelRatio),y:Math.round((box.y+22)*devicePixelRatio)},outer:document.documentElement.scrollWidth-innerWidth}})()`);
if(metric.back.width<44||metric.back.height<44||!metric.edges.every(Boolean))throw Error('Back target invalid');
call('shot',`phone-${prefix}-header.png`);
// This read was immediately before native input in the newly added right edge.
call('tap',String(metric.tap.x),String(metric.tap.y));
const after=call('web','eval',`({route:location.pathname+location.search,back:!!document.querySelector('.${prefix}-phone-back'),keyboard:!!document.querySelector('input:focus,textarea:focus')})`);
call('shot',`phone-${prefix}-back.png`);
writeFileSync(`phone-${prefix}-metrics.json`,JSON.stringify({before:metric,after},null,2)+'\n');
if(after.back)throw Error('Back did not return to root');
process.stdout.write(JSON.stringify({prefix,back:metric.back,edges:metric.edges,after},null,2));
