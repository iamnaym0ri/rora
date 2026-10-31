async page => {
  const origin='http://127.0.0.1:4254';let checks=0,external=0,realApi=0;const errors=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message));
  // CLI owns browser dialogs; suppress only the fixture's navigation prompt.
  // Reload recovery is under test here, not beforeunload confirmation UI.
  await page.addInitScript(()=>{const add=window.addEventListener.bind(window);window.addEventListener=(type,...rest)=>{if(type!=='beforeunload')add(type,...rest);};});
  const check=(v,label)=>{if(!v)throw Error(label);checks++;};
  await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin){external++;return route.abort();}if(/^\/(rora|api|verses)\//.test(u.pathname)){realApi++;return route.abort();}if(u.pathname==='/favicon.ico')return route.fulfill({status:204,body:''});return route.continue();});
  const snapshot=()=>page.locator('body').ariaSnapshot();
  const click=async loc=>{await snapshot();await loc.click();};
  const fill=async(loc,value)=>{await snapshot();await loc.fill(value);};
  const caption=()=>page.getByPlaceholder('Say something. Drop #tags. Set the tone.');
  const tab=async name=>click(page.getByRole('tab',{name:new RegExp(name)}));
  const submit=()=>page.locator('.pc-header .pc-actions button').last();
  const draft=()=>page.evaluate(()=>window.fixtureDraft());
  const calls=()=>page.evaluate(()=>window.fixtureCalls);
  const remove=()=>page.getByRole('button',{name:'Remove refused files',exact:true});
  const open=async(code,edit=false)=>{
    await page.evaluate(()=>{window.fixtureStore?.clear();for(const id of [998,996])localStorage.removeItem(`rora:aesthetics:postDraft:${id}`);});
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs1-desktop.html?code=${code}${edit?'&postId=997':''}`);
    await caption().waitFor();
  };
  const pick=async name=>{const bytes=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=8;c.getContext('2d').fillRect(0,0,8,8);return c.toDataURL('image/png').split(',')[1];});await snapshot();await page.locator('input[type=file]').setInputFiles({name,mimeType:'image/png',buffer:Buffer.from(bytes,'base64')});};
  const prepare=async(code,edit=false)=>{await open(code,edit);await fill(caption(),'[sweep-test] caption retained');await pick('benign.png');await tab('Review');await page.getByRole('combobox').selectOption('private');};
  await page.setViewportSize({width:1280,height:900});
  for(const edit of [false,true])for(const code of ['file_too_large_to_check','unsupported_media_type','invalid_media_bytes']){
    await prepare(code,edit);await click(submit());await remove().waitFor();
    const expected=code==='file_too_large_to_check'?'This file is too large to check.':"this file can't be used";
    check((await page.getByRole('alert').textContent()).includes(expected),'safe exact refusal copy');
    check(!(await page.locator('body').innerText()).includes('Provider detail'),'no raw provider detail');
    check((await draft()).code===code&&(await draft()).draft.caption==='[sweep-test] caption retained','durable refusal preserves caption');
    check((await draft()).draft.visibility==='private','privacy retained');
    check((await draft()).draft.media.length===(edit?1:0),'only refused local media removed');
    check(!JSON.stringify(await draft()).includes('blob:')&&(await draft()).draft.missingFiles.length===0,'no temporary URLs or rejected reselection');
    check((await calls()).length===1&&(await calls())[0].files.join()==='benign.png','one actual multipart request');
    check(await submit().isDisabled(),'no same-file retry');
    check(await page.evaluate(()=>window.fixtureRevoked.length)>0,'refused preview URL released');
    await tab('Content');check(await page.locator('input[type=file]').isDisabled(),'attachment blocked until explicit removal');
    await fill(caption(),'[sweep-test] revised caption');await tab('Review');
    check(await submit().isDisabled(),'prose edit cannot release refusal');
    if(!edit&&code==='file_too_large_to_check')await page.screenshot({path:'../output/playwright/cs1-desktop-refusal.png'});
    await page.reload();await remove().waitFor();
    check((await calls()).length===0,'reload cannot resend');
    check(await caption().inputValue()==='[sweep-test] revised caption','latest prose restored');
    check(!(await page.getByRole('alert').textContent()).includes('Reselect'),'no rejected-file reselection advice');
    await tab('Review');check(await submit().isDisabled(),'durable fence after reload');
    check(await page.getByRole('combobox').inputValue()==='private','privacy restored');
    await click(remove());check((await calls()).length===0&&(await draft()).code==='','removal is local');
    await page.reload();await caption().waitFor();check(await caption().inputValue()==='[sweep-test] revised caption','acknowledging refusal does not discard draft');
    await pick('replacement.png');await tab('Review');await page.evaluate(()=>{window.fixtureMode='success';});await click(submit());
    await page.locator('[data-role="post-curation-edit-review"]').waitFor();
    check((await calls()).length===1&&(await calls())[0].files.join()==='replacement.png','replacement only');
    check((await calls())[0].meta.mediaMeta.filter(x=>x.url).length===(edit?1:0),'existing edit media retained in request');
    check(await page.evaluate(()=>window.fixtureIntents.length)===0,'held never announced as published');
    check((await draft())===null,'accepted held request clears refusal record');
    check(await submit().isDisabled(),'held prevents another submit');
    check(await page.evaluate(()=>window.fixtureStore.get(999,'unrelated').text)==='preserve','unrelated recovery row intact');
  }
  await prepare('content_refused');await page.evaluate(()=>{window.fixtureStatus=422;});await click(submit());await page.getByRole('alert').waitFor();
  check(await submit().isDisabled()&&await draft()===null,'existing text refusal fence retained');
  await tab('Content');check(await page.locator('.pc-thumbs button').count()===1,'text refusal retains staged file');
  await fill(caption(),'[sweep-test] revised benign text');await tab('Review');check(await submit().isEnabled(),'text correction remains possible');
  for(const variant of ['status','body']){
    await prepare('file_too_large_to_check');await page.evaluate(v=>{if(v==='status')window.fixtureStatus=503;else window.fixtureReason='request_body_too_large';},variant);
    await click(submit());await page.getByRole('alert').waitFor();
    check(await draft()===null,'look-alike rejection not classified');
    await tab('Content');check(await page.locator('.pc-thumbs button').count()===1,'look-alike retains staged file');
  }
  await prepare('file_too_large_to_check');await page.evaluate(()=>{window.fixtureDelay=true;});await click(submit());await page.waitForFunction(()=>typeof window.fixtureRelease==='function');
  await snapshot();await page.getByRole('combobox').selectOption('followers');
  await page.evaluate(()=>window.fixtureSetOpen(false));await page.getByRole('button',{name:'Fixture reopen'}).waitFor();
  await page.evaluate(()=>window.fixtureRelease());await page.waitForFunction(()=>window.fixtureDraft()?.code);
  await click(page.getByRole('button',{name:'Fixture reopen',exact:true}));await remove().waitFor();
  check((await calls()).length===1&&await caption().inputValue()==='[sweep-test] caption retained'&&(await draft()).draft.visibility==='followers','late refusal preserves latest settings before reopen');
  check((await draft()).draft.missingFiles.length===0,'late refusal does not ask for rejected file');
  await click(remove());await pick('new-selection.png');await page.reload();await caption().waitFor();
  check((await page.getByRole('alert').textContent()).includes('Reselect'),'later unsubmitted replacement gets a reselection notice');
  check((await draft()).draft.missingFiles.join()==='new-selection.png'&&!JSON.stringify(await draft()).includes('blob:'),'only replacement metadata survives reload');
  await prepare('file_too_large_to_check');await page.evaluate(()=>{window.fixtureDelay=true;});await click(submit());await page.waitForFunction(()=>typeof window.fixtureRelease==='function');
  await page.evaluate(()=>window.fixtureSetVerse(996));await caption().waitFor();await page.evaluate(()=>window.fixtureRelease());await page.waitForTimeout(100);
  check(await remove().count()===0&&await draft()===null,'old destination cannot paint or persist refusal');
  check(await caption().inputValue()===''&&await page.locator('input[type=file]').isEnabled(),'new destination starts clean and usable');
  await prepare('file_too_large_to_check');await page.evaluate(()=>{window.fixtureDelay=true;});await click(submit());await page.waitForFunction(()=>typeof window.fixtureRelease==='function');
  await page.evaluate(()=>{
    const retained=JSON.parse(localStorage.getItem('rora:aesthetics:postDraft:998'));
    window.fixtureStore.put(999,'draft:aesthetic-desktop:996:new',{code:'unsupported_media_type',draft:{...retained,caption:'[sweep-test] destination draft',media:[]}});
    window.fixtureWrites=[];const put=window.fixtureStore.put.bind(window.fixtureStore);
    window.fixtureStore.put=(...args)=>{if(args[1]==='draft:aesthetic-desktop:996:new')window.fixtureWrites.push(args[2]);return put(...args);};
    window.fixtureSetVerse(996);
  });
  await remove().waitFor();await page.waitForFunction(()=>document.querySelector('textarea')?.value==='[sweep-test] destination draft');
  await page.evaluate(()=>window.fixtureRelease());await page.waitForTimeout(100);
  check(await caption().inputValue()==='[sweep-test] destination draft','destination recovery survives late source refusal');
  check(await page.evaluate(()=>window.fixtureWrites.length>0&&window.fixtureWrites.every(x=>x.draft.caption==='[sweep-test] destination draft')),'no intermediate old-destination recovery writes');
  await prepare('file_too_large_to_check');
  await page.evaluate(()=>{window.fixtureOriginalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new Error('fixture quota');};});
  await click(submit());await remove().waitFor();
  check(await submit().isDisabled(),'storage failure keeps in-memory refusal fence');
  check((await page.getByRole('alert').textContent()).includes('cannot be saved'),'storage failure is visible with refusal');
  await page.evaluate(()=>{Storage.prototype.setItem=window.fixtureOriginalSetItem;});
  await prepare('file_too_large_to_check');await page.evaluate(()=>{window.fixtureDelay=true;});await click(submit());await page.waitForFunction(()=>typeof window.fixtureRelease==='function');
  await page.evaluate(()=>{window.fixtureRetire();window.fixtureRelease();});await page.waitForTimeout(100);
  check(await draft()===null,'retired account cannot write refusal');
  check(external===0&&realApi===0,'isolated network');check(errors.length===0,'no runtime errors');
  return{checks,external,realApi,errors};
}
