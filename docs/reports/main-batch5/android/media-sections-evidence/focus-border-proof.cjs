async (page) => {
  await page.setViewportSize({width:384,height:832});
  await page.goto('http://127.0.0.1:5197/tests/fixtures/batch5-comments.html');
  const field=page.locator('.main-profile-comment-composer-gap textarea');
  await field.waitFor(); await field.focus();
  const style=await field.evaluate(e=>({width:getComputedStyle(e).borderTopWidth,style:getComputedStyle(e).borderTopStyle,color:getComputedStyle(e).borderColor,valueLength:e.value.length}));
  if(style.width!=='1px'||style.style!=='solid'||style.color!=='rgb(255, 255, 255)') throw new Error(JSON.stringify(style));
  return {focusBorder:style,mutationCalls:await page.evaluate(()=>window.calls.filter(c=>c.method!=='get').length)};
}
