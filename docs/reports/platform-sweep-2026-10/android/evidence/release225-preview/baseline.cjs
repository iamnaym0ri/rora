async page => {
  const results = [];
  await page.setViewportSize({width:390,height:844});
  await page.goto('http://127.0.0.1:5195/tests/fixtures/sweep225-preview.html');
  await page.getByRole('button',{name:'Show verse details',exact:true}).click();
  await page.getByRole('button',{name:'Edit anonymous author'}).waitFor({state:'visible'});
  results.push(await page.evaluate(() => {
    const row=document.querySelector('.main-verse-preview-author'), b=row.querySelector('.main-anonymous-pencil');
    const r=row.getBoundingClientRect(), q=b.getBoundingClientRect(), c=getComputedStyle(b);
    return {case:'baseline-pencil',width:q.width,height:q.height,top:q.top-r.top,right:r.right-q.right,border:c.border,background:c.backgroundColor};
  }));
  await page.goto('http://127.0.0.1:5195/tests/fixtures/sweep225-preview.html?creator');
  await page.getByRole('button',{name:'Open creator fixture'}).click();
  await page.locator('[data-testid="verse-generate"]').waitFor();
  results.push(await page.evaluate(() => ({case:'baseline-creator', disclaimer:document.body.textContent.includes('Assemble sends your description'), colors:[...document.querySelectorAll('.vg-field input[placeholder],.vg-field textarea[placeholder]')].map(e=>getComputedStyle(e,'::placeholder').color)})));
  return results;
}
