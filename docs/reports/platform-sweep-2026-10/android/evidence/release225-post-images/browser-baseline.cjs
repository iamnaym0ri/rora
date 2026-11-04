async page => {
 const results=[];
 for(const surface of ['phone','tablet']){
  await page.setViewportSize({width:surface==='tablet'?1024:390,height:844});
  await page.goto('http://127.0.0.1:5221/tests/fixtures/sweep225-post-images.html?surface='+surface+'&base=1');
  await page.waitForTimeout(300);
  if(surface==='phone')await page.getByRole('button',{name:'Open immersive media viewer'}).first().click();else await page.locator('.v-carouselMedia').first().click();
  await page.getByRole('dialog',{name:'Media viewer'}).waitFor();await page.waitForTimeout(300);
  results.push({surface,modal:await page.locator('dialog:modal').count(),save:await page.getByRole('button',{name:'Save to device',exact:true}).count(),video:await page.getByRole('dialog').locator('video[controls]').count()});
 }
 return {base:'69e83457108f94343098dfa28845efbe0cc2a297',results,proof:'Actual exact-base PostFocus components via serve-only source import; current CSS retained, so this proves modal and Save omissions only, not baseline geometry.'};
}
