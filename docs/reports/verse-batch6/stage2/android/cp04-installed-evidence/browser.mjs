async page=>{
 const root='C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-installed-evidence/',results=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:384,height:832});
 for(const recipe of ['reader','channel_hub','showcase_wall']){
  await page.goto(`http://127.0.0.1:4197/?reset=1&recipe=${recipe}&variant=revision-conflict`);
  await page.getByRole('button',{name:'Roles Choose what each role can do'}).click();
  await page.getByRole('button',{name:'Helper 1 members',exact:true}).click();
  await page.getByLabel('Role name',{exact:true}).fill('Helper renamed');
  await page.getByRole('button',{name:'Save role',exact:true}).click();
  const notice=page.locator('.cp-task-page [role=status]').first();await notice.waitFor();
  if(!(await notice.innerText()).includes('Roles changed since you opened them'))throw Error('Conflict copy');
  await notice.scrollIntoViewIfNeeded();await page.screenshot({path:root+recipe+'-revision-conflict.png'});
  let proof=await page.evaluate(()=>({requests:window.__CP04_FIXTURE__.requests,roles:window.__CP04_FIXTURE__.data.roles,operations:window.__CP04_FIXTURE__.operations(),overflow:document.documentElement.scrollWidth>innerWidth}));
  if(proof.requests.filter(x=>x.method==='put').length!==1||proof.requests.at(-1).method!=='get'||proof.operations.length)throw Error('Bad conflict recovery');
  if(await page.getByLabel('Role name',{exact:true}).inputValue()!=='Helper renamed')throw Error('Draft lost');
  results.push({recipe,step:'conflict',...proof});
  await page.getByRole('button',{name:'Save role',exact:true}).click();
  await page.getByRole('button',{name:'Greeter 1 members',exact:true}).waitFor();
  proof=await page.evaluate(()=>({requests:window.__CP04_FIXTURE__.requests,roles:window.__CP04_FIXTURE__.data.roles}));
  const retry=proof.requests.filter(x=>x.method==='put')[1];
  if(retry.body.expectedRolesRevision!=='3d95e9961008261f'||!retry.body.roles.some(r=>r.id==='greeter'))throw Error('Concurrent role overwritten');
  results.push({recipe,step:'explicit-reapply',...proof});
  await page.getByRole('button',{name:'Helper renamed 1 members',exact:true}).click();
  await page.getByRole('button',{name:'Remove role',exact:true}).click();
  await page.screenshot({path:root+recipe+'-remove-consequence.png'});
  await page.getByRole('button',{name:'Remove role',exact:true}).click();
  await page.getByRole('button',{name:'Greeter 1 members',exact:true}).waitFor();
  proof=await page.evaluate(()=>({requests:window.__CP04_FIXTURE__.requests,roles:window.__CP04_FIXTURE__.data.roles,operations:window.__CP04_FIXTURE__.operations()}));
  if(proof.roles.some(r=>r.id==='helper')||proof.operations.length)throw Error('Removal failed');
  results.push({recipe,step:'removal',...proof});
 }
 return {results,errors};
}
