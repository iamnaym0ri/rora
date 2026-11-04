async page => {
  const results=[], errors=[]; page.on('pageerror',e=>errors.push(e.message));
  const assert=(value,note)=>{if(!value)throw Error(note);};
  const sel='[data-fixture-list],.sbw-stage-scroll,.chxr-scroll,.chxm-scroll';
  const read=()=>page.locator(sel).evaluate(e=>({top:e.scrollTop,max:e.scrollHeight-e.clientHeight}));
  const up=async()=>{await page.locator(sel).evaluate(e=>{e.dispatchEvent(new Event('wheel'));e.scrollTop=Math.max(0,e.scrollHeight-e.clientHeight-260);e.dispatchEvent(new Event('scroll'));});await page.getByRole('button',{name:/Jump to the latest/}).waitFor();};
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const surface of ['main','look','hub']) {
    await page.goto(`http://127.0.0.1:5193/tests/fixtures/sweep225-scroll.html?surface=${surface}&empty=1`);
    await page.locator(sel).waitFor();
    assert((await read()).max===0,'empty overflows');
    await page.evaluate(()=>window.fixtureIncoming(35));
    await page.waitForFunction(s=>{const e=document.querySelector(s);return e.scrollHeight-e.clientHeight-e.scrollTop<3;},sel);
    await up();
    await page.evaluate(()=>window.fixtureBatch());
    await page.getByRole('button',{name:'Jump to the latest message, 100 new messages',exact:true}).waitFor();
    assert(await page.locator('.chat-jump-count').textContent()==='99+','bounded count display');
    await page.evaluate(()=>window.fixtureRefresh());
    assert((await page.locator('.chat-jump-count').textContent())==='99+','refresh duplicate');
    await page.getByRole('button',{name:/Jump to the latest/}).click();
    await up();
    await page.evaluate(()=>window.fixtureOlder());
    await page.waitForTimeout(80);
    assert(await page.locator('.chat-jump-count').count()===0,'older page counted');
    await page.getByRole('button',{name:/Jump to the latest/}).click();
    await page.waitForFunction(s=>{const e=document.querySelector(s);return e.scrollHeight-e.clientHeight-e.scrollTop<3;},sel);
    assert(await page.locator('.chat-jump-count').count()===0,'latest replay counted');
    // Late media sizing under a latest destination must keep following.
    await page.locator(sel).evaluate(e=>{const last=e.querySelector('[data-message-id]:last-of-type');if(last)last.style.minHeight='700px';});
    await page.waitForFunction(s=>{const e=document.querySelector(s);return e.scrollHeight-e.clientHeight-e.scrollTop<3;},sel);
    await up();await page.evaluate(()=>window.fixtureIncoming());
    await page.getByRole('button',{name:'Jump to the latest message, 1 new messages',exact:true}).waitFor();
    await page.evaluate(()=>window.fixtureChange());
    await page.waitForFunction(()=>!document.querySelector('.chat-jump-count'));
    assert((await read()).max-(await read()).top<3,'channel reset');
    results.push({surface,passed:['empty','bounded100','99+','no refresh duplicate','older prepend excluded','latest reset','late media','channel reset']});
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('http://127.0.0.1:5193/tests/fixtures/sweep225-scroll.html?surface=main');
  await page.locator(sel).waitFor();await up();
  await page.getByRole('button',{name:/Jump to the latest/}).click();
  await up();const interrupted=await read();
  await page.waitForTimeout(1600);
  assert(Math.abs((await read()).top-interrupted.top)<3,'cancelled jump timer moved reader');
  await page.getByRole('button',{name:/Jump to the latest/}).click();
  await page.evaluate(()=>window.fixtureUnmount());
  await page.waitForTimeout(1600);assert(await page.locator(sel).count()===0,'unmount');
  results.push({surface:'main',passed:['interrupted smooth jump','unmount timer cleanup']});
  assert(!errors.length,errors.join(';'));return {results,pageErrors:errors};
}
