async page => {
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const settle=async node=>node.evaluate(n=>Promise.all(n.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
  const observations=[];
  for(const [count,width,height,font] of [[1,390,844,16],[2,390,844,16],[5,390,844,16],[6,390,844,16],[10,390,844,16],[5,320,500,24]]) {
    await page.route('**/rora/main/friends-corner',r=>r.fulfill({json:{friends:Array.from({length:count},(_,i)=>({userId:900+i,username:`friend${i}`,displayName:`Friend ${i}`,recentVerses:[],unseenCount:0}))}}));
    await page.setViewportSize({width,height}); await page.reload(); await page.locator('.main-feed-section').waitFor();
    await page.evaluate(font=>document.documentElement.style.fontSize=font+'px',font);
    await page.getByRole('button',{name:'Open Friends Corner'}).click();
    const sheet=page.locator('.main-friends-sheet'); await settle(sheet);
    const geometry=await page.locator('.main-feed-mobile-friends-sheet .main-friends-list').evaluate(n=>{
      const b=n.getBoundingClientRect(),rows=[...n.children].map(x=>({top:x.getBoundingClientRect().top-b.top,bottom:x.getBoundingClientRect().bottom-b.top}));
      n.scrollTop=10000;const range=n.scrollTop;n.scrollTop=0;
      return {height:b.height,client:n.clientHeight,scroll:n.scrollHeight,range,rows,overflow:getComputedStyle(n).overflowY};
    });
    if(font===16&&count<=5)assert(geometry.range===0,'Short list still scrolls: '+JSON.stringify({count,geometry}));
    if(font===16&&count>5)assert(geometry.rows[4].bottom<=geometry.height+1&&geometry.rows[5].top>=geometry.height-1&&geometry.range>0,'Five complete rows not respected: '+JSON.stringify(geometry));
    if(font===24)assert(geometry.range>0,'Adaptive short-screen list became inaccessible');
    observations.push({count,width,height,font,...geometry});
    await sheet.getByRole('button',{name:'Close',exact:true}).click(); await sheet.waitFor({state:'detached'});
    assert(await page.locator('[inert]').count()===0,'Friends inert leak');
  }
  await page.setViewportSize({width:390,height:844});await page.reload();await page.locator('.main-feed-section').waitFor();
  await page.route('**/rora/main/feed/posts/a-0/interactions',r=>r.fulfill({json:{interactions:[]}}));
  await page.locator('.main-media-tile').first().getByRole('button',{name:'1 comment',exact:true}).click();
  const sheet=page.locator('.main-comments-sheet');await settle(sheet);
  const measure=()=>sheet.evaluate(n=>{const rect=x=>{const b=x.getBoundingClientRect();return {top:b.top,bottom:b.bottom,height:b.height,width:b.width};};return {sheet:rect(n),body:rect(n.querySelector('.main-mobile-sheet-body')),input:rect(n.querySelector('textarea')),layer:rect(n.parentElement),empty:rect(n.querySelector('.main-comments-empty p')),expanded:n.dataset.sheetExpanded};});
  const half=await measure();
  assert(Math.abs(half.empty.top+half.empty.height/2-(half.body.top+half.body.height/2))<8,'Empty body not centered: '+JSON.stringify(half));
  await sheet.getByRole('textbox').fill('Preserved geometry draft');
  await page.evaluate(()=>{const n=document.querySelector('.main-shell-root');n.dataset.mobileKeyboard='open';n.style.setProperty('--mobile-visible-height','430px');n.style.setProperty('--mobile-keyboard-inset','414px');n.style.setProperty('--mobile-safe-bottom','34px');});
  await settle(sheet);const keyboard=await measure();
  assert(keyboard.sheet.bottom<=431&&keyboard.sheet.bottom>=429,'Composer sheet not on keyboard: '+JSON.stringify(keyboard));
  assert(keyboard.sheet.bottom-keyboard.input.bottom<=10,'Extra composer gap retained: '+JSON.stringify(keyboard));
  const drag=async(dy,reverse=0)=>{const b=await sheet.locator('.main-mobile-sheet-handle').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2+dy,{steps:8});if(reverse)await page.mouse.move(b.x+b.width/2,b.y+b.height/2+dy+reverse,{steps:8});await page.mouse.up();await settle(sheet);};
  // Keyboard is below the mouse drag region; exercise detents without moving content.
  await drag(-85);const full=await measure();assert(full.expanded==='true'&&full.sheet.height>=keyboard.sheet.height&&Math.abs(full.sheet.top-8)<1,'Up grip did not reach full available height');
  await drag(90);const collapsed=await measure();assert(collapsed.expanded==='false','Down from full dismissed instead of collapsing');
  assert(await sheet.getByRole('textbox').inputValue()==='Preserved geometry draft','Draft lost across detents');
  await drag(-90,75);assert((await measure()).expanded==='false','Reversed drag expanded');
  await drag(90);await sheet.waitFor({state:'detached'});assert(await page.locator('[inert]').count()===0,'Comments cleanup leaked');
  return {friends:observations,comments:{half,keyboard,full,collapsed},draftPreserved:true,reversedGestureCancelled:true,cleanDismissal:true};
}
