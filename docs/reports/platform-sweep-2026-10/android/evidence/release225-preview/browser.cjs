async page => {
 const results=[], errors=[], external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{if(new URL(route.request().url()).hostname==='127.0.0.1')return route.continue();external.push(route.request().url());return route.abort();});
 const assert=(v,m)=>{if(!v)throw Error(m);};
 const go=async(query,width=390,large=false)=>{
  await page.setViewportSize({width,height:844});
  await page.emulateMedia({reducedMotion:large?'reduce':'no-preference'});
  await page.goto('http://127.0.0.1:5195/tests/fixtures/sweep225-preview.html'+query);
  if(large)await page.evaluate(()=>document.documentElement.style.fontSize='200%');
 };
 for(const [width,large,standalone] of [[390,false,false],[360,true,false],[430,false,true],[768,false,true],[1440,false,false]]) {
  await go('?long'+(standalone?'&standalone':''),width,large);
  const show=page.getByRole('button',{name:'Show verse details',exact:true});
  if(width<1400)await show.click();
  const pencil=page.getByRole('button',{name:'Edit anonymous author'});
  await pencil.waitFor({state:'visible'}); await page.waitForTimeout(450);
  const geometry=await pencil.evaluate(b=>{
   const row=b.closest('.main-verse-preview-author'),r=row.getBoundingClientRect(),q=b.getBoundingClientRect(),c=getComputedStyle(b),col=row.querySelector(':scope > div'),t=col.getBoundingClientRect();
   return {width:q.width,height:q.height,top:q.top-r.top,right:r.right-q.right,border:c.border,background:c.backgroundColor,textRight:t.right-parseFloat(getComputedStyle(col).paddingRight),pencilLeft:q.left,overflow:row.scrollWidth>row.clientWidth+1};
  });
  assert(geometry.width===32&&geometry.height===32,'size '+JSON.stringify(geometry));
  assert(geometry.right===0&&Math.abs(geometry.top-(width<600?17:15))<1,'position '+JSON.stringify(geometry));
  assert(geometry.border.startsWith('1px solid rgb(255, 255, 255)')&&geometry.background==='rgba(0, 0, 0, 0)','border/background');
  assert(!geometry.overflow&&geometry.textRight<=geometry.pencilLeft-10,'text overlaps pencil');
  await pencil.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  assert(await pencil.evaluate(n=>getComputedStyle(n).outlineStyle)==='solid','keyboard focus');
  await pencil.click();
  const name=page.getByRole('textbox',{name:'Anonymous author name'});
  await name.waitFor();
  await page.waitForFunction(()=>document.querySelector('[aria-label="Anonymous author name"]')?.value==='Fixture Author');
  await page.locator('.main-anonymous-editor-actions').getByRole('button',{name:'Close',exact:true}).click();
  assert(await name.count()===0,'existing close action');
  assert(await page.evaluate(()=>window.fixtureReads.includes('/rora/main/verses/900010/engagement-settings')&&window.fixtureWrites===0),'editor read or unexpected mutation');
  if(width===390)await page.screenshot({path:'output/playwright/sweep225-preview/preview-phone.png'});
  results.push({case:'actual preview pencil and original editor',width,large,standalone,geometry,writes:0});
 }
 await go('?readonly');await page.getByRole('button',{name:'Show verse details',exact:true}).click();
 assert(await page.getByRole('button',{name:'Edit anonymous author'}).count()===0,'noneditable control visible');results.push({case:'noneditable projection hides pencil'});
 for(const [width,large] of [[390,false],[360,true],[1440,false]]) {
  await go('?creator',width,large);
  await page.getByRole('button',{name:'Open creator fixture'}).click();
  await page.locator('[data-testid="verse-generate"]').waitFor();
  const styles=await page.evaluate(()=>[...document.querySelectorAll('.vg-field input[placeholder],.vg-field textarea[placeholder]')].map(e=>({placeholder:getComputedStyle(e,'::placeholder').color,opacity:getComputedStyle(e,'::placeholder').opacity,text:getComputedStyle(e).color,muted:getComputedStyle(e).getPropertyValue('--vs-text-muted').trim()})));
  assert(styles.length===3&&styles.every(s=>s.placeholder==='rgba(232, 238, 250, 0.64)'&&s.opacity==='1'&&s.placeholder!==s.text),'placeholder '+JSON.stringify(styles));
  assert(await page.getByText('Assemble sends your description',{exact:false}).count()===0,'disclaimer remains');
  const assemble=page.getByRole('button',{name:'Assemble my Verse'});
  assert(await assemble.isDisabled(),'empty form enabled');
  assert(await page.getByRole('radio',{name:'Invite only Only people you invite'}).getAttribute('aria-checked')==='true','privacy default');
  await page.getByPlaceholder('The Salt Line',{exact:true}).fill('Fixture Garden');
  await page.locator('.vg-descriptionField textarea').fill('A quiet reading archive for essays about gardens, with seasonal notes and photographs of plants.');
  await page.waitForFunction(()=>!document.querySelector('.vg-assemble').disabled);
  assert(await page.getByPlaceholder('the-salt-line',{exact:true}).inputValue()==='fixture-garden','slug changed');
  assert(await page.getByRole('radio',{name:'Invite only Only people you invite'}).getAttribute('aria-checked')==='true','description affected privacy');
  if(width===390){await page.getByPlaceholder('The Salt Line',{exact:true}).fill('');await page.getByPlaceholder('the-salt-line',{exact:true}).fill('');await page.locator('.vg-descriptionField textarea').fill('');await page.getByPlaceholder('The Salt Line',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:'output/playwright/sweep225-preview/creator-phone.png'});}
  await page.keyboard.press('Escape');
  assert(await page.locator('[data-testid="verse-generate"]').count()===0,'creator close');
  await page.waitForFunction(()=>document.activeElement?.id==='fixture-open-creator');
  assert(await page.evaluate(()=>window.fixtureWrites)===0,'unexpected creator mutation');
  results.push({case:'actual creator placeholder/removal/validation/privacy/close-focus',width,large,styles,writes:0});
 }
 assert(errors.length===0,'page errors '+errors.join(';'));assert(external.length===0,'external requests '+external.join(';'));
 return {results,errors,external,physicalProof:false,proof:'actual VersePreviewPage and VerseGenerateFlow, isolated providers and read fixtures'};
}
