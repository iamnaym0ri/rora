async page => {
 const results=[];const base='http://127.0.0.1:5217/tests/fixtures/sweep225-verse-counts.html?surface=';
 await page.setViewportSize({width:390,height:844});
 for(const surface of ['feed-baseline','feed']){
  await page.goto(base+surface);await page.getByRole('button',{name:/^Like post/}).waitFor();await page.clock.runFor(300);
  await page.getByRole('button',{name:/^Like post/}).click();await page.clock.runFor(200);
  const result=await page.evaluate(()=>({label:document.querySelector('.av-phone-card__stats button').getAttribute('aria-label'),liked:document.querySelector('.av-phone-card__stats button').classList.contains('is-liked'),writes:window.verseCountsFixture.writes.length}));
  if(result.liked!==(surface==='feed')||result.writes!==1)throw Error('Feed negative control mismatch '+JSON.stringify(result));
  await page.screenshot({path:'output/release225-verse-counts/'+surface+'.png'});results.push({surface,...result});
 }
 await page.setViewportSize({width:360,height:800});await page.goto(base+'feed');await page.clock.runFor(300);await page.evaluate(()=>document.documentElement.style.fontSize='200%');await page.getByRole('button',{name:'Like post',exact:true}).click();await page.screenshot({path:'output/release225-verse-counts/feed-large.png'});
 return {sourceBase:'21ca37e9198fa6386af759a5e4bf9d29ef0a08ad',results};
}
