async page=>{
const results=[];for(const surface of ['phone','tablet','chat']){
await page.setViewportSize({width:surface==='tablet'?1024:390,height:844});await page.goto('http://127.0.0.1:5221/tests/fixtures/sweep225-post-images.html?surface='+surface);await page.waitForTimeout(300);
const trigger=surface==='phone'?page.getByRole('button',{name:'Open immersive media viewer'}).first():surface==='tablet'?page.locator('.v-carouselMedia').first():page.getByRole('button',{name:'Open Shape.png'});
await trigger.click();await page.locator('dialog:modal').waitFor();await page.waitForTimeout(250);
const isolated=await page.evaluate(()=>{document.querySelector('textarea').focus();return document.querySelector('dialog').contains(document.activeElement);});if(!isolated)throw Error(surface+' background focus');
await page.keyboard.press('Tab');if(!await page.evaluate(()=>document.querySelector('dialog').contains(document.activeElement)))throw Error(surface+' Tab');
await page.keyboard.press('Escape');await page.waitForTimeout(300);if(await page.locator('dialog').count())throw Error(surface+' Escape');
if(!await (surface==='tablet'?page.locator('.v-carouselViewport'):trigger).evaluate(n=>n===document.activeElement))throw Error(surface+' focus return');
results.push({surface,modalFocus:true,tab:true,close:true,focusReturn:true});
}return{results,proof:'Chromium focus API and keyboard, no physical screen reader claim'};
}
