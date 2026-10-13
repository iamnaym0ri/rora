async (page) => {
  await page.goto('http://127.0.0.1:5193/main/feed');
  await page.evaluate(async()=>{
    const {recoveryStore}=await import('/src/platform/browserRecovery.js');
    const {nativeSessionBoundary}=await import('/src/platform/sessionBoundary.js');
    const account=nativeSessionBoundary.account();
    recoveryStore.put(account,'draft:comment:/rora/main/feed/posts/a-0/interaction','Legacy text');
    recoveryStore.put(account,'draft:comment:/rora/main/feed/posts/a-0/interaction:reply',{id:'legacy-root',username:'legacy-user'});
    recoveryStore.remove(account,'draft:comment:1:aesthetics:a-0');
    recoveryStore.remove(account,'draft:comment:1:aesthetics:a-0:reply');
  });
  const button=page.locator('.main-media-tile').first().getByRole('button',{name:/comment/});
  await button.click();
  const sheet=page.locator('.main-comments-sheet');
  if(await sheet.getByRole('textbox',{name:'Write a reply'}).inputValue()!=='Legacy text') throw Error('legacy draft missing');
  await sheet.getByRole('button',{name:'Cancel reply'}).click();
  await sheet.getByRole('button',{name:'Close',exact:true}).click(); await page.waitForTimeout(300);
  await page.reload(); await button.click();
  if(await sheet.getByRole('textbox',{name:'Write a comment',exact:true}).inputValue()!=='Legacy text' || await sheet.getByRole('button',{name:'Cancel reply'}).count()) throw Error('legacy reply resurrected or text lost');
  await sheet.getByRole('button',{name:'Close',exact:true}).click(); await page.waitForTimeout(300);
  return {legacyTextImported:true,cancelledReplyDoesNotReturnAfterReload:true,textRetained:true};
}
