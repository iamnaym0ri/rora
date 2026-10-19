async (page) => {
  await page.goto('http://127.0.0.1:5194/tests/fixtures/batch5-round2-cards.html');
  await page.getByRole('button',{name:'6 comments',exact:true}).click();
  await page.locator('.main-profile-verse-comment').first().waitFor();
  const gesture = await page.evaluate(()=>{
    const list=document.querySelector('.main-profile-comments-compact .main-comments-threads');
    let escaped=0; const outside=()=>escaped++; document.addEventListener('touchmove',outside);
    const fire=(type,y)=>{const t=new Touch({identifier:1,target:list,clientX:200,clientY:y});const event=new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'?[]:[t],changedTouches:[t]});list.dispatchEvent(event);return event.defaultPrevented;};
    list.scrollTop=0;fire('touchstart',200);const top=fire('touchmove',250);fire('touchend',250);
    list.scrollTop=40;fire('touchstart',250);const middle=fire('touchmove',240);fire('touchend',240);
    list.scrollTop=list.scrollHeight;fire('touchstart',250);const bottom=fire('touchmove',200);fire('touchend',200);
    document.removeEventListener('touchmove',outside);
    return {top,middle,bottom,escaped,client:list.clientHeight,scroll:list.scrollHeight};
  });
  if(!gesture.top||gesture.middle||!gesture.bottom||gesture.escaped)throw Error(JSON.stringify(gesture));
  await page.locator('#dm').click();
  await page.evaluate(()=>window.commentAccess='read_only');
  await page.locator('#profile').click();
  await page.getByRole('button',{name:'6 comments',exact:true}).click();
  await page.getByText('Join this Verse to write a comment.',{exact:true}).waitFor();
  if(await page.locator('.main-profile-verse-comments textarea').count())throw Error('read-only composer present');
  if(await page.locator('.main-profile-verse-comment').count()!==6)throw Error('read-only comments missing');
  return {pass:true,gesture,readOnlyRows:6,composerAbsent:true,mutations:await page.evaluate(()=>window.calls.filter(x=>x.method!=='get'))};
}
