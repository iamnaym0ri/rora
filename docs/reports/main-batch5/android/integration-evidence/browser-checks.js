async page => {
  const passed = [], check = (value, label) => { if (!value) throw Error(label); passed.push(label); };
  await page.route('**/*', route => /^(http:\/\/127.0.0.1:5185\/|data:|blob:)/.test(route.request().url()) ? route.continue() : route.abort());
  const home = async () => { await page.goto('http://127.0.0.1:5185/tests/fixtures/batch5-share.html'); await page.locator('#member').waitFor(); };
  for (const width of [360, 390, 430]) {
    await page.setViewportSize({width,height:844}); await home();
    const font = await page.evaluate(() => window.titlePresentation({payload:{identity:{fontClass:'verse-font-aesthetics',nativeFontFamily:'wrong'}}}));
    check(font.className === 'verse-font-aesthetics' && !font.style, `${width}: explicit class wins`);
    await page.locator('#native').click();
    check(await page.locator('[data-native-submission] img').count() === 5, `${width}: native five-image group`);
    check(await page.locator('[data-native-submission].is-pending').count() === 1, `${width}: pending inline`);
    const geometry = await page.locator('[data-native-submission] .main-chat-media').evaluate(el => ({width:el.clientWidth,scroll:el.scrollWidth,rows:[...el.children].map(c=>Math.round(c.getBoundingClientRect().top))}));
    check(geometry.scroll <= geometry.width + 1 && geometry.rows[0] === geometry.rows[1] && geometry.rows[2] === geometry.rows[4] && geometry.rows[2] > geometry.rows[1], `${width}: five group in two rows unclipped`);
    await page.locator('#fail-native').click();
    check(await page.locator('[data-native-submission].is-failed').count() === 1, `${width}: failed inline`);
    await page.getByRole('button',{name:'Report bug',exact:true}).click();
    await page.getByText('Reported',{exact:true}).waitFor();
    const bug = await page.evaluate(() => window.calls.find(c=>c.url==='/rora/main/moderation/bug-report').body);
    check(bug.failure.operationType === 'message_attachments' && bug.failure.operationId === 'fixture-native-operation' && !JSON.stringify(bug).includes('Fixture caption'), `${width}: bug metadata no content`);
    await page.getByRole('button',{name:'Retry',exact:true}).click();
    check(await page.locator('[data-native-submission].is-pending').count() === 1, `${width}: retry same row`);
    await page.screenshot({path:`../docs/reports/main-batch5/android/integration-evidence/native-${width}.png`});
  }
  await home(); await page.locator('#member').click();
  await page.getByRole('button',{name:/Like post/}).click();
  await page.getByRole('button',{name:/Unlike post/}).waitFor();
  check(true,'member like read reconciles state');
  await page.locator('.main-reader-work-trigger').click();
  check(await page.locator('.main-shared-post-content').count() === 1,'Reader expands in same dialog');
  await page.locator('.main-joined-post-corner button').click();
  await page.getByRole('menuitem',{name:'Save',exact:true}).click();
  await page.waitForFunction(()=>window.packet.meta.isSaved === true);
  check(await page.evaluate(()=>window.calls.some(c=>c.method==='put'&&c.url==='/verses/999/reader/works/9991/save'&&c.body.saved===true)),'Reader native save route retains identity');
  await page.getByRole('button',{name:/open discussion/}).click();
  check(await page.getByRole('dialog').count() >= 2,'member uses the shared comment sheet');
  await page.keyboard.press('Escape');
  await page.locator('.main-shared-verse-dialog').getByRole('button',{name:'Share',exact:true}).click();
  await page.getByText('Share with friends',{exact:true}).waitFor();
  check(true,'member nested share');
  await page.keyboard.press('Escape');
  await page.locator('.main-joined-post-corner button').click();
  await page.getByRole('menuitem',{name:'Report',exact:true}).click();
  await page.getByText('Additional information (optional)',{exact:true}).waitFor();
  check(true,'member Report dialog visible');
  for (const family of ['aesthetics','tech','anime','car','channel_hub','showcase_wall']) {
    await home();
    await page.evaluate(family=>{window.packet.verse.verseKey=family;window.packet.verse.recipeKey=family;window.packet.payload.media=[{url:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90"><rect width="90" height="90" fill="red"/></svg>'),type:'image'}];},family);
    await page.locator('#member').click();
    await page.getByRole('button',{name:/Like post/}).waitFor();
    check(await page.locator('.main-joined-post-corner button').count()===1,`${family}: menu and interaction controls`);
    if (family==='showcase_wall') await page.locator('.main-recipe-media').click();
    check(await page.locator('.main-shared-post-gallery img').count()===1,`${family}: media present`);
  }
  await page.goto('http://127.0.0.1:5185/tests/fixtures/batch5-media-sections.html');
  await page.locator('#open-creator').click();
  await page.locator('.vg-root').waitFor();
  const cdp = await page.context().newCDPSession(page);
  const bounds = await page.locator('.vg-root').boundingBox();
  const y = bounds.y + 130;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:2,y}]});
  for (const x of [20,55,100,170,260]) await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.locator('.vg-root').waitFor({state:'detached'});
  check(true,'actual VerseGenerateFlow accepts root edge swipe');
  await cdp.detach();
  return {passed:passed.length,checks:passed};
}
