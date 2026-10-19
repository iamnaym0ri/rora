async (page) => {
  const check = (ok, label) => { if (!ok) throw Error(label); };
  const results = [];
  const checkCardHeight = async locator => {
    const sizes = await locator.evaluate(el => {
      const body = el.querySelector('.main-verses-mobile-card-body');
      const actions = el.querySelector('.main-verses-mobile-card-actions');
      const current = el.getBoundingClientRect().height;
      body.style.paddingBottom = '12px'; actions.style.paddingBottom = '0';
      const previous = el.getBoundingClientRect().height;
      body.style.paddingBottom = ''; actions.style.paddingBottom = '';
      return { current, previous };
    });
    check(Math.abs(sizes.current - sizes.previous) < .1, 'card height matches original spacing');
    return sizes.current;
  };
  const url = 'http://127.0.0.1:5197/tests/fixtures/batch5-round2-cards.html';
  page.setDefaultTimeout(12000);
  await page.setViewportSize({width:390,height:844});
  await page.goto(url);
  await page.getByRole('button',{name:'Share Verse, 4 shares',exact:true}).click();
  const shared = page.locator('.main-share-sheet-generic-preview .main-profile-verse-card');
  await shared.waitFor();
  check(await shared.locator('h3').innerText() === 'Fixture Reader','shared profile renderer title');
  check((await shared.textContent()).includes('12 members'),'member count replaces audience');
  check(!(await shared.innerText()).includes('Follows Verse visibility'),'no audience copy');
  check(await shared.locator('button').count() === 0,'share Verse preview has no buttons');
  check(await shared.locator('.is-static > div > span').count() === 3,'static stats');
  await page.screenshot({path:'../docs/reports/main-batch5/android/round2-cards-evidence/verse-share.png'});
  results.push('Actual profile presentation reused by Verse share; static stats/member count/no Preview');
  for (const audience of ['inherit','public','friends','self']) {
    await page.goto(url);
    await page.getByRole('button',{name:'Manage Fixture Reader profile post'}).click();
    await page.locator(`label:has(input[value="${audience}"])`).click();
    check(await page.locator(`input[value="${audience}"]`).isChecked(), 'selected audience');
    await page.getByRole('button',{name:'Save visibility',exact:true}).click();
    check(await page.locator('.main-profile-verse-publication-overlay.is-closing').count() === 1,'close animation retains modal');
    await page.locator('.main-profile-verse-publication-overlay').waitFor({state:'detached'});
    check(await page.evaluate(value => window.calls.some(c => c.method === 'patch' && c.url === '/rora/main/profile/verses/999/publication' && c.body.audience === value),audience),`correct ${audience} payload`);
  }
  await page.goto(url);
  await page.getByRole('button',{name:'Manage Fixture Reader profile post'}).click();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.locator('.main-profile-verse-publication-overlay').waitFor({state:'detached'});
  check(await page.evaluate(() => window.calls.filter(c => c.method === 'patch').length) === 0,'Cancel makes no request');
  await page.getByRole('button',{name:'Manage Fixture Reader profile post'}).click();
  await page.evaluate(() => {window.failSetting = true;});
  await page.getByRole('button',{name:'Save visibility',exact:true}).click();
  check(await page.locator('.main-profile-verse-publication-overlay').count() === 1,'failed setting stays open');
  for (const [label,status,confirm] of [['Archive post','archived','Archive post'],['Remove from Main','removed','Remove from Main']]) {
    await page.goto(url);
    await page.getByRole('button',{name:'Manage Fixture Reader profile post'}).click();
    await page.locator('.main-profile-verse-publication-actions').getByRole('button',{name:new RegExp(label)}).click();
    check(await page.evaluate(() => window.calls.filter(c => c.method === 'patch').length) === 0,'destructive setting needs confirmation');
    await page.getByRole('button',{name:confirm,exact:true}).click();
    await page.getByText('No Verses in this library yet.',{exact:true}).waitFor();
    check(await page.evaluate(value => window.calls.some(c => c.body?.status === value),status),'correct status action');
  }
  results.push('All four audience settings; Cancel no-op; failed save retained; archive/remove confirmation and payloads; animated close');
  await page.goto(url);
  await page.locator('#hub').click();
  const joined = page.locator('.main-verses-mobile-card[data-verse-id="999"]').first();
  await joined.waitFor();
  check(await joined.getByRole('button',{name:'Enter',exact:true}).count() === 1,'joined Enter');
  check(await joined.locator('.main-verses-mobile-favourite').count() === 1,'joined star');
  check(await joined.locator('.is-like.main-verses-mobile-chip,.is-fav.main-verses-mobile-chip,.main-rec-chip').count() === 0,'old chips removed');
  check(await joined.evaluate(el => getComputedStyle(el).backgroundImage.includes('data:image')),'hero on whole card');
  const joinedHeight = await checkCardHeight(joined);
  await page.screenshot({path:'../docs/reports/main-batch5/android/round2-cards-evidence/phone-card.png'});
  await page.getByRole('tab',{name:'Library',exact:true}).click();
  const outsider = page.locator('.main-verses-mobile-card[data-verse-id="1000"]').first();
  await outsider.waitFor();
  check(await outsider.getByRole('button',{name:'Preview',exact:true}).count() === 1,'never-joined Preview');
  check(await outsider.locator('.main-verses-mobile-favourite').count() === 0,'no outsider star');
  const libraryHeight = await checkCardHeight(outsider);
  check(await page.getByRole('heading',{name:'Reader Recipe Verses',exact:true}).count() === 1,'recipe shelf');
  await outsider.getByRole('button',{name:'Preview',exact:true}).click();
  check(await page.evaluate(() => !window.calls.some(c => c.method === 'post' && c.url.includes('/join'))),'Preview never joins');
  results.push(`Joined/Library labels and membership star; hero extends behind title; original heights ${joinedHeight}/${libraryHeight}; recipe shelf; Preview does not join`);
  await page.goto(url);
  await page.locator('#dm').click();
  await page.getByRole('button',{name:'View profile',exact:true}).click();
  check(await page.evaluate(() => window.profileOpens) === 1,'profile View opens');
  await page.screenshot({path:'../docs/reports/main-batch5/android/round2-cards-evidence/profile-dm.png'});
  await page.locator('#platform').click();
  check(await page.locator('.main-profile-verse-owner strong').innerText() === 'Rora','platform author');
  check(await page.locator('.main-profile-verse-owner button').count() === 0,'platform author inert');
  await page.locator('#saved').click();
  check(await page.locator('[data-saved-tile] [inert]').count() === 1,'saved renderer inert');
  await page.getByRole('button',{name:/Open saved content:/}).click();
  await page.locator('.main-live-feed-post .main-reader-work-trigger').waitFor();
  check(await page.locator('.main-live-feed-post').getByRole('button',{name:/3 discussion entries/}).count() === 1,'live feed renderer with actions');
  await page.screenshot({path:'../docs/reports/main-batch5/android/round2-cards-evidence/saved-centre.png'});
  results.push('Profile DM View profile; Rora author inert; Saved tile inert until actual Joined renderer centre opens');
  await page.goto(url);
  await page.locator('#reports').click();
  const reportColors = [];
  for (const kind of ['aesthetic','reader','showcase','channel_hub','own','missing']) {
    const post = page.locator(`[data-report-case="${kind}"]`);
    await post.getByRole('button',{name:'More post actions',exact:true}).click();
    const report = post.getByRole('menuitem',{name:'Report',exact:true});
    if (kind === 'own' || kind === 'missing') {
      check(await report.count() === 0,`${kind} Report unavailable, same as Aesthetic`);
      await page.keyboard.press('Escape');
    } else {
      check(await report.isEnabled(),`${kind} Report enabled`);
      reportColors.push(await report.evaluate(el => getComputedStyle(el).color));
      await report.click();
      await page.getByRole('button',{name:'Close report',exact:true}).click();
      await page.getByRole('button',{name:'Close report',exact:true}).waitFor({state:'detached'});
    }
  }
  check(new Set(reportColors).size === 1,'Report colour matches Aesthetic across recipes');
  check(await page.evaluate(() => !window.calls.some(c => c.method === 'post')), 'report overlays opened without submitting');
  results.push('Report same enabled colour/open action across Aesthetic/Reader/Showcase/Channel Hub; own/invalid target omitted; no reports submitted');
  return results;
}
