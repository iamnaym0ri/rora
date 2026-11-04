async page => {
  const results = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const check = (yes, note) => { if (!yes) throw Error(note); };
  const cases = [
    ...['switchboard','stage_forward_rail','community_map'].flatMap(layout => [390,1280].map(width => ({surface:'hub',layout,width}))),
    {surface:'main',width:390}, {surface:'look',width:390},
  ];
  for (const item of cases) {
    const { surface, width, layout } = item;
    await page.setViewportSize({ width, height:844 });
    await page.goto(`http://127.0.0.1:5193/tests/fixtures/sweep225-scroll.html?surface=${surface}${layout ? `&layout=channel_hub.layout.${layout}.v1` : ''}`);
    const list = page.locator('[data-fixture-list], .sbw-stage-scroll, .chxr-scroll, .chxm-scroll');
    await list.waitFor();
    const read = () => list.evaluate(e => ({ top:e.scrollTop, max:e.scrollHeight-e.clientHeight,height:e.clientHeight }));
    check((await read()).max > 200, `overflow ${JSON.stringify(item)}`);
    await page.waitForFunction(() => {const e=document.querySelector('[data-fixture-list],.sbw-stage-scroll,.chxr-scroll,.chxm-scroll');return e.scrollHeight-e.clientHeight-e.scrollTop<3;});
    const up = async () => {
      await list.evaluate(e => { e.dispatchEvent(new Event('wheel'));e.scrollTop=Math.max(0,e.scrollHeight-e.clientHeight-250);e.dispatchEvent(new Event('scroll')); });
      await page.getByRole('button',{ name:/Jump to the latest message/ }).waitFor();
    };
    await up();
    const before = await read();
    await page.evaluate(() => window.fixtureIncoming(2));
    const jump = page.getByRole('button', {name:'Jump to the latest message, 2 new messages',exact:true});
    await jump.waitFor();
    check(Math.abs((await read()).top-before.top)<3,'incoming moved reader');
    await page.evaluate(() => window.fixtureRefresh());
    check(await jump.count()===1,'refresh inflated count');
    if(surface==='hub') check(await jump.evaluate(e => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)' && parseFloat(getComputedStyle(e).borderTopWidth) >= 1), 'visible themed button');
    const rect=await jump.boundingBox();check(rect.width>=48 && rect.height>=48,'touch floor');
    await jump.click();
    await page.waitForFunction(() => !document.querySelector('.chat-jump-count'));
    check((await read()).max-(await read()).top<3,'jump latest');
    await up();
    await page.getByRole('button',{name:'Send message',exact:true}).click();
    await page.waitForFunction(() => {const e=document.querySelector('[data-fixture-list],.sbw-stage-scroll,.chxr-scroll,.chxm-scroll');return e.scrollHeight-e.clientHeight-e.scrollTop<3;});
    check(await page.evaluate(() => window.fixtureSends)===1,'send callback exactly once');
    await up();const afterSendRead=await read();
    await page.evaluate(() => window.fixtureAck());
    await page.waitForTimeout(60);
    check(Math.abs((await read()).top-afterSendRead.top)<3,'ACK pulled reader down');
    check(await page.locator('.chat-jump-count').count()===0,'own ACK counted incoming');
    await page.evaluate(() => window.fixtureIncoming(1));
    await page.getByRole('button',{name:'Jump to the latest message, 1 new messages',exact:true}).waitFor();
    await page.evaluate(() => window.fixtureAccount());
    await page.waitForFunction(() => !document.querySelector('.chat-jump-count'));
    check((await read()).max-(await read()).top<3,'account reset');
    check(await page.evaluate(() => window.fixtureMutations)===0,'fixture request');
    results.push({...item, initial:before, control:rect, passed:['open latest','up button','incoming count/anchor','refresh','jump/reset','own Send','ACK stays put','account reset','no transport']});
  }
  check(errors.length===0,errors.join(';'));
  return { results, pageErrors:errors };
}
