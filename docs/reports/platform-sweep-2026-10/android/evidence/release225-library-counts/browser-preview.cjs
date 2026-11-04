async page => {
 await page.setViewportSize({width:360,height:800});await page.reload();await page.getByRole('button',{name:'Like Verse, 3 likes',exact:true}).first().waitFor();
 await page.evaluate(()=>document.documentElement.style.fontSize='200%');
 const measure=()=>page.evaluate(()=>{const b=document.querySelector('.main-profile-verse-preview-btn').getBoundingClientRect(),c=document.querySelector('article').getBoundingClientRect();return {buttonRight:b.right,cardRight:c.right,clipped:b.right>c.right};});
 const before=await page.evaluate(()=>{const style=document.querySelector('style[data-vite-dev-id$="profileVerseLibrary.css"]');window.fixtureStyle=style.textContent;style.textContent='';const b=document.querySelector('.main-profile-verse-preview-btn').getBoundingClientRect(),c=document.querySelector('article').getBoundingClientRect();return {buttonRight:b.right,cardRight:c.right,clipped:b.right>c.right};});
 if(!before.clipped)throw Error('baseline no longer reproduces');
 await page.screenshot({path:'output/playwright/sweep225-library-counts/preview-before-360.png'});
 await page.evaluate(()=>{document.querySelector('style[data-vite-dev-id$="profileVerseLibrary.css"]').textContent=window.fixtureStyle;});
 const after=await measure();if(after.clipped)throw Error('preview still clipped');
 await page.screenshot({path:'output/playwright/sweep225-library-counts/preview-after-360.png'});
 return {case:'confirmed Preview clipping, only new stylesheet removed as negative control',before,after};
}