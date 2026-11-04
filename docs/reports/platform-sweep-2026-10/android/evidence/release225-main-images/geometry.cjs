async page => {
 const results=[];const box=async s=>page.locator(s).boundingBox();const overlaps=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
 for(const width of [360,768,1440]) {
 await page.setViewportSize({width,height:844});await page.goto('http://127.0.0.1:5222/tests/fixtures/sweep225-main-profile.html');await page.evaluate(()=>document.documentElement.style.fontSize='32px');
 await page.locator('.main-profile-focused-media-asset').filter({visible:true}).first().click();await page.getByRole('button',{name:'Save to device',exact:true}).waitFor();
 if(width===360){await page.locator('.rora-post-gallery-count').evaluate(n=>{n.style.top='auto';n.style.bottom='16px';});const before=overlaps(await box('.rora-post-gallery-count'),await box('.rora-image-save button'));if(!before)throw Error('development overlap not reproduced');await page.locator('.rora-post-gallery-count').evaluate(n=>n.removeAttribute('style'));results.push({name:'development counter/Save overlap reproduced at 360 with 32px text',pass:true});}
 const count=await box('.rora-post-gallery-count');for(const selector of ['.rora-image-save button','.rora-image-viewer-close'])if(overlaps(count,await box(selector)))throw Error('current overlap '+width);if(count.x<0||count.y<0||count.x+count.width>width)throw Error('offscreen');await page.screenshot({path:'output/main-images-profile-'+width+'.png'});results.push({name:'counter/Save/Close disjoint with enlarged text '+width,pass:true});
 }return {results,proof:'CSS development correction; source base had no shared gallery. Not an inherited finding.'};
}
