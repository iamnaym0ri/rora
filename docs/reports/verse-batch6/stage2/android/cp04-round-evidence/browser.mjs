async page=>{
 const root='C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-round-evidence/',results=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:384,height:832});
 for(const variant of ['role-refused','role-in-use'])for(const recipe of ['reader','channel_hub','showcase_wall']){
  await page.goto(`http://127.0.0.1:4197/?reset=1&recipe=${recipe}&variant=${variant}`);
  await page.getByRole('button',{name:'Roles Choose what each role can do'}).click();
  await page.getByRole('button',{name:'Helper 1 members',exact:true}).click();
  await page.getByLabel('Role name',{exact:true}).fill('Helper renamed');
  await page.getByRole('button',{name:'Save role',exact:true}).click();
  const notice=page.locator('.cp-task-page [role=status]').first();await notice.waitFor();
  await notice.scrollIntoViewIfNeeded();await page.screenshot({path:root+recipe+'-'+variant+'.png'});
  const proof=await page.evaluate(()=>({requests:window.__CP04_FIXTURE__.requests,roles:window.__CP04_FIXTURE__.data.roles,operations:window.__CP04_FIXTURE__.operations(),overflow:document.documentElement.scrollWidth>innerWidth}));
  const text=await notice.innerText();
  if(variant==='role-refused'&&!['role limit','no longer recognised','only to the owner'].every(x=>text.includes(x)))throw Error('Missing reason');
  if(variant==='role-in-use'&&(!text.includes('New volunteers')||proof.requests.at(-1).method!=='get'))throw Error('Conflict not named/reloaded');
  if(await page.getByLabel('Role name',{exact:true}).inputValue()!=='Helper renamed')throw Error('Draft lost');
  if(proof.requests.filter(x=>x.method==='put').length!==1||proof.operations.length)throw Error('Bad pending/retry');
  results.push({recipe,variant,text,...proof});
 }
 return {results,errors};
}
