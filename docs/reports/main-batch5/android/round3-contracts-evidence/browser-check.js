async page => {
  const results = [];
  const check = (ok, label, detail) => { if (!ok) throw Error(`${label}: ${JSON.stringify(detail)}`); results.push({label, detail}); };
  const base = 'http://127.0.0.1:5197/tests/fixtures/batch5-round3-contracts.html';
  const start = async query => {
    await page.goto(`${base}?${query}`);
    await page.locator('#identity-fixture').filter({hasText:'The authoritative owner description.'}).waitFor();
  };
  const writes = () => page.evaluate(()=>window.fixture.calls.filter(call=>call.method!=='get'));
  const cta = () => page.locator('.main-myverses-overlayEnterBtn').first();
  for (const width of [390, 834, 1440]) {
    await page.setViewportSize({width,height:844});
    for (const [state, label, development] of [['joinable','Join',false],['requestable','Request to join',false],
      ['requested','Request sent',false],['locked','Join',false],['in_development','Join',true],
      ['member','Enter',false],['member','Enter',true]]) {
      await start(`state=${state}${development?'&development=1':''}`);
      check(await cta().textContent() === label,`${width}: ${state}/${development} label`,await cta().textContent());
      const refused = development || state === 'locked';
      check((await cta().getAttribute('aria-disabled') === 'true') === refused,`${width}: ${state}/${development} refusal`);
      if (refused) {
        // This deliberately tappable refusal advertises aria-disabled.
        await cta().click({force:true});
        await page.getByText(development ? 'This verse is in development. Coming soon.' : 'This verse is locked',{exact:true}).waitFor();
        check((await writes()).length === 0,`${width}: refusal never writes`);
      }
    }
    await start('state=requestable');
    check(await page.locator('h2').first().textContent() === 'My Library', `${width}: identity name overrides preview`);
    check((await page.locator('h2').first().evaluate(el=>getComputedStyle(el).fontFamily)).includes('Georgia'), `${width}: native preview font`);
    await cta().click();
    await page.getByRole('button',{name:'Request sent',exact:true}).waitFor();
    check((await writes()).length===1,`${width}: request once`);
    check(await page.locator('[role=status]').count()===0,`${width}: request without toast`);
    await cta().click();
    const confirm=page.getByRole('dialog',{name:'Cancel your request?'});
    await confirm.waitFor();
    check(await confirm.evaluate(el=>Number(getComputedStyle(el).zIndex)>2147483000),`${width}: cancel above preview`);
    await confirm.getByRole('button',{name:'Keep request'}).click();
    check((await writes()).length===1,`${width}: keep does not cancel`);
    await cta().click(); await confirm.getByRole('button',{name:'Cancel request',exact:true}).click();
    await page.getByRole('button',{name:'Request to join',exact:true}).waitFor();
    check((await writes()).filter(call=>call.method==='delete').length===1,`${width}: cancel once`);
  }
  await page.setViewportSize({width:390,height:844});
  await start('state=joinable'); await cta().click(); await page.locator('#destination').waitFor();
  check(await page.locator('#destination').textContent()==='/verse/my-library/home','public Join enters immediately');
  check((await writes()).length===1,'public Join one mutation');
  await start('state=member'); await cta().click(); await page.locator('#destination').waitFor();
  check((await writes()).length===0,'member Enter never joins again');

  await start('state=requestable');
  await page.evaluate(()=>{window.fixture.mode='uncertain-committed';});
  await cta().click(); await page.getByRole('button',{name:'Request sent',exact:true}).waitFor();
  check((await writes()).length===1,'uncertain POST reconciles requested without resend');
  const calls = await page.evaluate(()=>window.fixture.calls);
  const postIndex=calls.findIndex(call=>call.method==='post');
  check(calls[postIndex-1].method==='get' && calls[postIndex+1].method==='get','request reads status before and after uncertain POST');
  await start('state=requestable');
  await page.evaluate(()=>{window.fixture.readError=true;});
  await cta().click(); await page.waitForTimeout(80);
  check((await writes()).length===0,'status unavailable prevents request');

  await start('state=requestable');
  await page.evaluate(()=>{window.fixture.held='write';});
  await cta().evaluate(button=>{button.click();button.click();});
  await page.waitForFunction(()=>window.fixture.release);
  check((await writes()).length===1,'same-frame duplicate request suppressed');
  await page.evaluate(()=>window.fixture.release());
  await page.getByRole('button',{name:'Request sent',exact:true}).waitFor();
  await page.evaluate(()=>{window.fixture.mode='join_request_accept_in_progress';});
  await cta().click();
  await page.getByRole('button',{name:'Cancel request',exact:true}).click();
  await page.getByText('Your request is being accepted. Try again to check.',{exact:true}).waitFor();
  check(await page.getByRole('dialog',{name:'Cancel your request?'}).count()===1,'cancel in progress keeps actionable confirmation');
  check((await writes()).filter(call=>call.method==='delete').length===1,'cancel in progress never retries automatically');

  for (const legacy of [false,true]) {
    await start(`inbox=1${legacy?'&legacy=1':''}`);
    await page.getByRole('button',{name:'Accept',exact:true}).waitFor();
    await page.getByRole('button',{name:"Open @requester's profile",exact:true}).click();
    check(await page.evaluate(()=>window.fixture.profiles.length)===1,`${legacy?'v1':'v2'} requester avatar opens profile`);
    const accepted = page.locator('.main-inbox-row').filter({hasText:'My Library invitation request accepted'});
    check(await accepted.count()===1,`${legacy?'v1':'v2'} accepted copy`);
    check(await accepted.locator('.main-inbox-actor-link,.main-inbox-row-avatarBtn').count()===0,`${legacy?'v1':'v2'} accepted actorless`);
    check((await accepted.locator('.verse-font-reader').first().evaluate(el=>getComputedStyle(el).fontFamily)).includes('Georgia'),`${legacy?'v1':'v2'} accepted native name`);
    await accepted.click();
    check(await page.evaluate(()=>window.fixture.opened[0]?.nav_target?.route)==='verse_preview',`${legacy?'v1':'v2'} accepted preview target`);
    for (const code of ['join_request_accept_in_progress','join_request_superseded','join_request_accept_failed']) {
      await page.evaluate(code=>{window.fixture.mode=code;window.fixture.calls=[];},code);
      await page.getByRole('button',{name:'Accept',exact:true}).click();
      await page.waitForFunction(()=>window.fixture.calls.some(call=>call.url.endsWith('/inbox/action')));
      await page.waitForTimeout(100);
      check(await page.getByRole('button',{name:'Accept',exact:true}).isEnabled(),`${legacy?'v1':'v2'} ${code}: retryable`);
      const seen=await page.evaluate(()=>window.fixture.calls);
      check(seen.filter(call=>call.method==='post').length===1 && seen.some(call=>call.method==='get' && /inbox(?:\/v2)?$/.test(call.url)),`${legacy?'v1':'v2'} ${code}: reread no resend`,seen.map(call=>call.method+':'+call.url));
    }
    await page.evaluate(()=>{window.fixture.mode='success';window.fixture.held='write';window.fixture.calls=[];});
    await page.getByRole('button',{name:'Accept',exact:true}).evaluate(button=>{button.click();button.click();});
    await page.waitForFunction(()=>window.fixture.release);
    check(await page.locator('.is-actionable').count()===1,`${legacy?'v1':'v2'} pending request not optimistically removed`);
    check((await writes()).length===1,`${legacy?'v1':'v2'} duplicate accept suppressed`);
    await page.evaluate(()=>window.fixture.release());
    await page.getByRole('button',{name:'Accept',exact:true}).waitFor({state:'detached'});
    check(await page.locator('.is-actionable').count()===0,`${legacy?'v1':'v2'} confirmed accept removes request`);
    await start(`inbox=1${legacy?'&legacy=1':''}`);
    await page.getByRole('button',{name:'Decline',exact:true}).click();
    await page.getByRole('button',{name:'Decline',exact:true}).waitFor({state:'detached'});
    check((await writes())[0]?.body.action==='decline',`${legacy?'v1':'v2'} decline contract`);
  }
  await start('state=requestable');
  const identities=await page.evaluate(()=>window.fixture.calls.filter(call=>call.url.endsWith('/engagement')));
  check(identities.length<=2 && identities.every(call=>call.method==='get'),'identity uses batched reads',identities);
  await page.screenshot({path:'output/playwright/b5-r3-contracts-preview.png'});
  return {passed:results.length,results};
}
