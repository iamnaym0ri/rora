async page => {
 const results=[],errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{if(!route.request().url().startsWith('http://127.0.0.1:5225/')&&!route.request().url().startsWith('data:')){external.push(route.request().url());return route.abort();}return route.continue();});
 const check=(name,ok,detail)=>{results.push({name,pass:!!ok,detail});if(!ok)throw Error(name+': '+JSON.stringify(detail));};
 const open=async(surface,base=false)=>{await page.goto('http://127.0.0.1:5225/tests/fixtures/sweep225-tracker.html?surface='+surface+(base?'&base=1':''));await page.waitForFunction(()=>!!window.trackerFixture);if(['phone','card','overlay'].includes(surface))await page.getByText(/Shapes 7/).first().waitFor();};
 const refresh=()=>page.getByRole('button',{name:/^Refresh( tracker| signals)?$/i}).first().click();
 const text=()=>page.locator('body').innerText();
 try {
 for(const surface of ['phone','card','overlay']){
  await open(surface);await page.evaluate(()=>{trackerFixture.empty=true;});await refresh();await page.getByText(/snapshot is not available yet/).first().waitFor();
  check(surface+' empty retains view without success',(await text()).includes('Shapes 7')&&!(await text()).includes('Tracker refreshed.'));
  await page.evaluate(()=>{trackerFixture.empty=false;trackerFixture.stale=true;trackerFixture.source='refresh_failed_fallback';trackerFixture.revision=6;});await refresh();await page.getByText(/latest signals could not be refreshed/).first().waitFor();
  check(surface+' stale does not rewind',(await text()).includes('Shapes 7')&&!(await text()).includes('Shapes 6'));
  await page.evaluate(()=>{trackerFixture.stale=false;trackerFixture.source='superseded';trackerFixture.revision=8;});await refresh();await page.getByText(/Shapes 8/).first().waitFor();
  check(surface+' committed winner updates context',await page.evaluate(()=>trackerFixture.patches.at(-1)?.acc_settings.aesthetic_tracker.revision===8));
  await page.evaluate(()=>{trackerFixture.fail=500;});await refresh();await page.getByText(/Could not refresh tracker/).first().waitFor();
  check(surface+' network failure retains view',(await text()).includes('Shapes 8'));
  await page.evaluate(()=>{trackerFixture.fail=403;});await refresh();await page.getByText(/tracker could not load/i).first().waitFor();
  check(surface+' denied clears view',!(await text()).includes('Shapes 8'));
  check(surface+' drafts and request coordinates',await page.getByRole('textbox',{name:'Preserved draft'}).inputValue()==='keep this draft'&&await page.evaluate(()=>trackerFixture.calls.every(c=>c.params?.verseId===81||JSON.parse(c.body).verseId===81)));
  await open(surface);await page.evaluate(()=>{trackerFixture.hold=true;trackerFixture.revision=9;});await refresh();
  await page.waitForFunction(()=>trackerFixture.held.length===1);
  await page.evaluate(()=>{trackerFixture.fail=500;trackerFixture.account(900002);});await page.getByText(/tracker could not load/i).first().waitFor();
  await page.evaluate(()=>{trackerFixture.held.forEach(fn=>fn());});
  check(surface+' scope change clears previous and ignores late reply',!(await text()).includes('Shapes 7')&&!(await text()).includes('Shapes 9'));
  check(surface+' no unexpected HTTP',await page.evaluate(()=>trackerFixture.unexpected.length===0));
 }
 for(const surface of ['rail','discover','empty','sheet']){
  await open(surface);const label=surface==='rail'?/new chatroom/i:surface==='discover'?/^Create room$/:surface==='empty'?/new room/i:/^Create room$/;
  check(surface+' disabled creation hidden',await page.getByRole('button',{name:label}).count()===0);
  if(['rail','discover'].includes(surface))check(surface+' existing room retained',surface==='rail'?await page.getByTitle('Kept room',{exact:true}).count()===1:(await text()).includes('Kept room'));
  await page.evaluate(()=>{trackerFixture.cap(true);});await page.getByRole('button',{name:label}).waitFor();
  check(surface+' allowed owner control returns',true);
  await page.evaluate(()=>{trackerFixture.cap(false);});await page.getByRole('button',{name:label}).waitFor({state:'hidden'});
  check(surface+' revocation removes control',true);
 }
 // Original component reproductions on the exact supplied base.
 await open('phone',true);await page.evaluate(()=>{trackerFixture.empty=true;});await refresh();await page.getByText('Tracker refreshed.',{exact:true}).waitFor();
 check('BASE phone empty falsely announces success',!(await text()).includes('Shapes 7'));
 await open('phone',true);await page.evaluate(()=>{trackerFixture.fail=403;});await refresh();await page.getByText(/last snapshot is still here/).waitFor();
 check('BASE phone denied retains old snapshot',(await text()).includes('Shapes 7'));
 await open('rail',true);check('BASE rail ignores explicit false',await page.getByRole('button',{name:/new chatroom/i}).count()===1);
 check('page errors',errors.length===0,errors);check('external requests',external.length===0,external);
 } catch(error) {results.push({name:'runner',pass:false,error:error.message,url:page.url()});}
 return {results,errors,external,proof:'isolated actual consumers, mocked HTTP; no live writes or physical proof'};
}
