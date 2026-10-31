async page => {
  const origin='http://127.0.0.1:4255';let checks=0,external=0,realApi=0;const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const check=(v,label)=>{if(!v)throw Error(label);checks++;};
  await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin){external++;return route.abort();}if(/^\/(rora|api|verses)\//.test(u.pathname)){realApi++;return route.abort();}if(u.pathname==='/favicon.ico')return route.fulfill({status:204,body:''});return route.continue();});
  const snapshot=()=>page.locator('body').ariaSnapshot();
  const click=async loc=>{await snapshot();await loc.click();};
  const fill=async(loc,value)=>{await snapshot();await loc.fill(value);};
  const role=name=>page.locator(`[data-role="${name}"]`);
  const draft=()=>page.evaluate(()=>window.fixtureDraft());
  const calls=()=>page.evaluate(()=>window.fixtureCalls);
  const open=async(code,edit=false)=>{await page.evaluate(()=>window.fixtureStore?.clear());await page.goto(`${origin}/tests/fixtures/platform-sweep-cs1-aesthetic.html?code=${code}${edit?'&postId=997':''}`);await role('composer-caption').waitFor();};
  const pick=async name=>{const bytes=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=8;c.getContext('2d').fillRect(0,0,8,8);return c.toDataURL('image/png').split(',')[1];});await snapshot();await page.locator('input[type=file]').setInputFiles({name,mimeType:'image/png',buffer:Buffer.from(bytes,'base64')});};
  const prepare=async(code,edit=false)=>{await open(code,edit);await fill(role('composer-caption'),'[sweep-test] caption retained');await pick('benign.png');};
  await page.setViewportSize({width:390,height:844});
  for(const edit of [false,true])for(const code of ['file_too_large_to_check','unsupported_media_type','invalid_media_bytes']){
    await prepare(code,edit);await click(role('composer-publish'));await role('composer-upload-error').waitFor();
    const expected=code==='file_too_large_to_check'?'This file is too large to check.':"this file can't be used";
    check((await role('composer-upload-error').textContent()).includes(expected),'safe exact refusal copy');
    check(!(await page.locator('body').innerText()).includes('Provider detail'),'no raw provider detail');
    check((await draft()).fileRefusal===code&&(await draft()).caption==='[sweep-test] caption retained','durable refusal preserves caption');
    check((await draft()).missingFiles.length===0,'no rejected-file reselection metadata');
    check(await role('media-count').textContent()===(edit?'1/10':'0/10'),'refused new files removed; existing media retained');
    check((await calls()).length===1&&(await calls())[0].files[0]==='benign.png','one actual multipart request');
    check(await role('composer-publish').isDisabled()&&await role('composer-retry-all').count()===0,'no same-file retry');
    check(await role('toolbar-add-media').isDisabled()&&await page.locator('input[type=file]').isDisabled(),'replacement waits for explicit removal');
    await fill(role('composer-caption'),'[sweep-test] revised caption');
    check(await role('composer-publish').isDisabled(),'prose edit cannot release refused bytes');
    if(!edit&&code==='file_too_large_to_check')await page.screenshot({path:'../output/playwright/cs1-aesthetic-refusal.png'});
    await page.reload();await page.getByRole('button',{name:'Remove refused files',exact:true}).waitFor();
    check((await calls()).length===0&&await role('composer-publish').isDisabled(),'reload cannot resend');
    check((await draft()).caption==='[sweep-test] revised caption','latest prose restored');
    check(!(await role('composer-upload-error').textContent()).includes('Reselect'),'no reselection advice');
    await click(page.getByRole('button',{name:'Remove refused files',exact:true}));
    check((await calls()).length===0&&(await draft()).caption==='[sweep-test] revised caption','explicit removal stays local and keeps draft');
    await pick('replacement.png');await page.evaluate(()=>{window.fixtureMode='success';});await click(role('composer-publish'));await role('composer-edit-review').waitFor();
    check((await calls()).length===1&&(await calls())[0].files.join()==='replacement.png','replacement only');
    check(await page.evaluate(()=>window.fixtureIntents.length)===0,'held never announced as published');
    check(await page.evaluate(()=>window.fixtureStore.get(999,'unrelated').text)==='preserve','unrelated row intact');
  }
  await prepare('content_refused');await page.evaluate(()=>{window.fixtureStatus=422;});await click(role('composer-publish'));await role('composer-upload-error').waitFor();
  check(await role('composer-publish').isDisabled()&&await role('composer-retry-all').count()===0,'text refusal keeps existing no-retry fence');
  check(!(await draft()).fileRefusal&&await role('media-count').textContent()==='1/10','text refusal does not consume files');
  await fill(role('composer-caption'),'[sweep-test] revised benign text');
  check(await role('composer-publish').isEnabled(),'text correction remains possible');
  // Wrong-status and whole-request limits must not be misclassified as a file refusal.
  for(const variant of ['status','body']){
    await prepare('file_too_large_to_check');await page.evaluate(v=>{if(v==='status')window.fixtureStatus=503;else window.fixtureReason='request_body_too_large';},variant);
    await click(role('composer-publish'));await role('composer-upload-error').waitFor();
    check(!(await draft()).fileRefusal,'look-alike rejection not classified');
    check(await role('media-count').textContent()==='1/10','look-alike retains staged file');
  }
  await prepare('file_too_large_to_check');await page.evaluate(()=>{window.fixtureDelay=true;});await click(role('composer-publish'));await page.waitForFunction(()=>typeof window.fixtureRelease==='function');
  await page.evaluate(()=>window.fixtureSetOpen(false));await page.evaluate(()=>window.fixtureRelease());await page.waitForFunction(()=>window.fixtureDraft()?.fileRefusal);
  await click(page.getByRole('button',{name:'Fixture reopen',exact:true}));await page.getByRole('button',{name:'Remove refused files',exact:true}).waitFor();
  check((await calls()).length===1&&(await draft()).missingFiles.length===0,'late refusal persists without reselection or resend');
  await prepare('file_too_large_to_check');await page.evaluate(()=>{window.fixtureDelay=true;});await click(role('composer-publish'));await page.waitForFunction(()=>typeof window.fixtureRelease==='function');
  await page.evaluate(()=>{window.fixtureRetire();window.fixtureRelease();});await page.waitForTimeout(100);
  check(!(await draft())?.fileRefusal,'retired account cannot write refusal');
  check(external===0&&realApi===0,'isolated network');check(errors.length===0,'no runtime errors');
  return{checks,external,realApi,errors};
}
