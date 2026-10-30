async page => {
  const origin = 'http://127.0.0.1:4242';
  let checks = 0, external = 0, realApi = 0;
  const rejected = new Set();
  const check = (value, message) => { if (!value) throw Error(message); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; rejected.add(url.origin + url.pathname); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; rejected.add(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  const open = async query => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-minor-settings.html?${query}`);
    if (query.includes('probe')) await page.waitForFunction(() => window.fixtureHook && !window.fixtureHook.loading);
    else await page.getByRole(query.includes('verse') ? 'switch' : 'combobox', { name: query.includes('verse') ? 'Allow Personalization' : 'Who Can Message You', exact: true }).waitFor();
  };
  const probe = () => page.evaluate(() => JSON.parse(document.getElementById('probe').textContent));
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(row => row.method !== 'get'));
  const click = async target => { await page.locator('body').ariaSnapshot(); await target.click(); };
  for (const verse of [false, true]) {
    const prefix = verse ? 'verse&' : '';
    // Exact baseline reproduction: both hooks discard policy and leave refused
    // edits in the draft. These assertions deliberately prove the old defects.
    await open(`${prefix}probe&baseline&policy=minor`);
    check(!(await probe()).meta.minorMode, `${prefix}baseline drops policy`);
    await page.evaluate(verse => {
      if (verse) window.fixtureHook.setVerseSystemField('data', 'allowPersonalization', true);
      else window.fixtureHook.setFieldValue('privacy', 'directMessagePolicy', 'everyone');
    }, verse);
    await page.waitForFunction(() => window.fixtureHook.hasDirty);
    await page.evaluate(verse => {
      window.fixtureRefusal = { data: { code: 'setting_limited_by_minor_mode', key: verse ? 'verseSystem.data.allowPersonalization' : 'privacy.directMessagePolicy', allowed: verse ? [false] : ['friends', 'none'] } };
      return window.fixtureHook.saveChanges();
    }, verse);
    let snapshot = await probe();
    check(verse ? snapshot.draft.data.allowPersonalization === true : snapshot.draft.privacy.directMessagePolicy === 'everyone', `${prefix}baseline retains rejected edit`);

    await open(`${prefix}probe&policy=minor`);
    check((await probe()).meta.minorMode.active === true, 'policy retained');
    await page.evaluate(verse => {
      if (verse) window.fixtureHook.setVerseSystemField('data', 'allowPersonalization', true);
      else window.fixtureHook.setFieldValue('privacy', 'directMessagePolicy', 'everyone');
    }, verse);
    snapshot = await probe();
    check(verse ? snapshot.draft.data.allowPersonalization === false : snapshot.draft.privacy.directMessagePolicy === 'friends', 'forbidden programmatic change does not enter draft');
    check(await page.evaluate(() => window.fixtureHook.saveChanges()), 'no-op save');
    check((await writes()).length === 0, 'known forbidden choice does not write');
    await page.evaluate(verse => {
      if (verse) window.fixtureHook.setVerseSystemField('recommendations', 'explain', false);
      else window.fixtureHook.setFieldValue('privacy', 'directMessagePolicy', 'none');
    }, verse);
    await page.waitForFunction(() => window.fixtureHook.hasDirty);
    check(await page.evaluate(() => window.fixtureHook.saveChanges()), 'allowed change saves');
    snapshot = await probe();
    check(snapshot.meta.minorMode.active === true && !snapshot.hasDirty, 'PATCH omission keeps policy; confirmed snapshot clean');

    for (const code of ['setting_limited_by_minor_mode', 'setting_locked_by_parent']) {
      await open(`${prefix}probe&policy=adult`);
      await page.evaluate(verse => {
        if (verse) { window.fixtureHook.setVerseSystemField('data', 'allowPersonalization', true); window.fixtureHook.setVerseSystemField('data', 'allowTasteLearning', true); }
        else { window.fixtureHook.setFieldValue('privacy', 'directMessagePolicy', 'everyone'); window.fixtureHook.setFieldValue('privacy', 'profileVisibility', 'private'); }
      }, verse);
      await page.waitForFunction(() => window.fixtureHook.hasDirty);
      const result = await page.evaluate(({ verse, code }) => {
        window.fixtureRefusal = { data: { code, key: verse ? 'verseSystem.data.allowPersonalization' : 'privacy.directMessagePolicy', allowed: verse ? [false] : ['friends', 'none'], lockedTo: verse ? false : 'friends' } };
        return window.fixtureHook.saveChanges();
      }, { verse, code });
      check(result === false, 'refusal never reports success');
      snapshot = await probe();
      check(verse ? snapshot.draft.data.allowPersonalization === false : snapshot.draft.privacy.directMessagePolicy === 'friends', 'refused field restores previous saved value');
      check(verse ? snapshot.draft.data.allowTasteLearning === true : snapshot.draft.privacy.profileVisibility === 'private', 'sibling draft preserved');
      check(snapshot.errors[0].code === code && snapshot.errors[0].keyPath.startsWith(verse ? 'verseSystem.data.' : 'privacy.'), 'full-path inline error');
      check((await writes()).length === 1, 'no fallback or resend on 409');
      check((await writes()).every(row => row.csrfPresent && row.credentials), 'credential and CSRF transport preserved');
      await page.evaluate(() => { window.fixtureRefusal = null; });
      check(await page.evaluate(() => window.fixtureHook.saveChanges()), 'deliberate save applies remaining edit');
      snapshot = await probe();
      check(!snapshot.hasDirty, 'remaining successful save settles');
      check(verse ? snapshot.server.data.allowTasteLearning === true : snapshot.server.privacy.profileVisibility === 'private', 'saved sibling becomes rollback baseline');
      check(Object.keys(snapshot.meta.settingRestrictions).length === 1, 'PATCH omission keeps learned refusal');
      await page.evaluate(() => window.fixtureHook.reload());
      check(Object.keys((await probe()).meta.settingRestrictions).length === 0, 'fresh GET clears stale refusal cache');
    }

    // Generic network/policy outage is not a known refusal and must not discard.
    await open(`${prefix}probe&policy=adult`);
    await page.evaluate(verse => {
      if (verse) window.fixtureHook.setVerseSystemField('data', 'allowPersonalization', true);
      else window.fixtureHook.setFieldValue('privacy', 'directMessagePolicy', 'everyone');
    }, verse);
    await page.waitForFunction(() => window.fixtureHook.hasDirty);
    check(!await page.evaluate(() => { window.fixtureRefusal = { status: 503, data: { code: 'unavailable' } }; return window.fixtureHook.saveChanges(); }), '503 not successful');
    snapshot = await probe();
    check(verse ? snapshot.draft.data.allowPersonalization === true : snapshot.draft.privacy.directMessagePolicy === 'everyone', '503 draft retained');
    check((await writes()).length === 1, '503 never retries');

    await open(`${prefix}policy=minor`);
    if (verse) {
      for (const name of ['Allow Personalization', 'Allow Taste Learning', 'Allow Co-occurrence Learning']) {
        const control = page.getByRole('switch', { name, exact: true });
        check(await control.isDisabled() && await control.getAttribute('aria-checked') === 'false', `${name} disabled at enforced value`);
        check(!!await control.getAttribute('aria-describedby'), 'limitation is associated with control');
      }
    } else {
      const select = page.getByRole('combobox', { name: 'Who Can Message You' });
      check(await select.locator('option[value="everyone"]').isDisabled(), 'everyone option disabled');
      check(!await select.locator('option[value="none"]').isDisabled(), 'more private option enabled');
      await select.selectOption('none');
      await click(page.getByRole('button', { name: 'Save changes', exact: true }));
      await page.waitForFunction(() => window.fixtureCalls.some(row => row.method === 'patch'));
      check(await select.locator('option[value="everyone"]').isDisabled(), 'actual page still limited after save');
    }
    check((await page.locator('body').innerText()).includes('Limited on accounts under 18.'), 'limit explanation rendered');
    await open(`${prefix}policy=unavailable`);
    check(await page.getByRole(verse ? 'switch' : 'combobox', { name: verse ? 'Allow Personalization' : 'Who Can Message You', exact: true }).isDisabled(), 'unavailable policy disables control');
    check((await page.locator('body').innerText()).includes('Reload settings to try again.'), 'unavailable state explained');
    await page.evaluate(() => { window.fixtureState.meta = { minorMode: { active: false, limits: {} } }; });
    await click(page.getByRole('button', { name: 'Reload account limits', exact: true }));
    await page.waitForFunction(() => !document.body.textContent.includes('Account limits could not be checked.'));
    check(!await page.getByRole(verse ? 'switch' : 'combobox', { name: verse ? 'Allow Personalization' : 'Who Can Message You', exact: true }).isDisabled(), 'explicit reload recovers available policy');
    await open(`${prefix}policy=adult`);
    check(!await page.getByRole(verse ? 'switch' : 'combobox', { name: verse ? 'Allow Personalization' : 'Who Can Message You', exact: true }).isDisabled(), 'adult control enabled');
    check(!(await page.locator('body').innerText()).includes('Limited on accounts under 18.'), 'adult has no minor helper');

    // A parent changes a lock after GET. Prove the page, not just the hook,
    // restores the field and offers a read-only recovery action.
    await page.evaluate(verse => { window.fixtureRefusal = { data: { code: 'setting_locked_by_parent', key: verse ? 'verseSystem.data.allowPersonalization' : 'privacy.directMessagePolicy', lockedTo: verse ? false : 'friends' } }; }, verse);
    if (verse) {
      await click(page.getByRole('switch', { name: 'Allow Personalization', exact: true }));
      await click(page.getByRole('switch', { name: 'Allow Taste Learning', exact: true }));
    } else {
      await page.getByRole('combobox', { name: 'Who Can Message You' }).selectOption('everyone');
      await page.getByRole('combobox', { name: 'Profile Visibility', exact: true }).selectOption('private');
    }
    await click(page.getByRole('button', { name: 'Save changes', exact: true }));
    await page.getByRole('button', { name: 'Reload account limits', exact: true }).waitFor();
    check(await page.getByRole('button', { name: 'Reload account limits', exact: true }).isEnabled(), 'draft-preserving reload remains available');
    check((await page.locator('body').innerText()).includes('Your linked parent set this setting.'), 'page explains parent refusal');
    check(verse ? await page.getByRole('switch', { name: 'Allow Personalization', exact: true }).getAttribute('aria-checked') === 'false' : await page.getByRole('combobox', { name: 'Who Can Message You' }).inputValue() === 'friends', 'page restores rejected value');
    check((await writes()).length === 1, 'page rejection performs one write');
    await page.evaluate(() => { window.fixtureRefusal = null; });
    await click(page.getByRole('button', { name: 'Reload account limits', exact: true }));
    await page.waitForFunction(() => !document.body.textContent.includes('An account limit prevented that change.'));
    check(verse ? await page.getByRole('switch', { name: 'Allow Taste Learning', exact: true }).getAttribute('aria-checked') === 'true' : await page.getByRole('combobox', { name: 'Profile Visibility', exact: true }).inputValue() === 'private', 'reload keeps unsaved sibling');
    check((await writes()).length === 1, 'reload only reads');
  }
  // Phone-width page layout only; not physical touch certification.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${origin}/tests/fixtures/platform-sweep-minor-settings.html?policy=minor&section=privacy`);
  await page.getByRole('combobox', { name: 'Who Can Message You' }).waitFor();
  await page.screenshot({ path: 'output/playwright/minor-settings-main.png', fullPage: true });
  check(await page.getByRole('combobox', { name: 'Who Can Message You' }).locator('option[value="everyone"]').isDisabled(), 'phone-width Main policy');
  check(external === 0 && realApi === 0, `fixture traffic: ${JSON.stringify({ external, realApi, rejected: [...rejected] })}`);
  return { checks, external, realApi, evidence: 'isolated Chromium actual hooks/pages; no physical/live proof', baseline: '86e0e009c5146044f3880556efdd11f15138ebb7' };
}
