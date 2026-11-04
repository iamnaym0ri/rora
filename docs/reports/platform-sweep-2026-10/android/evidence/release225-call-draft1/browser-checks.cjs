async page => {
  const errors = [], external = [], checks = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1:5225/') && !r.url().startsWith('data:')) external.push(r.url()); });
  const check = (name, ok) => { checks.push({name,ok}); if (!ok) throw Error(name); };
  const dir = 'docs/reports/platform-sweep-2026-10/android/evidence/release225-call-draft1/';
  await page.goto('http://127.0.0.1:5225/call-ui-preview.html?draft=grid-fix');
  await page.setViewportSize({width:390,height:844});
  const scenarios = async (count, cameras) => {
    if (!await page.getByRole('button',{name:'Hide panel',exact:true}).isVisible()) await page.getByRole('button',{name:'Preview scenarios'}).click();
    await page.getByRole('button',{name:`${count} ${count===1?'person':'people'}`,exact:true}).click();
    await page.getByRole('button',{name:`${cameras} cameras`,exact:true}).click();
    await page.getByRole('button',{name:'Hide panel',exact:true}).click();
  };
  for (const [count,cameras,mode] of [[1,0,'voice'],[2,0,'voice'],[4,0,'voice'],[2,1,'background'],[2,2,'background'],[4,1,'background'],[4,4,'grid']]) {
    await scenarios(count,cameras);
    check(`${count} people/${cameras} cameras`,await page.locator('.call-scene').getAttribute('data-call-mode')===mode);
    await page.screenshot({path:dir+`browser-${count}-${cameras}.png`});
  }
  check('both top-row grid full controls clear heading',await page.locator('.call-grid-cell').evaluateAll(cells=>cells.slice(0,2).every(cell=>{const b=cell.querySelector('.call-full'),r=b.getBoundingClientRect(),h=document.querySelector('.call-heading').getBoundingClientRect();return r.top>=h.bottom&&r.top>=90&&r.width>=48&&r.height>=48&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})));
  await scenarios(2,2);
  await page.locator('.call-orb').dblclick();
  check('double tap two camera feeds splits',await page.locator('.call-scene').getAttribute('data-call-mode')==='split');
  await page.screenshot({path:dir+'browser-split.png'});
  await page.getByRole('button',{name:'Show Blair full screen',exact:true}).click();
  check('full button selects background',await page.locator('.call-background .call-video-name').textContent()==='Blair');
  await scenarios(4,1);
  await page.locator('.call-orb').first().dblclick();
  check('stack double tap restores voice',await page.locator('.call-scene').getAttribute('data-call-mode')==='voice');
  await page.getByRole('button',{name:'Casey, speaking',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.call-scene').dataset.callMode==='background');
  check('single picture promotes person',await page.locator('.call-background .call-video-name').textContent()==='Casey');
  await scenarios(2,0);
  const orb=page.locator('.call-orb').first(), before=await orb.boundingBox();
  await page.mouse.move(before.x+before.width/2,before.y+before.height/2);await page.mouse.down();await page.mouse.move(320,210,{steps:12});
  const during=await orb.boundingBox();check('drag follows pointer',during.y<before.y-80);await page.mouse.up();
  await page.waitForFunction(()=>{const a=document.querySelectorAll('.call-orb');const r=[...a].map(x=>x.getBoundingClientRect());return Math.abs((r[0].x+r[1].x+r[0].width)/2-195)<1&&Math.abs(r[0].y-r[1].y)<1;});
  check('spring settles at touching centre',true);
  await page.getByRole('button',{name:'Deafen',exact:true}).click();
  check('deafen disables unmute',await page.getByRole('button',{name:'Unmute microphone',exact:true}).isDisabled());
  await page.getByRole('button',{name:'Undeafen',exact:true}).click();
  check('undeafen stays muted',await page.getByRole('button',{name:'Unmute microphone',exact:true}).isEnabled());
  check('48px island targets',await page.locator('.call-island button').evaluateAll(nodes=>nodes.every(n=>{const r=n.getBoundingClientRect();return r.width>=48&&r.height>=48;})));
  await page.emulateMedia({reducedMotion:'reduce'});await scenarios(4,0);
  check('reduced motion no transition',await page.locator('.call-orb').first().evaluate(n=>getComputedStyle(n).transitionDuration==='0s'));
  await page.setViewportSize({width:360,height:740});
  check('narrow viewport no overflow',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:768,height:1024});
  check('tablet no overflow',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  check('no page errors',errors.length===0);check('no external requests',external.length===0);
  return {checks,errors,external};
}
