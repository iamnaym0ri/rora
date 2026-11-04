async page => {
 const results=[],errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(!['127.0.0.1','localhost'].includes(u.hostname)&&!['data:','blob:'].includes(u.protocol)){external.push(u.origin);return route.abort();}return route.continue();});
 await page.clock.install();
 const check=(value,message)=>{if(!value)throw Error(message);};
 const fresh=async(width=390,height=844)=>{await page.setViewportSize({width,height});await page.reload();await page.getByRole('button',{name:'Like Verse, 3 likes',exact:true}).first().waitFor();};
 const state=()=>page.evaluate(()=>{const f=window.libraryCountFixture;return {batches:f.batches,writes:f.writes,unexpected:f.unexpected,held:f.held.length};});
 const pulse=async()=>{await page.clock.fastForward(31000);await page.evaluate(()=>new Promise(r=>setTimeout(r,0)));};
 await fresh(); await page.evaluate(()=>{window.libraryCountFixture.hold=true;});
 await page.getByRole('button',{name:'Like Verse, 3 likes',exact:true}).first().click();
 await page.getByRole('button',{name:'Unlike Verse, 12 likes',exact:true}).first().waitFor();
 check(await page.getByRole('button',{name:'Unlike Verse, 12 likes',exact:true}).count()===2,'duplicate ACK');check((await state()).held===1,'held read');
 results.push({case:'ACK before follow-up, shared duplicate',...(await state())});
 const normal=await page.evaluate(()=>{const b=document.querySelector('.main-profile-verse-preview-btn').getBoundingClientRect(),s=document.querySelector('.main-profile-verse-actions > div').getBoundingClientRect();return b.top<s.bottom;});check(normal,'normal row changed');
 await page.evaluate(()=>{const f=window.libraryCountFixture;f.hold=false;f.held.splice(0).forEach(fn=>fn());});
 await page.getByRole('button',{name:'5 comments',exact:true}).click();
 await page.getByRole('textbox',{name:'Write a comment'}).fill('unsent library draft');
 await page.evaluate(()=>{const f=window.libraryCountFixture;f.likeCount=19;f.commentCount=9;f.batches=[];document.querySelector('.main-shell-root').scrollTop=0;});
 await pulse(); await page.getByRole('button',{name:'Unlike Verse, 19 likes',exact:true}).first().waitFor();
 check(await page.getByRole('textbox',{name:'Write a comment'}).inputValue()==='unsent library draft','draft retained');
 check(await page.getByRole('button',{name:'9 comments',exact:true}).getAttribute('aria-expanded')==='true','comments stay open');
 check((await state()).batches.every(b=>b==='7'),'offscreen excluded');
 results.push({case:'quiet refresh preserves draft/comment selection/liked; visible ID only',...(await state())});
 await page.clock.runFor(300);await page.screenshot({path:'output/playwright/sweep225-library-counts/draft-390.png'});
 await page.evaluate(()=>{const f=window.libraryCountFixture;f.fail=true;f.batches=[];});await pulse();
 check(await page.getByRole('button',{name:'Unlike Verse, 19 likes',exact:true}).count()===2,'failure counts retained');
 check(await page.getByRole('button',{name:'Retry',exact:true}).count()===0,'quiet error absent');results.push({case:'quiet failure retains totals with no Retry/error',...(await state())});
 await page.evaluate(()=>{window.libraryCountFixture.fail=false;window.libraryCountFixture.batches=[];document.querySelector('.main-shell-root').setAttribute('inert','');});await pulse();check((await state()).batches.length===0,'inert no reads');results.push({case:'inert background no polling'});
 await page.evaluate(()=>document.querySelector('.main-shell-root').removeAttribute('inert'));
 await page.evaluate(()=>{window.libraryCountFixture.batches=[];document.querySelector('#offscreen').scrollIntoView();});await pulse();check((await state()).batches.every(b=>b==='8')&&(await state()).batches.length>0,'scrolled visible only');results.push({case:'scroll changes eligible Verse ID',...(await state())});
 await fresh();await page.evaluate(()=>{window.libraryCountFixture.ack={liked:false,likeCount:0};});await page.getByRole('button',{name:'Like Verse, 3 likes',exact:true}).first().click();await page.getByRole('button',{name:'Like Verse, 0 likes',exact:true}).first().waitFor();results.push({case:'canonical zero at actual controls'});
 for(const [width,height,large] of [[360,800,true],[768,900,false],[1440,900,false]]){
  await fresh(width,height);if(large)await page.evaluate(()=>document.documentElement.style.fontSize='200%');await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>{window.libraryCountFixture.likeCount=23;window.libraryCountFixture.batches=[];});await pulse();await page.getByRole('button',{name:'Like Verse, 23 likes',exact:true}).first().waitFor();
  const geometry=await page.evaluate(()=>{const button=document.querySelector('.main-profile-verse-preview-btn'),card=button.closest('article'),actions=button.closest('.main-profile-verse-actions');const b=button.getBoundingClientRect(),c=card.getBoundingClientRect(),stats=actions.firstElementChild.getBoundingClientRect();return {right:b.right,cardRight:c.right,left:b.left,cardLeft:c.left,wrapped:b.top>=stats.bottom,scrollWidth:button.scrollWidth,clientWidth:button.clientWidth};});
  check(geometry.right<=geometry.cardRight&&geometry.left>=geometry.cardLeft&&geometry.scrollWidth<=geometry.clientWidth+1,'preview clipped '+JSON.stringify(geometry));
  results.push({case:'viewport quiet refresh and unclipped Preview',width,height,large,geometry,...(await state())});if(large)await page.clock.runFor(300);if(large)await page.screenshot({path:'output/playwright/sweep225-library-counts/large-360.png'});
 }
 await fresh();await page.evaluate(()=>{window.libraryCountFixture.hold=true;window.libraryCountFixture.likeCount=99;});await pulse();check((await state()).held===1,'one pending refresh');
 await page.evaluate(()=>{const f=window.libraryCountFixture;f.unmount();f.hold=false;f.held.splice(0).forEach(fn=>fn());f.batches=[];});await pulse();check((await state()).batches.length===0,'unmount stops reads');check(await page.locator('main').count()===0,'unmounted');results.push({case:'unmount during read stops late state and future reads',...(await state())});
 await fresh();await page.evaluate(()=>{window.libraryCountFixture.hold=true;});await page.getByRole('button',{name:'Like Verse, 3 likes',exact:true}).first().click();await page.getByRole('button',{name:'Unlike Verse, 12 likes',exact:true}).first().waitFor();
 await page.evaluate(()=>{const f=window.libraryCountFixture;f.retire();f.hold=false;f.held.splice(0).forEach(fn=>fn());f.batches=[];});await pulse();check((await state()).batches.length===0,'account retirement stops');results.push({case:'account retirement during read',...(await state())});
 check(errors.length===0&&external.length===0,JSON.stringify({errors,external}));
 return {results,errors,external,proof:'actual ProfileVerseLibrary and VerseEngagementActions, mocked HTTP and browser clock; no phone/full signed-in application proof'};
}