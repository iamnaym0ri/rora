async page => {
  await page.setViewportSize({width:414,height:896});
  await page.goto('http://127.0.0.1:4256/tests/fixtures/platform-sweep-settings-keyboard.html');
  await page.locator('body').ariaSnapshot();
  await page.getByRole('button',{name:'Delete account',exact:true}).click();
  await page.getByRole('dialog').waitFor();
  await page.evaluate(()=>{
    Object.defineProperty(window.visualViewport,'height',{configurable:true,value:508});
    window.visualViewport.dispatchEvent(new Event('resize'));
    document.querySelector('textarea').focus({preventScroll:true});
  });
  await page.waitForTimeout(350);
  const result=await page.evaluate(()=>{
    const modal=document.querySelector('[role=dialog]'), field=modal.querySelector('textarea');
    return {modal:modal.getBoundingClientRect().toJSON(),field:field.getBoundingClientRect().toJSON(),visibleHeight:visualViewport.height,outerScroll:scrollY,
      host:modal.parentElement.parentElement.className};
  });
  if(result.modal.bottom<=508&&result.field.bottom<=508)throw Error('Expected baseline keyboard overflow was not reproduced');
  return {reproduced:true,...result};
}
