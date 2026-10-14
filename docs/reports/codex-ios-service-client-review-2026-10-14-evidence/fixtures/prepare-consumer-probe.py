from pathlib import Path
here=Path(__file__).resolve().parent
boot=(here.parent/'feed-batch1/evidence/boot.cjs').read_text(encoding='utf-8').replace('http://127.0.0.1:5193','http://127.0.0.1:4186')
guard="""async page => {
await page.route('**/*', route => {
 const u=new URL(route.request().url());
 if(u.origin==='http://127.0.0.1:4186'&&!/^\\/(rora|api|verses|uploads|media|health)(\\/|$)/.test(u.pathname))return route.continue();
 if(u.protocol==='data:')return route.continue();
 return route.abort('blockedbyclient');
});
await page.routeWebSocket('**/*',ws=>ws.close());
"""
boot=boot.replace('async (page) => {',guard,1)
probe=(here.parent/'feed-batch2/probes/cancel-resolution.cjs').read_text(encoding='utf-8')
probe=probe.replace("['uncertain-root','uncertain-reply','definite-root','definite-reply','access-loss','expired','wrong-work','wrong-parent','wrong-text']","['uncertain-root','definite-reply']")
probe=probe.replace("await sheet.waitFor({state:'detached'});await open();", "await sheet.waitFor({state:'detached'}); const notice=page.locator('.rora-service-dialog'); if(await notice.count()){await notice.getByRole('button',{name:'Close',exact:true}).click();await notice.waitFor({state:'detached'});} await open();")
combined='async page => { await ('+boot+')(page); const cancel = await ('+probe+')(page); return {atUtc:new Date().toISOString(),cancel}; }'
(here/'comments-consumer-probe.cjs').write_bytes(combined.encode())
feed="""async page => {
 const assert=(ok,message)=>{if(!ok)throw Error(message);};
 const results=[];
 const original=await page.evaluate(async()=>{const {default:a}=await import('/src/axios.jsx');return (await a.get('/rora/main/feed/joined-verses')).data;});
 const count=await page.locator('.main-recipe-card').count();assert(count>0,'No fixture feed cards');
 let failing=true,reads=0;
 await page.route('**/rora/main/feed/joined-verses*',r=>{reads++;return failing?r.fulfill({status:503,json:{code:'database_unavailable'}}):r.fulfill({json:original});});
 await page.evaluate(async()=>{const {default:a}=await import('/src/axios.jsx');await a.get('/rora/main/feed/joined-verses').catch(()=>{});});
 const modal=page.locator('.rora-service-dialog');await modal.waitFor();
 await modal.getByRole('button',{name:'Try again',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.rora-service-actions button')?.disabled===false);
 assert(await page.locator('.main-recipe-card').count()===count,'Failed retry removed existing Feed');results.push('Failed retry retains actual Feed cards');
 failing=false;await modal.getByRole('button',{name:'Try again',exact:true}).click();await modal.waitFor({state:'hidden'});
 assert(await page.locator('.main-recipe-card').count()===count,'Successful retry duplicated or removed Feed cards');results.push('Successful scoped retry recovers without duplicates');
 assert(reads===3,'Unexpected read retry fanout');results.push('Exactly one GET for each explicit read/retry');
 return {results,reads,cards:count};
}"""
(here/'feed-consumer-probe.cjs').write_bytes(('async page => { await ('+boot+')(page);return await ('+feed+')(page); }').encode())
