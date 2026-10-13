async (page) => {
  const drag = async (selector, dy, reverse=0) => {
    const r=await page.locator(selector).first().boundingBox();
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
    await page.mouse.down();
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2+dy,{steps:10});
    if (reverse) await page.mouse.move(r.x+r.width/2,r.y+r.height/2+dy+reverse,{steps:6});
    await page.mouse.up();
  };
  await drag('.main-mobile-search-results',-95);
  if (!await page.locator('.main-mobile-search-sheet').count()) throw Error('list dismissed search');
  await drag('.main-mobile-sheet-handle',-90,60);
  await page.waitForTimeout(300);
  if (!await page.locator('.main-mobile-search-sheet').count()) throw Error('reversed gesture dismissed');
  await drag('.main-mobile-sheet-handle',-95);
  if (!await page.locator('.main-mobile-search-sheet.is-closing').count()) throw Error('missing animated exit');
  await page.waitForTimeout(330);
  if (await page.locator('.main-mobile-search-sheet').count()) throw Error('sheet retained');
  const focus=await page.getByRole('button',{name:'Open Search users'}).evaluate(n=>({focused:document.activeElement===n,outline:getComputedStyle(n).outlineStyle}));
  await page.getByRole('button',{name:'Open Search users'}).click();
  await page.getByRole('textbox',{name:'Search users',exact:true}).fill('none');
  await page.waitForTimeout(250);
  const empty=await page.locator('.main-mobile-search-results').innerText();
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.waitForTimeout(330);
  await page.getByRole('button',{name:'Open Friends Corner'}).click();
  await page.waitForTimeout(350);
  const friends=await page.locator('.main-friends-sheet').evaluate(n=>({height:n.clientHeight,rows:n.querySelectorAll('.main-friend-row').length}));
  await page.screenshot({path:'output/playwright/feed-batch1/friends.png'});
  return {listDidNotDismiss:true,reverseCancelled:true,exitBeforeRemoval:true,focus,empty,friends};
}
