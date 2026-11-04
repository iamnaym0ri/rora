async(page)=>{
 const results=[];await page.emulateMedia({reducedMotion:'reduce'});
 for(const [width,height] of [[360,780],[430,932],[844,390]]){
  await page.setViewportSize({width,height});await page.goto('http://127.0.0.1:5192/tests/fixtures/sweep225-showcase.html?layout=CABINET');
  await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  await page.getByRole('button',{name:'View full screen',exact:true}).click();
  const value=await page.evaluate(()=>{const d=document.querySelector('.sw-fullview'),r=d.getBoundingClientRect(),c=d.querySelector('button').getBoundingClientRect();return{modal:d.matches(':modal'),width:r.width,height:r.height,close:[c.x,c.y,c.width,c.height],viewport:[innerWidth,innerHeight]};});
  if(!value.modal||value.width!==width||value.height!==height||value.close[0]<0||value.close[1]+value.close[3]>height)throw Error('viewport');
  await page.keyboard.press('Escape');results.push(value);
 }
 await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:5192/tests/fixtures/sweep225-showcase.html?layout=HOME_RAIL');
 await page.getByRole('button',{name:'View full screen',exact:true}).click();await page.screenshot({path:'output/playwright/release225-showcase-full.png'});
 await page.keyboard.press('Escape');return {results};
}