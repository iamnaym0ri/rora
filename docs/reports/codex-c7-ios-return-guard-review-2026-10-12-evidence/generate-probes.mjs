import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('./', import.meta.url);
const original = readFileSync(new URL('imac-latency.cli.js', root), 'utf8').replace(/\r\n/g, '\n');
let base = original.slice(0, original.indexOf('const returned=await capture(),errors=[];'));
base = base.replace('async(page)=>{', "async(page)=>{ await page.goto('about:blank'); await page.unrouteAll();");
base = base.replace("await page.route('**/rora/main/messages/look-into/thread**',route=>route.fulfill({json:{selfSubaccountId:9001,thread:{title:'Journey'},messages:rows,pagination:{nextCursor:null}}}));", `const held=[]; let phase='initial'; const mutations=[];
await page.route('**/rora/main/messages/look-into/thread**',async route=>{if(phase==='initial')return route.fulfill({json:{selfSubaccountId:9001,thread:{title:'Journey'},messages:rows,pagination:{nextCursor:null}}}); await new Promise(done=>held.push({route,done}));});
await page.route('**/rora/main/messages/look-into/**',async route=>{if(route.request().method()!=='GET'){mutations.push({path:new URL(route.request().url()).pathname,method:route.request().method()});return route.fulfill({status:403,json:{error:'fixture mutation forbidden'}})}return route.fallback()});`);
base = base.replace('returning=true;let firstBack;', "returning=true;phase='restore';let firstBack;");
const tail = `
const initial = await capture();
const composer = () => page.evaluate(() => {
 const input=document.querySelector('.main-chat-compose-textarea'),send=document.querySelector('.main-chat-send-btn');
 return input&&send?{canReply:!input.disabled,canSend:!send.disabled}:null;
});
const attempt = () => page.evaluate(async () => {
 const el=document.querySelector('.main-chat-send-btn'),props=el?.[Object.keys(el).find(k=>k.startsWith('__reactProps'))];
 if(!props?.onClick)return false;await props.onClick();return true;
});
const gated = await composer();const handlerInvoked=await attempt();
const heldCount=held.length;if(!heldCount)throw Error('No held restore request');
const release = async (entry,status) => {await entry.route.fulfill(status===200?{json:{selfSubaccountId:9001,messages:rows,pagination:{nextCursor:null}}}:{status,json:{error:'Review fixture '+status}});entry.done();};
// StrictMode starts two actual restore effects. Newest answer wins.
await release(held.at(-1), STATUS); await page.waitForTimeout(200);
for(const entry of held.slice(0,-1))await release(entry,200);
await page.waitForTimeout(250);
const settled=await capture(),after=await composer();
const visible=await page.locator('.main-chat-body').innerText();
const persisted=await page.evaluate(()=>({history:JSON.stringify(history.state),storage:JSON.stringify({...localStorage,...sessionStorage})}));
const errors=[];
if(initial.phoneView!=='thread'||initial.header!==before.header||initial.anchor?.id!==before.anchor?.id)errors.push('instant snapshot missing');
if(!gated||gated.canReply||gated.canSend||!handlerInvoked||mutations.some(x=>!x.path.endsWith('/read')))errors.push('mutation gate failed');
if(STATUS===200){if(!after?.canReply||!visible.includes('Journey message'))errors.push('successful refresh did not restore actions/rows');}
else{if(after?.canReply||!visible.includes('Review fixture '+STATUS))errors.push('failed refresh feedback/gate absent');}
if(persisted.history.includes('Journey message')||persisted.storage.includes('Journey message'))errors.push('private rows persisted');
return {status:STATUS,heldCount,initial,gated,handlerInvoked,settled,after,visibleFeedback:STATUS===200?'rows':visible,mutations,privateRowsInHistoryOrStorage:false,errors,pass:errors.length===0};
}
`;
for(const status of [200,403,404,500])writeFileSync(new URL('refresh-'+status+'.cli.js',root),base+tail.replaceAll('STATUS',String(status)));

