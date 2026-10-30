async page => {
  const origin = 'http://127.0.0.1:4246'; let checks = 0, external = 0, realApi = 0; const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const check = (value, label) => { if (!value) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const probe = () => page.evaluate(() => JSON.parse(document.querySelector('#settings-probe').textContent));
  const open = async (role = 'teen') => {
    await page.evaluate(() => window.fixtureRecovery?.clear());
    await page.goto(`${origin}/tests/fixtures/platform-sweep-parent-link.html?changes&active&role=${role}`);
    await page.waitForFunction(() => window.fixtureSettingsHook && !window.fixtureSettingsHook.loading && window.fixtureVerseHook && !window.fixtureVerseHook.loading);
    await button('Read link activity').waitFor();
  };
  const settled = () => page.waitForFunction(() => !window.fixtureSettingsHook.meta.policyRefresh && !window.fixtureSettingsHook.loading && !window.fixtureSettingsHook.saving);
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(row => ['post', 'patch', 'put'].includes(row.method)));
  const notice = async (kind, n) => page.evaluate(async ({ kind, n }) => {
    const id = '22222222-2222-4222-8222-222222222222';
    window.fixtureInboxRows = [{ id: `event:${n}`, itemKind: 'event', event_type: 'platform_notice', created_at: `2026-10-30T12:00:${String(n).padStart(2, '0')}Z`, nav_target: { route: 'parent_link', id }, action_payload: { kind: `parent_link_${kind}`, linkId: id } }];
    await window.fixtureInbox.refreshInbox();
  }, { kind, n });
  await open();
  await page.evaluate(() => { window.fixtureSettingsHook.setFieldValue('appearance', 'theme', 'light'); window.fixtureSettingsHook.setFieldValue('privacy', 'directMessagePolicy', 'everyone'); });
  await page.waitForFunction(() => window.fixtureSettingsHook.hasDirty);
  await page.evaluate(() => { window.fixtureSettings.settings.privacy.directMessagePolicy = 'none'; window.fixtureSettings.meta.minorMode.limits = { 'privacy.directMessagePolicy': ['none'] }; });
  await notice('controls_changed', 1); await settled();
  let state = await probe(); check(state.draft.appearance.theme === 'light', 'inbox notice preserves unrelated appearance draft');
  check(state.draft.privacy.directMessagePolicy === 'none', 'fresh limits reconcile forbidden draft');
  check(state.server.appearance.theme === 'dark' && state.hasDirty, 'unsaved appearance stays unsaved');
  check(state.meta.policyAdjusted, 'adjustment notice surfaced'); check((await writes()).length === 0, 'notice never saves');
  const reads = await page.evaluate(() => window.fixtureCalls.filter(r => r.url === '/rora/main/settings').length);
  await page.evaluate(() => window.fixtureInbox.refreshInbox()); await page.waitForTimeout(400);
  check(await page.evaluate(() => window.fixtureCalls.filter(r => r.url === '/rora/main/settings').length) === reads, 'repeated inbox row deduplicated');

  await page.evaluate(() => { window.fixtureSettingsFail = true; window.fixtureInvalidate({ kind: 'revalidate' }); });
  await page.waitForFunction(() => window.fixtureSettingsHook.meta.policyRefresh === 'failed');
  state = await probe(); check(state.draft.appearance.theme === 'light' && state.hasDirty, 'failed refresh retains draft');
  await page.evaluate(() => window.fixtureSettingsHook.saveChanges()); check((await writes()).length === 0, 'failed policy check blocks saving');
  await page.evaluate(() => { window.fixtureSettingsFail = false; return window.fixtureSettingsHook.reload(); }); await settled();
  check((await probe()).draft.appearance.theme === 'light', 'explicit retry preserves draft');

  // .5 first-save and push-preference conflict envelopes share the settings path.
  for (const section of ['appearance', 'notifications']) {
    await open();
    await page.evaluate(section => {
      if (section === 'appearance') window.fixtureSettingsHook.setFieldValue('appearance', 'theme', 'light');
      else window.fixtureSettingsHook.setFieldValue('notifications', 'push', { enabled: true });
      window.fixtureSettingsHook.setFieldValue('account', 'name', 'Unsent after conflict');
      window.fixtureSettingsStale = true;
    }, section);
    await page.waitForFunction(() => window.fixtureSettingsHook.hasDirty);
    await page.evaluate(() => window.fixtureSettingsHook.saveChanges()); await settled();
    check((await writes()).length === 1, `${section} conflict stops later section`);
    check((await probe()).hasDirty, `${section} conflict preserves edits`);
    check(await page.evaluate(() => window.fixtureCalls.filter(r => r.method === 'get' && r.url === '/rora/main/settings').length) >= 2, `${section} conflict rereads settings`);
    await page.evaluate(() => { window.fixtureSettingsStale = false; return window.fixtureSettingsHook.saveChanges(); }); await settled();
    check(!(await probe()).hasDirty, `${section} explicit save applies refreshed draft`);
  }
  await open();
  await page.evaluate(() => { window.fixtureSettingsHook.setFieldValue('appearance', 'theme', 'light'); window.fixtureSettingsStale = true; window.fixtureSettingsFail = true; });
  await page.waitForFunction(() => window.fixtureSettingsHook.hasDirty);
  await page.evaluate(() => window.fixtureSettingsHook.saveChanges());
  await page.waitForFunction(() => window.fixtureSettingsHook.meta.policyRefresh === 'failed');
  await page.evaluate(() => window.fixtureSettingsHook.saveChanges());
  check((await writes()).length === 1 && (await probe()).draft.appearance.theme === 'light', 'failed conflict reread preserves draft and blocks further writes');

  await open(); await page.evaluate(() => { window.fixtureSettingsDelayRead = true; void window.fixtureSettingsHook.reload(); });
  await page.waitForFunction(() => typeof window.fixtureSettingsResolveRead === 'function');
  await page.evaluate(() => { window.fixtureSettings.settings.privacy.directMessagePolicy = 'none'; window.fixtureSettings.meta.minorMode.limits = { 'privacy.directMessagePolicy': ['none'] }; window.fixtureInvalidate({ kind: 'controls_changed' }); });
  await settled(); check((await probe()).server.privacy.directMessagePolicy === 'none', 'newer read lands first');
  await page.evaluate(() => window.fixtureSettingsResolveRead()); await page.waitForTimeout(50);
  check((await probe()).server.privacy.directMessagePolicy === 'none', 'old late read cannot restore stale policy');

  await open(); await page.evaluate(() => { window.fixtureSettingsHook.setFieldValue('account', 'name', 'Unsent fixture name'); window.fixtureSettingsHook.setFieldValue('appearance', 'theme', 'light'); });
  await page.waitForFunction(() => window.fixtureSettingsHook.hasDirty);
  await page.evaluate(() => { window.fixtureSettingsDelayPatch = true; void window.fixtureSettingsHook.saveChanges(); });
  await page.waitForFunction(() => typeof window.fixtureSettingsResolvePatch === 'function');
  await notice('controls_changed', 2);
  check((await writes()).length === 1, 'notice during save does not launch another mutation');
  await page.evaluate(() => { window.fixtureSettingsDelayPatch = false; window.fixtureSettingsResolvePatch(); }); await settled();
  state = await probe(); check(state.server.account.name === 'Unsent fixture name', 'confirmed first section retained');
  check(state.draft.appearance.theme === 'light' && state.server.appearance.theme === 'dark', 'unsent later section preserved across queued refresh');
  check((await writes()).length === 1, 'later section awaits fresh user save');
  await page.evaluate(() => window.fixtureSettingsHook.saveChanges()); await settled();
  check((await writes()).length === 2 && !(await probe()).hasDirty, 'explicit second save completes remaining draft');

  await open();
  await page.evaluate(() => { window.fixtureVerseHook.setVerseSystemField('recommendations', 'explain', false); window.fixtureVerseStale = true; });
  await page.waitForFunction(() => window.fixtureVerseHook.hasDirty);
  await page.evaluate(() => window.fixtureVerseHook.saveChanges());
  await page.waitForFunction(() => !window.fixtureVerseHook.meta.policyRefresh && !window.fixtureVerseHook.saving);
  check((await writes()).length === 1 && await page.evaluate(() => window.fixtureVerseHook.hasDirty), 'Verse stale save rereads without losing draft or retrying');
  check(await page.evaluate(() => window.fixtureCalls.filter(r => r.method === 'get' && r.url === '/rora/main/verses/settings-root').length) >= 2, 'Verse stale conflict refreshes policy');

  await open();
  const verseState = () => page.evaluate(() => ({ draft: window.fixtureVerseHook.draftVerseSystem, server: window.fixtureVerseHook.serverVerseSystem, meta: window.fixtureVerseHook.meta, dirty: window.fixtureVerseHook.hasDirty }));
  const verseSettled = () => page.waitForFunction(() => !window.fixtureVerseHook.meta.policyRefresh && !window.fixtureVerseHook.loading && !window.fixtureVerseHook.saving);
  await page.evaluate(() => { window.fixtureVerseSettings.verseSystem.data.allowPersonalization = false; return window.fixtureVerseHook.reload(); }); await verseSettled();
  await page.evaluate(() => { window.fixtureVerseHook.setVerseSystemField('data', 'allowPersonalization', true); window.fixtureVerseHook.setVerseSystemField('recommendations', 'explain', false); });
  await page.waitForFunction(() => window.fixtureVerseHook.hasDirty);
  await page.evaluate(() => { window.fixtureVerseSettings.meta.minorMode.limits = { 'verseSystem.data.allowPersonalization': [false] }; window.fixtureInvalidate({ kind: 'controls_changed' }); });
  await verseSettled();
  let vs = await verseState();
  check(vs.draft.data.allowPersonalization === false && vs.meta.policyAdjusted, 'Verse fresh limits reconcile edited choice');
  check(vs.draft.recommendations.explain === false && vs.server.recommendations.explain === true && vs.dirty, 'Verse unrelated edit remains unsaved');
  await page.evaluate(() => { window.fixtureVerseFail = true; window.fixtureInvalidate({ kind: 'data_deleted' }); });
  await page.waitForFunction(() => window.fixtureVerseHook.meta.policyRefresh === 'failed');
  await page.evaluate(() => window.fixtureVerseHook.saveChanges());
  check((await writes()).length === 0 && (await verseState()).draft.recommendations.explain === false, 'failed Verse refresh retains draft and forbids save');
  await page.evaluate(() => { window.fixtureVerseFail = false; return window.fixtureVerseHook.reload(); }); await verseSettled();
  check((await verseState()).dirty, 'Verse retry preserves draft');
  await page.evaluate(() => { window.fixtureVerseDelayRead = true; void window.fixtureVerseHook.reload(); });
  await page.waitForFunction(() => typeof window.fixtureVerseResolveRead === 'function');
  await page.evaluate(() => { window.fixtureVerseSettings.verseSystem.data.allowTasteLearning = false; window.fixtureInvalidate({ kind: 'controls_changed' }); });
  await verseSettled(); await page.evaluate(() => window.fixtureVerseResolveRead());
  check((await verseState()).server.data.allowTasteLearning === false, 'older Verse read cannot restore stale settings');

  await open();
  await page.evaluate(() => { window.fixtureVerseHook.setVerseSystemField('data', 'allowTasteLearning', false); window.fixtureVerseHook.setVerseSystemField('recommendations', 'explain', false); });
  await page.waitForFunction(() => window.fixtureVerseHook.hasDirty);
  await page.evaluate(() => { window.fixtureVerseDelayPatch = true; void window.fixtureVerseHook.saveChanges(); });
  await page.waitForFunction(() => typeof window.fixtureVerseResolvePatch === 'function');
  await page.evaluate(() => window.fixtureInvalidate({ kind: 'controls_changed' }));
  await page.evaluate(() => { window.fixtureVerseDelayPatch = false; window.fixtureVerseResolvePatch(); }); await verseSettled();
  vs = await verseState();
  check((await writes()).length === 1 && vs.server.data.allowTasteLearning === false, 'Verse notice waits for first group receipt');
  check(vs.draft.recommendations.explain === false && vs.server.recommendations.explain === true, 'Verse next group stays unsent until fresh review');
  await page.evaluate(() => window.fixtureVerseHook.saveChanges()); await verseSettled();
  check((await writes()).length === 2 && !(await verseState()).dirty, 'explicit Verse second save completes draft');

  await open('parent'); await click(button('Review teen data')); await page.getByLabel('Reviewed teen data', { exact: true }).waitFor();
  await click(button('View controls and time use')); await page.getByRole('combobox', { name: 'Profile visibility', exact: true }).waitFor();
  await page.getByRole('combobox', { name: 'Profile visibility', exact: true }).selectOption('"public"');
  const auditReads = await page.evaluate(() => window.fixtureCalls.filter(r => /\/data$/.test(r.url)).length);
  await notice('controls_changed', 3); await settled();
  await page.getByRole('combobox', { name: 'Profile visibility', exact: true }).waitFor();
  check(await page.getByLabel('Reviewed teen data', { exact: true }).count() === 0, 'control notice clears reviewed private data');
  check(await page.getByRole('combobox', { name: 'Profile visibility', exact: true }).inputValue() === '"public"', 'control draft survives refreshed revision');
  check(await page.evaluate(() => window.fixtureCalls.filter(r => /\/data$/.test(r.url)).length) === auditReads, 'no automatic audited reread');
  await page.evaluate(() => { window.fixtureState.asParent.links = []; window.fixtureState.asParent.capacity.active = 0; });
  await notice('ended', 4); await page.getByText('No invitations or active links.', { exact: false }).waitFor();
  check(await page.locator('.parent-data-panel').count() === 0 && await page.getByRole('combobox').count() === 0, 'end notice retires data and controls');
  check((await writes()).length === 0, 'notification path performs no writes or acknowledgements');

  await open('parent'); await page.evaluate(() => { window.fixtureDataUnknown = true; });
  await click(page.getByRole('checkbox', { name: 'Profile picture reference', exact: true })); await click(button('Review data deletion'));
  await click(page.getByRole('checkbox', { name: 'I confirm deletion of only the selected data.', exact: true })); await click(button('Confirm delete selected data'));
  await button('Check deletion status').waitFor();
  await page.evaluate(() => { window.fixtureState.asParent.links = []; window.fixtureState.asParent.capacity.active = 0; });
  await notice('ended', 5); await button('Check saved data request').waitFor();
  await page.getByRole('region', { name: 'Saved data request status' }).getByRole('alert').waitFor();
  check(await button('Review teen data').count() === 0, 'detached receipt exposes no data access');
  check((await writes()).length === 1, 'link ending never replays missing deletion');
  await click(button('Check saved data request'));
  check((await writes()).length === 1, 'detached check is status only');
  await page.evaluate(() => window.fixtureDataReceipt()); await click(button('Check saved data request'));
  await page.waitForFunction(() => !window.fixtureRecovery.get(998, 'mutation:parent-link:data:22222222-2222-4222-8222-222222222222'));
  check((await writes()).length === 1, 'positive detached receipt retires original request without replay');

  await open(); await page.evaluate(() => { window.fixtureSettingsDelayRead = true; void window.fixtureSettingsHook.reload(); });
  await page.waitForFunction(() => typeof window.fixtureSettingsResolveRead === 'function');
  await page.evaluate(() => { window.fixtureAccount(997); window.fixtureSettingsResolveRead(); }); await page.waitForTimeout(50);
  check((await probe()).draft.account.name === null, 'account reset and late response clear private settings');

  await open();
  await page.evaluate(() => { window.fixtureSettingsHook.setFieldValue('account', 'name', 'Late prior-session name'); window.fixtureVerseHook.setVerseSystemField('data', 'allowTasteLearning', false); });
  await page.waitForFunction(() => window.fixtureSettingsHook.hasDirty && window.fixtureVerseHook.hasDirty);
  await page.evaluate(() => { window.fixtureSettingsDelayPatch = true; window.fixtureVerseDelayPatch = true; void window.fixtureSettingsHook.saveChanges(); void window.fixtureVerseHook.saveChanges(); });
  await page.waitForFunction(() => window.fixtureSettingsResolvePatch && window.fixtureVerseResolvePatch);
  await page.evaluate(() => { window.fixtureVerseFail = true; window.fixtureAccount(997); window.fixtureSettingsResolvePatch(); window.fixtureVerseResolvePatch(); });
  await page.waitForFunction(() => !window.fixtureSettingsHook.saving && !window.fixtureVerseHook.saving);
  check((await probe()).draft.account.name === null, 'late previous-session save cannot restore Main private fields');
  check((await verseState()).draft.data.allowTasteLearning === true, 'late previous-session save cannot restore Verse edits');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${origin}/tests/fixtures/platform-sweep-parent-link.html?active&role=teen&settings&section=privacy`);
  await page.waitForFunction(() => window.fixtureCalls.some(row => row.url === '/rora/main/settings'));
  await page.evaluate(() => { window.fixtureSettingsFail = true; window.fixtureInvalidate({ kind: 'controls_changed' }); });
  await page.getByText('Account controls could not be refreshed.', { exact: false }).waitFor();
  await button('Reload account limits').scrollIntoViewIfNeeded();
  check(await button('Reload account limits').isEnabled(), 'failed refresh retry remains reachable');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone-width notice has no overflow');
  await page.screenshot({ path: '../output/playwright/platform-sweep-parent-changes.png', fullPage: false });
  check(external === 0 && realApi === 0, 'zero external/real API requests'); check(pageErrors.length === 0, 'zero runtime errors');
  return { checks, external, realApi, pageErrors };
}
