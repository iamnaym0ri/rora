async (page) => {
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  let outcome='lookup-error';const requests=[];
  await page.route('**/rora/main/saved/toggle',r=>{requests.push(r.request().postDataJSON());return r.fulfill({status:outcome==='success'?200:500,json:outcome==='success'?{saved:false}:{error:'Could not update saved content',code:outcome}});});
  // Final server projects native bookmarks with null media and a resolved work destination.
  await page.evaluate(async()=>{
    const f=await import('/output/playwright/feed-review-corrections/lifecycleFixture.jsx');
    f.mountSaved(null);
  });
  const saved=page.locator('#review-saved');
  await saved.locator('.main-recipe-card.is-reader').waitFor();
  const remove=saved.getByRole('button',{name:'Saved',exact:true});
  await remove.waitFor();
  for(const step of ['lookup-error','delete-error']){
    outcome=step;await remove.focus();await remove.press('Enter');await page.waitForTimeout(200);
    assert(await page.locator('.main-profile-saved-native-card').count()===1,'Failed removal erased saved row');
  }
  outcome='success';await remove.focus();await remove.press('Enter');await page.locator('.main-profile-saved-native-card').waitFor({state:'detached'});
  assert(requests.length===3 && requests.every(r=>r.contentId==='reader-1'&&r.contentType==='reader_work'),'Native removal identity changed');
  await page.evaluate(async()=>(await import('/output/playwright/feed-review-corrections/lifecycleFixture.jsx')).cleanup());
  return {requests,lookupFailureRetains:true,deleteFailureRetains:true,acknowledgedFalseRemoves:true,backendSource:'ad5159af8b7157ff8a38319a364ca6b833403191'};
}
