async page=>{
 const results=[];for(const baseline of [true,false]){
 await page.setViewportSize({width:1024,height:844});await page.goto('http://127.0.0.1:5221/tests/fixtures/sweep225-post-images.html?surface=tablet'+(baseline?'&base=1':''));
 const carousel=page.locator('.v-carouselViewport');await carousel.waitFor();await carousel.focus();await page.keyboard.press('Enter');await page.waitForTimeout(350);
 const opened=await page.getByRole('dialog',{name:'Media viewer'}).count();if(opened!==(baseline?0:1))throw Error('keyboard baseline/current mismatch');results.push({baseline,keyboardOpens:!!opened});
 }return{results,base:'69e83457108f94343098dfa28845efbe0cc2a297'};
}
