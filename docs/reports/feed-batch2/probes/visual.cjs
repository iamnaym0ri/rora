async page => {
  await page.route('**/verses/20/reader/works/reader-1/discussion',r=>r.fulfill({json:{threads:Array.from({length:8},(_,i)=>({id:`v${i}`,text:'A short discussion entry with room to read.',createdAt:'2026-10-14',author:{displayName:`Verse member ${i+1}`,avatar:{src:'/brand/default-avatar.png'}},replies:[]})),capabilities:{canComment:true,canReply:true}}}));
  const settle=async n=>n.evaluate(n=>Promise.all(n.getAnimations({subtree:true}).filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
  await page.locator('.main-reader-work-trigger').first().click();const preview=page.locator('.is-reader-preview');await settle(preview);
  await page.screenshot({path:'output/playwright/feed-batch2/reader-preview.png'});
  await preview.getByRole('button',{name:/open discussion/}).click();const comments=page.locator('.main-comments-sheet');await comments.getByText('Verse member 1',{exact:true}).waitFor();await settle(comments);
  const layers=await comments.evaluate(n=>({sheet:Number(getComputedStyle(n.parentElement).zIndex),preview:Number(getComputedStyle(document.querySelector('.main-feed-post-overlay-backdrop')).zIndex)}));
  if(layers.sheet<=layers.preview)throw Error('Nested discussion paints behind preview: '+JSON.stringify(layers));
  await page.screenshot({path:'output/playwright/feed-batch2/reader-discussion.png'});
  return {viewport:page.viewportSize(),layers,screenshots:['reader-preview.png','reader-discussion.png'],isolated:true};
}
