async page => {
  page.setDefaultTimeout(5000);
  const checks = [], errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  const origin = 'http://127.0.0.1:5252';
  await page.unroute('**/*');
  await page.route('**/*', route => {
    if (route.request().url().startsWith(origin + '/')) return route.continue();
    external.push(route.request().url()); return route.abort();
  });
  const assert = (yes, name) => { if (!yes) throw Error(name); checks.push(name); };
  const caption = '[sweep-test] canonical author';
  const start = async (predefined = false) => {
    await page.evaluate(() => { if (location.origin !== 'http://127.0.0.1:5252') throw Error('Fixture only'); localStorage.clear(); });
    await page.goto(origin + '/tests/fixtures/canonical-author.html' + (predefined ? '?predefined' : ''));
    await page.getByRole('button', { name: '+ No posts yet. Create your first post' }).click();
    await page.getByRole('textbox', { name: 'Say something. Drop #tags. Set the tone.' }).fill(caption);
    await page.getByRole('tab', { name: '3 Review Final preview and publish' }).click();
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await page.waitForFunction(() => !!canonicalFixture.fixture.finish);
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.getByText(caption, { exact: true }).waitFor();
    return page.evaluate(() => canonicalFixture.row());
  };
  for (const predefined of [false, true]) for (const shape of ['legacy', 'typed']) {
    const tag = `${predefined ? 'predefined' : 'self'} ${shape}`;
    const row = await start(predefined), id = row.id;
    const target = predefined ? { id: 1, type: 'aesthetics' } : { id: 138, type: 'self_verse' };
    const sent = await page.evaluate(() => canonicalFixture.fixture.calls.find(c => c.method === 'POST'));
    const meta = JSON.parse(sent.fields.find(([k]) => k === 'meta')[1]);
    assert(row.target.verseId === target.id && row.target.verseType === target.type && meta.verseId === target.id && meta.verseType === target.type, tag + ': real composer freezes canonical ID/type despite slug and recipe props');
    assert(sent.id === id && await page.getByRole('dialog').count() === 0 && await page.getByRole('button', {name:'1 Posts',exact:true}).isVisible(), tag + ': actual profile shows one normal author row before response and composer closed');
    assert(!/uploading|in review|checking|not confirmed/i.test(await page.locator('body').innerText()), tag + ': no scan, transfer or uncertainty copy');
    await page.evaluate(s => canonicalFixture.fixture.finish(s), shape);
    await page.waitForFunction(() => canonicalFixture.row() === null);
    assert(await page.getByText(caption, {exact:true}).count() === 1 && await page.evaluate(() => canonicalFixture.posts()[0].id === 901 && !canonicalFixture.fixture.calls.some(c => c.url.includes('/operations/'))), tag + ': authoritative success quietly reconciles one row without status');
  }
  await start();
  await page.evaluate(() => canonicalFixture.fixture.finish('refused'));
  await page.getByText('This post is unavailable.', {exact:true}).waitFor();
  assert(await page.getByText(caption, {exact:true}).count() === 0 && await page.evaluate(() => !!canonicalFixture.row()), 'definite refusal shows generic notice in actual profile and keeps fence');
  const unknown = await start();
  await page.evaluate(() => canonicalFixture.fixture.finish('unknown'));
  await page.waitForFunction(() => canonicalFixture.fixture.calls.some(c => c.url.includes('/operations/')));
  assert(await page.getByText(caption, {exact:true}).isVisible(), 'unknown and unsupported status keep immediate profile row quiet');
  await page.evaluate(() => canonicalFixture.open());
  await page.getByRole('button', {name:'Check again',exact:true}).click();
  assert(await page.evaluate(id => canonicalFixture.row().id === id && canonicalFixture.fixture.calls.filter(c => c.method === 'POST').length === 1, unknown.id), 'reopen and Check preserve frozen ID and exactly one POST');
  assert(await page.getByRole('button', {name:'Use draft for a new post',exact:true}).count() === 0, 'unsupported lookup never authorizes resend');
  await start();
  await page.evaluate(() => canonicalFixture.other());
  await page.waitForFunction(c => !document.body.innerText.includes(c), caption);
  assert(await page.getByText(caption, {exact:true}).count() === 0, 'another persona does not receive local author row');
  await page.evaluate(() => canonicalFixture.self());
  await page.getByText(caption, {exact:true}).waitFor();
  await page.evaluate(() => { canonicalFixture.depart(); canonicalFixture.fixture.finish('legacy'); });
  await page.waitForFunction(() => canonicalFixture.posts().length === 0);
  assert(await page.getByText(caption, {exact:true}).count() === 0, 'account departure removes projection and ignores late success');
  await start();
  await page.evaluate(() => canonicalFixture.fixture.finish('legacy'));
  await page.waitForFunction(() => canonicalFixture.row() === null);
  for (const view of ['aestheticProfile', 'aestheticProfileExpanded']) {
    await page.evaluate(name => canonicalFixture.view(name), view);
    await page.getByText(caption, {exact:true}).first().waitFor();
    assert(await page.getByText(caption, {exact:true}).count() >= 1, view + ': live subscription renders reconciled author row');
    await page.evaluate(() => canonicalFixture.media());
    await page.getByText('[sweep-test] image', {exact:true}).first().waitFor({state:'attached'});
    assert(await page.locator('img[src^="data:image/svg"]').count() > 0, view + ': array media rendered as image');
    await page.evaluate(() => canonicalFixture.forget());
    await page.waitForFunction(c => !document.body.innerText.includes(c), caption);
    assert(await page.getByText(caption, {exact:true}).count() === 0, view + ': cache removal updates actual consumer');
    if (view === 'aestheticProfile') {
      await start(); await page.evaluate(() => canonicalFixture.fixture.finish('legacy')); await page.waitForFunction(() => canonicalFixture.row() === null);
    }
  }
  assert(errors.length === 0 && external.length === 0, 'zero page errors and zero external requests: ' + JSON.stringify({errors, external}));
  return { passed: checks.length, checks, errors, external };
}
