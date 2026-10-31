async page => {
  const origin='http://127.0.0.1:4254';let checks=0,external=0,realApi=0;const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const check=(v,label)=>{if(!v)throw Error(label);checks++;};
  await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin){external++;return route.abort();}if(/^\/(rora|api|verses)\//.test(u.pathname)){realApi++;return route.abort();}if(u.pathname==='/favicon.ico')return route.fulfill({status:204,body:''});return route.continue();});
  const snapshot=()=>page.locator('body').ariaSnapshot();
  const click=async loc=>{await snapshot();await loc.click();};
  const button=name=>page.getByRole('button',{name,exact:true});
  const fill=async(loc,value)=>{await snapshot();await loc.fill(value);};
  const draft=()=>page.evaluate(()=>window.fixtureDraft());
  const calls=()=>page.evaluate(()=>window.fixtureCalls);
  const posts=async()=>(await calls()).filter(c=>c.kind==='post');
  const publish=()=>page.locator('.main-composer-footer-right button');
  const open=async code=>{await page.evaluate(()=>window.fixtureStore?.clear());await page.goto(`${origin}/tests/fixtures/platform-sweep-cs1-main-composer.html?code=${code}`);await button('Post').waitFor();await click(button('Post'));};
  const pick=async name=>{const bytes=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=8;c.getContext('2d').fillRect(0,0,8,8);return c.toDataURL('image/png').split(',')[1];});await snapshot();await page.locator('input[type=file]').setInputFiles({name,mimeType:'image/png',buffer:Buffer.from(bytes,'base64')});};
  const prepare=async code=>{await open(code);await fill(page.getByPlaceholder('Write a caption (optional)'),'[sweep-test] caption retained');await pick('benign.png');await click(page.locator('.main-composer-progress').getByRole('button',{name:'Publish',exact:true}));};
  await page.setViewportSize({width:390,height:844});
  for(const code of ['file_too_large_to_check','unsupported_media_type','invalid_media_bytes']){
    await prepare(code);await click(publish());await button('Remove refused files').waitFor();
    const expected=code==='file_too_large_to_check'?'This file is too large to check.':"this file can't be used";
    check((await page.getByRole('alert').textContent()).includes(expected),'safe exact refusal copy');
    check(!(await page.locator('body').innerText()).includes('Provider detail'),'no raw provider detail');
    let row=await page.evaluate(()=>window.fixtureAction());
    check(row.fileRefusal===code&&row.state==='failed','durable refusal action marker');
    check((await draft()).caption==='[sweep-test] caption retained'&&(await draft()).fileRefusal===code,'draft and refusal retained');
    check((await draft()).mediaAssets.length===0&&(await draft()).missingFiles.length===0,'no rejected media/reselect metadata');
    check((await posts()).length===1&&(await posts())[0].files.length===1,'one actual multipart request');
    check(await button('Retry saved submission').count()===0,'no retry button');
    check(await publish().textContent()==='Publish' && await publish().isDisabled(),'refusal is not labelled as publishing');
    await click(page.getByText('Saved submission',{exact:true}));
    check(!(await page.locator('body').innerText()).includes('Attachments must be reselected'),'no instruction to reselect refused bytes');
    if(code==='file_too_large_to_check'){await button('Remove refused files').scrollIntoViewIfNeeded();await page.screenshot({path:'../output/playwright/cs1-main-composer-refusal.png'});}
    await page.reload();await button('Remove refused files').waitFor();
    check((await posts()).length===0,'reload cannot upload');
    check((await draft()).caption==='[sweep-test] caption retained','caption restored');
    await click(button('Clear saved attempt'));
    check(await publish().isDisabled(),'clear attempt cannot resubmit refused media');
    await click(page.locator('.main-composer-progress').getByRole('button',{name:'Compose',exact:true}));
    await fill(page.getByPlaceholder('Write a caption (optional)'),'[sweep-test] revised caption');
    check((await draft()).fileRefusal===code,'prose edit does not release refusal');
    await click(button('Remove refused files'));
    check((await draft()).caption==='[sweep-test] revised caption','explicit removal preserves prose');
    check((await posts()).length===0,'removal stays local');
    await pick('replacement.png');await page.evaluate(()=>{window.fixtureMode='success';});
    await click(page.locator('.main-composer-progress').getByRole('button',{name:'Publish',exact:true}));await click(publish());
    await page.getByText('Your post is in review',{exact:true}).waitFor();
    check((await posts()).length===1&&(await posts())[0].id!==row.id,'replacement uses fresh operation');
    check(await page.getByText('Posted to Main',{exact:true}).count()===0,'held response never presented as visible');
    check(await page.evaluate(()=>window.fixtureStore.get(999,'unrelated').text)==='preserve','unrelated row preserved');
  }
  await prepare('file_too_large_to_check');await page.evaluate(()=>{window.fixtureMode='unknown';});await click(publish());await button('Check outcome').waitFor();
  check(!(await draft()).fileRefusal,'uncertain response never consumes attachments');
  const uncertain=await page.evaluate(()=>window.fixtureAction());
  await click(button('Check outcome'));
  check((await posts()).length===1&&await button('Retry saved submission').count()===1,'status-first recovery retained');
  check((await page.evaluate(()=>window.fixtureAction())).id===uncertain.id,'unknown keeps operation id');
  // A late response is saved by the journal even after the component is gone.
  await prepare('file_too_large_to_check');await page.evaluate(()=>{window.fixtureDelay=true;});await click(publish());await page.waitForFunction(()=>typeof window.fixtureRelease==='function');
  await page.evaluate(()=>window.fixtureSetOpen(false));await page.evaluate(()=>window.fixtureRelease());await page.waitForFunction(()=>window.fixtureAction()?.fileRefusal);
  await click(button('Fixture reopen'));await button('Remove refused files').waitFor();
  check((await posts()).length===1,'late refusal not resent');
  check((await draft()).caption==='[sweep-test] caption retained'&&(await draft()).missingFiles.length===0,'late refusal preserves draft without reselection');
  check(external===0&&realApi===0,'local fixture only');check(errors.length===0,'no runtime errors');
  return{checks,external,realApi,errors};
}
