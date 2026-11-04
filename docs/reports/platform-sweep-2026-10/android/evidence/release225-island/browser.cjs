async page => {
  const results=[], errors=[], external=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.hostname==='127.0.0.1'||u.protocol==='data:') return route.continue();
    external.push(u.origin); return route.abort();
  });
  await page.clock.install();
  const check=(condition,label)=>{if(!condition)throw Error(label);};
  const banner=()=>page.locator('.main-dm-island');
  const boot=async(width=390,height=844)=>{
    await page.setViewportSize({width,height});
    await page.goto('http://127.0.0.1:5198/tests/fixtures/sweep225-island.html');
    await page.getByRole('button',{name:'Open fixture Main'}).click();
    await page.waitForFunction(()=>window.islandFixture.requests.length>=2);
  };
  const incoming=async(id='m1',opts={})=>{
    await page.clock.fastForward(8500);
    await page.evaluate(([id,opts])=>window.islandFixture.arrive(id,opts),[id,opts]);
    await page.clock.fastForward(90000);
    await page.waitForTimeout(80);
  };
  await boot();
  await page.getByRole('textbox',{name:'Fixture editor'}).fill('Preserve editor');
  await incoming(); await banner().waitFor();
  check(await page.getByRole('textbox').evaluate(e=>e===document.activeElement),'arrival stole focus');
  check((await banner().innerText()).includes('A fixture message'),'text preview');
  const sizes=await banner().evaluate(e=>({box:e.getBoundingClientRect().toJSON(),buttons:[...e.querySelectorAll('button')].map(b=>({w:b.offsetWidth,h:b.offsetHeight})),image:e.querySelector('img')?.complete}));
  check(sizes.buttons.every(b=>b.w>=48&&b.h>=48),'48px controls');
  await page.screenshot({path:'output/playwright/sweep225-island/phone.png'});
  await page.getByRole('button',{name:'Open message from Fixture Sender'}).click();
  check(new URL(page.url()).pathname==='/main/messages' && new URL(page.url()).searchParams.get('threadId')==='t1','direct route');
  check(await banner().count()===0,'tap dismiss');results.push({case:'text/avatar/focus/48px/direct URL',sizes});

  await boot(); await page.evaluate(()=>window.islandFixture.active('t1')); await incoming();
  check(await banner().count()===0,'active thread suppressed');
  await incoming('m2',{threadId:'t2'});await banner().waitFor();
  await page.evaluate(()=>window.islandFixture.active('t2'));check(await banner().count()===0,'open active clears');
  await page.evaluate(()=>window.islandFixture.active(null));await page.clock.fastForward(90000);check(await banner().count()===0,'no replay after back');
  results.push({case:'same DM suppressed; other DM shows; active claim clears; Back no replay'});

  await boot(); await incoming('verse',{kind:'verse_dm'});check(await banner().count()===0,'Verse forbidden');
  await incoming('look',{kind:'lookInto'});check(await banner().count()===0,'Look forbidden');
  await page.evaluate(()=>window.islandFixture.enabled=false); await incoming('muted');check(await banner().count()===0,'muted forbidden');
  await page.evaluate(()=>{window.islandFixture.enabled=true;window.islandFixture.relation='restrict';});
  await incoming('restricted');check(await banner().count()===0,'restricted forbidden');
  results.push({case:'Verse/Look Into/muted/restricted negative controls'});

  await boot(); await incoming('photo',{body:'[attachment]',media:'image/png'});await banner().waitFor();
  check((await banner().innerText()).includes('Sent a photo'),'photo type');
  await incoming('post',{body:'private snapshot must not show',shared:{contentType:'verse_post',text:'hidden'}});await banner().waitFor();
  check((await banner().innerText()).includes('Shared a post')&&!(await banner().innerText()).includes('private'),'post type safe');
  results.push({case:'media and shared post type without shared snapshot leakage'});

  await boot(); await incoming();await banner().waitFor();
  await page.getByRole('button',{name:'Dismiss message notification'}).focus();
  await page.mouse.move(2,800);await page.clock.fastForward(15000);check(await banner().count()===1,'keyboard focus pause after pointer leave');
  await page.getByRole('button',{name:'Dismiss message notification'}).click();check(await banner().count()===0,'manual close');
  results.push({case:'keyboard pause independent of pointer hover; Close'});

  await boot();await incoming();await banner().waitFor();await page.mouse.move(2,800);
  await page.clock.fastForward(8100);check(await banner().count()===0,'expiry');
  results.push({case:'automatic expiry'});

  await boot();await incoming();await banner().waitFor();
  await page.evaluate(()=>window.islandFixture.modal(true)); await page.getByRole('dialog').waitFor();check(await banner().count()===0,'modal clears');
  await incoming('during-modal');check(await banner().count()===0,'modal suppress');
  await page.getByRole('button',{name:'Close fixture modal'}).click();await page.waitForTimeout(100);check(await banner().count()===0,'modal close no replay');
  await incoming('after-modal');await banner().waitFor();results.push({case:'modal isolation and silent resume'});

  await boot();await page.evaluate(()=>window.islandFixture.hold=true);await page.clock.fastForward(90000);
  await page.waitForFunction(()=>window.islandFixture.pending);await page.evaluate(()=>window.islandFixture.unmount());
  check(await page.evaluate(()=>window.islandFixture.pending.signal.aborted),'unmount abort');
  await page.evaluate(()=>{window.islandFixture.arrive();window.islandFixture.pending.resolve({data:{threads:window.islandFixture.rows}});});
  await page.waitForTimeout(100);check(await banner().count()===0,'unmount late');results.push({case:'unmount abort and late answer ignored'});

  await boot();await incoming();await banner().waitFor();await page.evaluate(()=>window.islandFixture.reset());check(await banner().count()===0,'boundary reset');
  results.push({case:'session boundary clears preview'});
  await boot();await incoming('before-public');await banner().waitFor();await page.evaluate(()=>window.islandFixture.route('/login'));const count=await page.evaluate(()=>window.islandFixture.requests.length);
  await incoming();check(await banner().count()===0,'public route');check(await page.evaluate(()=>window.islandFixture.requests.length)===count,'public route no polling');
  await page.evaluate(()=>window.islandFixture.route('/main/feed'));await page.waitForTimeout(100);check(await banner().count()===0,'public roundtrip stale preview');
  results.push({case:'public route teardown, no reads, silent return'});

  for(const [width,height,large] of [[360,780,true],[768,1024,false],[1440,900,false]]) {
    await boot(width,height);if(large)await page.evaluate(()=>document.documentElement.style.fontSize='200%');
    await page.emulateMedia({reducedMotion:'reduce'});await incoming('large',{body:'A long fixture message with wrapping and a longwordwithoutspacesforoverflowtesting1234567890123456789'});await banner().waitFor();
    const geometry=await banner().evaluate(e=>({left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right,animation:getComputedStyle(e).animationName,buttons:[...e.querySelectorAll('button')].map(b=>({w:b.offsetWidth,h:b.offsetHeight}))}));
    check(geometry.left>=0&&geometry.right<=width&&geometry.buttons.every(b=>b.w>=48&&b.h>=48),'responsive controls');check(geometry.animation==='none','reduced motion');
    await page.screenshot({path:`output/playwright/sweep225-island/width-${width}.png`});results.push({case:`viewport ${width}, large=${large}`,geometry});
  }
  check(errors.length===0,'page errors '+JSON.stringify(errors));check(external.length===0,'external requests '+JSON.stringify(external));
  check(await page.evaluate(()=>window.islandFixture.writes)===0,'fixture writes');
  return {proof:'actual MainDmIsland + account/active store; mocked HTTP; route stub, not full MessagesSection or phone',results,errors,external};
}
