async page => {
  const must = (value, message) => {if (!value) throw Error(message);};
  const records = [];
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const heading = text => page.getByRole('heading', {name: text, exact: true}).waitFor();
  const snap = () => page.evaluate(() => window.c7Review.snapshot());
  const base = await snap();
  must(base.listeners.online === 1 && base.listeners.offline === 1, 'StrictMode must leave one listener of each kind');
  await page.evaluate(() => window.c7Review.online(false));
  await heading('No internet connection');
  await page.evaluate(() => window.c7Review.online(true));
  await heading('Can’t connect to Rora');
  must((await snap()).retries === 0, 'Connectivity events must not dispatch Retry');
  records.push({case: 'online/offline events are presentation-only', status: 'PASS'});

  await page.getByRole('button', {name: 'Retry', exact: true}).tap();
  await page.getByRole('alert').waitFor();
  must(await page.getByRole('button', {name: 'Retry', exact: true}).isEnabled(), 'Retry must recover from rejection');
  records.push({case: 'rejected callback surfaces recoverable feedback', status: 'PASS', alert: await page.getByRole('alert').innerText()});
  await page.evaluate(() => {window.c7Review.state.mode = 'hold';});
  await page.getByRole('button', {name: 'Retry', exact: true}).tap();
  const busy = page.getByRole('button', {name: 'Trying…', exact: true});
  await busy.waitFor();
  must(await busy.isDisabled(), 'Busy Retry must be disabled');
  const retryCount = (await snap()).retries;
  await page.keyboard.press('Enter');
  must((await snap()).retries === retryCount, 'Busy keyboard activation dispatched twice');
  await page.evaluate(() => {window.c7Review.state.mode = 'ok'; window.c7Review.state.release();});
  await page.getByRole('button', {name: 'Retry', exact: true}).waitFor();
  must(await page.getByRole('alert').count() === 0, 'Prior rejection should clear');
  records.push({case: 'pending Retry prevents duplicate activation and clears error on retry', status: 'PASS', retries: retryCount});

  for (const [code, title] of [['backend_error','Rora is temporarily unavailable'], ['account_status_unavailable','Rora is temporarily unavailable'], ['rate_limited','Please try again shortly'], ['custom_failure','Can’t connect to Rora'], [null,'Can’t connect to Rora']]) {
    await page.evaluate(code => window.c7Review.mount({code}), code);
    await heading(title);
    must(await page.getByRole('button').count() === 1 && await page.getByRole('link').count() === 0, 'Connection state must remain Retry only');
    records.push({case: 'code presentation', code, title, status: 'PASS'});
  }
  for (const [status,title,primary,appeal] of [
    ['suspended','Your account is suspended',false,true],
    ['banned','This account is permanently closed',false,false],
    ['eligibility_review_required','Your account needs a review',false,false],
    ['legal_acceptance_required','A quick update is needed',true,false],
    ['birthday_required','One detail is missing',true,false],
    ['pending_deletion','This account is scheduled for deletion',true,false],
  ]) {
    await page.evaluate(args => window.c7Review.mount(args), {status,appealEligible:appeal});
    await heading(title);
    for (const name of ['Contact','Terms','Privacy']) must(await page.getByRole('link',{name:new RegExp(name === 'Contact' ? 'Help, reports' : name)}).count() === 1, 'Missing legal/support control: '+status+'/'+name);
    must(await page.getByRole('button',{name:'Sign out',exact:true}).count() === 1, 'Missing sign-out control: '+status);
    must(await page.getByRole('button',{name:'Try again',exact:true}).count() === Number(primary), 'Changed primary action: '+status);
    must(await page.getByRole('link',{name:/Appeal this suspension/}).count() === Number(appeal), 'Changed appeal affordance');
    records.push({case:'other account controls',status, result:'PASS'});
  }
  await page.evaluate(() => window.c7Review.mount({status:'pending_deletion',pendingDeletion:{status:'pending',purge_after:'2099-01-01T00:00:00Z'}}));
  await heading('Your account is scheduled for deletion');
  must(await page.getByRole('button',{name:'Restore my account',exact:true}).count() === 1, 'DeletionRecovery was replaced');
  must(await page.getByRole('button',{name:'Log out',exact:true}).count() === 1, 'DeletionRecovery exit lost');
  records.push({case:'existing DeletionRecovery delegation and controls',status:'PASS',activation:'NOT_RUN'});

  await page.evaluate(() => window.c7Review.mount());
  await heading('Can’t connect to Rora');
  for (const width of [320,384,412]) {
    await page.setViewportSize({width,height:568});
    await page.getByRole('button',{name:'Retry',exact:true}).waitFor();
    const geometry = await page.evaluate(() => {
      const b=document.querySelector('.legal-gate-accept-btn'), r=b.getBoundingClientRect();
      return {width:innerWidth,height:innerHeight,button:r.toJSON(),hit:b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),overflow:document.documentElement.scrollWidth>innerWidth};
    });
    must(geometry.hit && !geometry.overflow && geometry.button.bottom<=568,'Retry unreachable at '+width);
    records.push({case:'phone short-layout initial Retry reachability',status:'PASS',geometry});
  }
  await page.screenshot({path:'output/playwright/c7-consolidation/connection-short-412.png'});
  await page.evaluate(() => window.c7Review.unmount());
  const end = await snap();
  must(end.listeners.online === 0 && end.listeners.offline === 0, 'Connectivity listeners leaked on unmount');
  must(end.signouts === 0, 'Unexpected signout');
  records.push({case:'strict mount/replacements/unmount cleanup',status:'PASS',before:base,after:end});
  return {scope:'Actual component; mocked callbacks and navigator signal, Chromium mobile DOM/touch/keyboard model; no phone or live API',records};
}
