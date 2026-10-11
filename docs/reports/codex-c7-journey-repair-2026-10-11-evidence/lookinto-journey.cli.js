async (page) => {
  const capture = async () => page.evaluate(async () => {
    const {readReadingAnchor}=await import('/src/main/messages/lib/readingAnchor.js');
    const b=document.querySelector('.main-chat-body');
    return {route:location.pathname,query:location.search,historyIndex:history.state?.idx,returnIntent:history.state?.usr?.messageThreadReturn,
      phoneView:document.querySelector('.main-messaging-core')?.getAttribute('data-phone-view'),rail:document.querySelector('.main-message-rail-tabs')?.getAttribute('data-active-tab'),
      header:document.querySelector('.main-chat-head h3')?.textContent,anchor:b?readReadingAnchor(b):null,scrollTop:b?.scrollTop,
      requests:window.__journeyRequests||[],verseDetail:!!document.querySelector('.av-phone-chat-detail')};
  });
  await page.mouse.move(210,380);await page.mouse.wheel(0,-1250);await page.waitForTimeout(350);
  const before=await capture();
  await page.getByRole('button',{name:'Enter Verse',exact:true}).click();
  await page.waitForURL(/\/verse\/aesthetics\/messages/);await page.waitForSelector('.av-phone-chat-detail');
  const destination=await capture();
  await page.goBack();await page.waitForTimeout(300);const firstBack=await capture();
  if(!page.url().includes('/main/messages'))await page.goBack();
  await page.waitForSelector('.main-messaging-core[data-phone-view="thread"]',{timeout:7000});
  await page.waitForSelector('[data-message-id="journey-45"]');await page.waitForTimeout(350);
  const returned=await capture();
  const result={before,destination,firstBack,returned};
  const errors=[];
  if(returned.header!==before.header||returned.rail!=='lookInto')errors.push('conversation/header lost');
  if(before.anchor?.messageId!==returned.anchor?.messageId||Math.abs(before.anchor.offset-returned.anchor.offset)>2)errors.push('reading position moved');
  if(!destination.requests.some(x=>x.threadId==='look-aesthetic-1'))errors.push('destination thread not verified');
  result.errors=errors;result.pass=errors.length===0;
  await page.screenshot({path:'output/playwright/journey/return.png'});
  return result;
}
