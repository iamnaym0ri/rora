async page => {
 const output='C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp05-installed-evidence',results=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:390,height:844});
 const shot=async name=>{await page.screenshot({path:`${output}/s223-${name}.png`});results.push({name,proof:await page.evaluate(()=>({text:document.querySelector('main').innerText,requests:window.__CP05_FIXTURE__.requests,operations:window.__CP05_FIXTURE__.operations(),overflow:document.documentElement.scrollWidth>innerWidth}))});};
 for(const variant of ['admission-failed','admission-state','admission-retry-failed']){
  await page.goto(`http://127.0.0.1:4197/?reset=1&variant=${variant}&recipe=showcase`);
  await page.getByRole('button',{name:'File',exact:true}).click();await page.getByLabel('Title',{exact:true}).fill('Stored moodboard');
  await page.locator('input[type=file]').setInputFiles({name:'mood.png',mimeType:'image/png',buffer:Buffer.from('fixture')});
  await page.getByRole('button',{name:'Upload resource',exact:true}).click();
  await page.getByRole('button',{name:'Check saved resource',exact:true}).waitFor();await shot(`${variant}-first`);
  await page.getByRole('button',{name:'Check saved resource',exact:true}).click();await page.getByRole('button',{name:'Retry same addition',exact:true}).waitFor();await shot(`${variant}-read`);
  await page.getByRole('button',{name:'Retry same addition',exact:true}).click();
  await page.waitForFunction(()=>window.__CP05_FIXTURE__.requests.filter(r=>r.method==='post').length===2);
  if(variant==='admission-retry-failed') await page.getByText(/The file is stored and held/).first().waitFor();else await page.getByText(/Uploaded. Being checked/).first().waitFor();
  const writes=await page.evaluate(()=>window.__CP05_FIXTURE__.requests.filter(r=>r.method==='post'));
  if(writes.length!==2||writes[0].operationId!==writes[1].operationId||JSON.stringify(writes[0].body)!==JSON.stringify(writes[1].body))throw Error('new upload identity');
  await shot(`${variant}-retry`);
 }
 for(const variant of ['partial-read','placement-unknown','refused-read','missing-access']){
  await page.goto(`http://127.0.0.1:4197/?reset=1&variant=${variant}&recipe=hub`);
  await page.getByRole('button',{name:'Text',exact:true}).click();await page.getByLabel('Title',{exact:true}).fill('Retained note');await page.getByLabel('Body',{exact:true}).fill('Keep this text.');
  await page.getByRole('button',{name:'Create resource',exact:true}).click();await page.getByRole('button',{name:'Check saved resource',exact:true}).click();
  await page.getByText(({'partial-read':/Placement not attached/,'placement-unknown':/confirm the placement/,'refused-read':/Your access has changed/,'missing-access':/with your current access/})[variant]).first().waitFor();
  if(await page.evaluate(()=>window.__CP05_FIXTURE__.requests.filter(r=>r.method==='post').length)!==1)throw Error('refused read resent');
  await shot(variant);
  if(variant==='refused-read'){
   await page.goto('http://127.0.0.1:4197/?variant=refused-read');await page.getByRole('button',{name:'Continue saved resource draft',exact:true}).click();
   await page.locator('[data-role=resource-body-input]').waitFor();
   if(await page.locator('[data-role=resource-body-input]').inputValue()!=='Keep this text.')throw Error('draft lost');await shot('refused-draft-reopened');
  }
 }
 if(errors.length||results.some(r=>r.proof.overflow))throw Error(JSON.stringify({errors,overflow:results.filter(r=>r.proof.overflow)}));
 return {results,errors};
}
