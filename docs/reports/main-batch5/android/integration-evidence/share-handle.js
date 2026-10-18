async page => {
  await page.route('**/*', r => /^(http:\/\/127.0.0.1:5185\/|data:|blob:)/.test(r.request().url()) ? r.continue() : r.abort());
  await page.setViewportSize({width:390,height:844});
  const open = async () => {
    await page.goto('http://127.0.0.1:5185/tests/fixtures/batch5-share.html');
    await page.locator('#member').click();
    await page.locator('.main-shared-verse-dialog').getByRole('button',{name:'Share',exact:true}).click();
    await page.locator('.main-share-sheet-handle').waitFor();
    await page.waitForTimeout(500);
  };
  const cdp = await page.context().newCDPSession(page);
  const touch = (type,x,y) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  await open();
  let box=await page.locator('.main-share-sheet-handle').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await touch('touchStart',x,y); await touch('touchEnd');
  await page.locator('.main-share-sheet-card').waitFor({state:'detached'});
  await open(); box=await page.locator('.main-share-sheet-handle').boundingBox(); x=box.x+box.width/2; y=box.y+box.height/2;
  await touch('touchStart',x,y); await touch('touchMove',x,y+16);
  await page.waitForTimeout(160); await touch('touchEnd');
  if(await page.locator('.main-share-sheet-card').count()!==1) throw Error('Short drag dismissed');
  await page.locator('.main-share-sheet-handle').focus(); await page.keyboard.press('Enter');
  await page.locator('.main-share-sheet-card').waitFor({state:'detached'});
  await cdp.detach();
  return {pass:3,checks:['tap closes share handle','short drag restores sheet','keyboard Enter closes handle']};
}

