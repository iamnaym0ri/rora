async page => {
 const errors = []; page.on('pageerror', e => errors.push(e.message));
 const checks = [], assert = (yes, name) => { if (!yes) throw Error(name); checks.push(name); };
 await page.setViewportSize({width:390,height:844});
 await page.goto('http://127.0.0.1:4246/tests/fixtures/platform-sweep-call-admission.html?scenario=lifecycle-group&threadId=991');
 await page.getByRole('button',{name:'Start voice call',exact:true}).waitFor();
 await page.getByRole('button',{name:'Start voice call',exact:true}).click(); await page.getByRole('dialog').waitFor();
 await page.getByRole('dialog').getByRole('button',{name:'End call',exact:true}).click();
 await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
 assert(await page.evaluate(() => fixtureCalls.filter(c=>c.url.endsWith('/leave')).length === 1 && !fixtureCalls.some(c=>c.url.endsWith('/end')) && fixtureJournal()[0].value.terminal === false), 'group departure leaves exact call active, without host end or false terminal receipt');
 await page.getByRole('button',{name:'Join call',exact:true}).waitFor();
 await page.getByRole('button',{name:'Join call',exact:true}).click(); await page.getByRole('dialog').waitFor();
 assert(await page.evaluate(() => fixtureCalls.filter(c=>c.url.endsWith('/create')).length === 1 && fixtureCalls.filter(c=>c.url.endsWith('/join')).length === 2), 'canonical history Join rechecks admission without create');
 await page.getByRole('button',{name:'Back, keep call open',exact:true}).click();
 await page.evaluate(() => { fixtureHistoryStatus = 503; document.dispatchEvent(new Event('visibilitychange')); });
 await page.getByText('Call history is unavailable. Try again.',{exact:true}).waitFor();
 assert(await page.locator('.call-timeline-card').count() === 2 && await page.getByRole('button',{name:'Join call',exact:true}).count() === 0, 'transient history failure retains rows but disables stale Join');
 await page.evaluate(() => { fixtureHistoryStatus = null; fixtureDelayHistory = true; document.dispatchEvent(new Event('visibilitychange')); });
 await page.waitForFunction(() => typeof fixtureFinish === 'function');
 await page.evaluate(() => fixtureResetAccount());
 await page.evaluate(() => fixtureFinish());
 await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
 assert(await page.locator('.call-timeline-card').count() === 0, 'account departure clears history and ignores delayed response');
 assert(await page.evaluate(() => fixtureUnexpected.length === 0), 'phone/group fixture has no unexpected routes');
 assert(errors.length === 0, 'fresh-load phone run has zero page errors'); return {passed:checks.length,checks,errors};
}