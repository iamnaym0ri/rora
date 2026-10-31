async page => {
  const origin = 'http://127.0.0.1:4231';
  let checks = 0, external = 0, realApi = 0, ui = 'phone'; const errors = [];
  page.setDefaultTimeout(10000); page.on('pageerror', e => errors.push(e.message));
  const check = (value, label) => { if (!value) throw Error(`${ui}: ${label}`); checks++; };
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(u.pathname)) { realApi++; return route.abort(); }
    if (u.pathname === '/favicon.ico') return route.fulfill({status:204,body:''});
    return route.continue();
  });
  const snapshot = () => page.locator('body').ariaSnapshot();
  const click = async loc => { await snapshot(); await loc.click(); };
  const composer = () => page.locator(ui === 'phone' ? '[data-role="phone-chat-composer"] textarea' : '.v-chat-compose input:not([type=file])');
  const reply = () => page.locator(ui === 'phone' ? '[data-role="phone-chat-replybar"]' : '.v-chat-replybar');
  const files = () => page.locator(ui === 'phone' ? '[data-role="phone-chat-pending"]' : '.v-chat-files');
  const alert = () => page.getByRole('alert');
  const remove = () => page.getByRole('button', {name:'Remove refused files',exact:true});
  const send = () => page.getByRole('button', {name:'Send message',exact:true});
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(c => c.method === 'patch' || /\/(dm\/message|chat\/send)$/.test(c.url)));
  const draft = () => page.evaluate(() => window.fixtureStore.entries(999, 'draft:verse-').map(row => row.value));
  const existingRow = () => ui === 'phone' ? page.locator('[data-msg-id="997"]') : page.locator('.v-chat-msg').filter({hasText:'Existing fixture message'}).first();
  const ready = async () => { await composer().waitFor(); await existingRow().waitFor(); await page.waitForFunction(() => window.fixtureCalls.some(c => c.url === '/rora/main/held-text')); };
  const open = async kind => {
    await page.evaluate(() => { sessionStorage.clear(); window.fixtureStore?.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-verse.html?kind=${kind}&ui=${ui}`); await ready();
    await page.evaluate(() => window.fixtureStore.put(999, 'unrelated', {text:'preserve'}));
  };
  const fill = async text => { await snapshot(); await composer().fill(text); };
  const pick = async name => {
    const bytes = await page.evaluate(() => { const c=document.createElement('canvas'); c.width=c.height=8; c.getContext('2d').fillRect(0,0,8,8); return c.toDataURL().split(',')[1]; });
    await snapshot(); await page.locator('input[type=file]').setInputFiles({name,mimeType:'image/png',buffer:Buffer.from(bytes,'base64')});
  };
  const prepare = async kind => {
    await open(kind); const row = existingRow(); await row.hover();
    await click(row.locator('summary')); await click(page.getByRole('menuitem',{name:'Reply',exact:true}));
    await fill('[sweep-test] retained reply'); await pick('benign.png');
  };
  for (const surface of ['phone', 'desktop']) {
    ui = surface; await page.setViewportSize(ui === 'phone' ? {width:393,height:852} : {width:1280,height:900});
    for (const kind of ['dm','room']) for (const code of ['file_too_large_to_check','unsupported_media_type','invalid_media_bytes']) {
      await prepare(kind);
      await page.evaluate(code => { window.fixtureMode='file-refused'; window.fixtureFileCode=code; },code);
      await click(send()); await remove().waitFor();
      check((await alert().innerText()).includes(code === 'file_too_large_to_check' ? 'This file is too large to check.' : "this file can't be used"),`${kind}/${code}: safe copy`);
      check(!(await page.locator('body').innerText()).includes('Provider detail'),'no provider detail');
      check(await files().count() === 0 && await page.locator(ui === 'phone' ? '[data-msg-id]' : '.v-chat-msg').count() === 1,'refused files and optimistic row removed');
      check(await composer().inputValue() === '[sweep-test] retained reply' && (await reply().innerText()).includes('Existing fixture message'),'text and reply retained');
      check((await writes()).length === 1,'one multipart submission');
      check(await page.evaluate(() => window.fixtureRevoked.length) > 0,'preview revoked');
      check(await send().isDisabled() && await page.locator('input[type=file]').isDisabled(),'send and attachment blocked');
      check(await page.getByRole('button',{name:'Retry',exact:true}).count() === 0,'no retry offered');
      check((await draft())[0].fileRefusal === code && !JSON.stringify(await draft()).includes('blob:'),'safe durable refusal');
      await fill('[sweep-test] edited after refusal'); await composer().press('Enter');
      check((await writes()).length === 1 && await send().isDisabled(),'edit and Enter cannot bypass refusal');
      if(kind==='dm'&&code==='file_too_large_to_check') await page.screenshot({path:`../output/playwright/cs1-verse-${ui}.png`,fullPage:true});
      await page.reload(); await ready(); await remove().waitFor();
      check((await writes()).length === 0 && await send().isDisabled(),'reload never resends');
      check((await composer().inputValue()).includes('edited after refusal') && await reply().count() === 1,'reload restores text and reply');
      await click(remove()); check((await writes()).length === 0 && (await draft())[0].fileRefusal === '', 'acknowledgement local only');
      await page.reload(); await ready(); check(await reply().count() === 1 && (await composer().inputValue()).includes('edited after refusal'),'acknowledgement keeps draft across reload');
      await pick('replacement.png'); await page.evaluate(()=>{window.fixtureMode='success';}); await click(send());
      await (ui === 'phone' ? page.locator('[data-msg-id="995"]') : page.locator('.v-chat-list .v-chat-text').filter({hasText:'edited after refusal'})).waitFor();
      check((await writes()).length === 1 && await page.evaluate(() => window.fixtureCalls.find(c => /\/(dm\/message|chat\/send)$/.test(c.url)).body.attachments.name) === 'replacement.png','replacement only');
      check(await composer().inputValue() === '' && await reply().count() === 0 && await files().count() === 0,'success clears submitted draft');
      check(await page.evaluate(()=>window.fixtureStore.get(999,'unrelated')?.text) === 'preserve','unrelated recovery preserved');
    }
    for (const mode of ['status','body','held']) {
      await prepare('dm'); await page.evaluate(mode => { window.fixtureMode=mode==='held'?'held':'file-refused'; if(mode==='status')window.fixtureStatus=503; if(mode==='body')window.fixtureReason='request_body_too_large'; },mode);
      await click(send()); await alert().waitFor();
      check(await remove().count() === 0 && await files().count() === 1,`${mode}: not a definite refusal`);
      check(await reply().count() === 1 && (await composer().inputValue()).includes('retained reply'),`${mode}: draft retained`);
      check(await page.getByRole('region',{name:'Your messages waiting for review'}).count() === 0,`${mode}: no invented hold`);
      check((await writes()).length === 1,`${mode}: no automatic resend`);
    }
    await open('room'); await fill('[sweep-test] held text only'); await click(send());
    await page.getByRole('region',{name:'Your messages waiting for review'}).waitFor();
    check(await composer().inputValue() === '', 'text-only held receipt unchanged');
    await prepare('dm'); await page.evaluate(()=>{window.fixtureMode='file-refused';window.fixtureDelaySend=true;}); await click(send());
    await page.waitForFunction(()=>window.fixtureFinishSend); await page.evaluate(()=>window.fixtureThread('993'));
    await page.waitForFunction(()=>window.fixtureCalls.some(c=>String(c.params?.threadId)==='993'));
    await fill('[sweep-test] other destination'); await page.evaluate(()=>window.fixtureFinishSend()); await page.evaluate(()=>new Promise(requestAnimationFrame));
    check(await remove().count() === 0 && await composer().inputValue() === '[sweep-test] other destination','late result cannot fence other destination');
    await prepare('dm'); await page.evaluate(()=>{window.fixtureMode='file-refused';window.fixtureDelaySend=true;}); await click(send());
    await page.waitForFunction(()=>window.fixtureFinishSend); await page.evaluate(()=>window.fixtureAccount()); await page.evaluate(()=>window.fixtureFinishSend()); await page.evaluate(()=>new Promise(requestAnimationFrame));
    check(await remove().count() === 0 && await composer().inputValue() === '', 'late old-account result ignored');
    check((await draft()).length === 0,'account transition removes prior private drafts');
    await prepare('dm'); await page.evaluate(()=>{window.fixtureMode='file-refused';window.fixtureStore.put=()=>false;}); await click(send()); await remove().waitFor();
    check((await alert().innerText()).includes('cannot be saved on this device') && await send().isDisabled(),'quota failure warns and keeps memory fence');
  }
  check(errors.length === 0 && external === 0 && realApi === 0,'no runtime errors or external/real API traffic');
  return {checks,errors,external,realApi};
}
