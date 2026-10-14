async page => {
  // Extends iMac 273eb62d cancel-resolution.cjs through later canonical
  // resolution and a distinct, explicit subsequent isolated submission.
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  page.setDefaultTimeout(8000);page.setDefaultNavigationTimeout(12000);
  const observations=[];
  const journal=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('rora.recovery.v1')||'{"rows":[]}').rows.find(r=>r.type==='action')?.value);
  const endpoint='**/verses/20/reader/works/reader-1/discussion';
  const statusEndpoint='**/rora/main/actions/main_comment/*';
  const sheet=page.locator('.main-comments-sheet');
  const open=async()=>{await page.locator('.main-recipe-card.is-reader').first().getByRole('button',{name:/open discussion/}).click();await sheet.getByText('Existing root',{exact:true}).waitFor();};
  const reopen=async()=>{await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});await open();};
  const bounded=async(log,start)=>{await page.waitForFunction(()=>document.querySelector('.main-pending-comment')?.getAttribute('aria-busy')==='false');await page.waitForTimeout(1600);assert(log.filter(x=>x.method==='GET').length-start===2,'Expected exactly two bounded status reads: '+JSON.stringify(log));};
  for(const mode of ['uncertain-root','uncertain-reply','definite-root','definite-reply','access-loss','expired','wrong-work','wrong-parent','wrong-text']) {
    await page.evaluate(()=>localStorage.removeItem('rora.recovery.v1'));await page.reload();await page.locator('.main-feed-section').waitFor();
    const definite=mode.startsWith('definite'),reply=mode.endsWith('reply');
    let resolution='missing',firstId,firstBody,canComment=true;
    const log=[],saved=[];
    const root={id:'root-1',text:'Existing root',createdAt:'2026-10-13T00:00:00Z',author:{displayName:'Root persona'},replies:[]};
    const canonical={id:'resolved-comment',text:'Original cancelled payload',parentId:reply?root.id:null,createdAt:'2026-10-14T00:00:00Z',author:{displayName:'Resolved Verse persona'},replies:[]};
    await page.route(endpoint,r=>{
      if(r.request().method()==='GET') {
        const comments=[...(resolution==='committed'&&!definite?[canonical]:[]),...saved];
        const roots=[{...root,replies:comments.filter(x=>x.parentId===root.id)},...comments.filter(x=>!x.parentId)];
        return r.fulfill({json:{threads:roots,capabilities:{canComment,canReply:canComment}}});
      }
      const body=r.request().postDataJSON(),id=r.request().headers()['idempotency-key'];log.push({method:'POST',body,id});
      if(!firstId){firstId=id;firstBody=body;return definite?r.fulfill({status:403,json:{code:'discussion_forbidden',message:'Access ended'}}):r.abort('failed');}
      assert(id!==firstId,'Stopped operation was resent');
      const next={id:'legitimate-next',text:body.text,parentId:body.parentId||null,createdAt:'2026-10-14T00:01:00Z',author:{displayName:'Current Verse persona'},replies:[]};saved.push(next);
      return r.fulfill({status:201,json:{comment:next}});
    });
    await page.route(statusEndpoint,r=>{
      const id=r.request().url().split('/').at(-1);log.push({method:'GET',id,resolution});
      assert(id===firstId,'Resolution looked up a different operation');
      if(resolution==='missing')return r.fulfill({status:404,json:{code:'operation_not_found'}});
      if(resolution==='access-loss')return r.fulfill({status:403,json:{code:'discussion_forbidden'}});
      if(resolution==='expired')return r.fulfill({status:410,json:{code:'operation_expired'}});
      const interaction={...canonical,postId:resolution==='wrong-work'?'different-work':'reader-1',
        parentId:resolution==='wrong-parent'?'different-root':canonical.parentId,text:resolution==='wrong-text'?'Different text':canonical.text};
      return r.fulfill({json:{state:'committed',committed:true,result:{interaction}}});
    });
    await open();if(reply)await sheet.getByRole('button',{name:'Reply',exact:true}).click();
    await sheet.getByRole('textbox').fill(canonical.text);await sheet.getByRole('button',{name:'Send discussion entry'}).click();
    await sheet.getByRole('button',{name:'Cancel',exact:true}).waitFor();
    const before=await journal();assert(before?.state===(definite?'failed':'unknown'),'Unexpected initial journal state');
    const later='A later legitimate comment';await sheet.getByRole('textbox').fill(later);
    const readsBefore=log.filter(x=>x.method==='GET').length;
    await sheet.getByRole('button',{name:'Cancel',exact:true}).click();
    if(definite) {
      await sheet.locator('.main-pending-comment').waitFor({state:'detached'});
      assert(!await journal(),'Definite noncommit remained reserved');
      assert(log.filter(x=>x.method==='GET').length===readsBefore,'Definite refusal unnecessarily queried status');
      canComment=false;await reopen();assert(!await sheet.getByRole('button',{name:'Send discussion entry'}).isEnabled(),'Release bypassed current capability');
      canComment=true;resolution='committed';
    } else {
      await sheet.getByText('Further attempts cancelled. This may already have been sent.',{exact:true}).last().waitFor();
      // No result yet: this local stop alone must not release or silently POST.
      await bounded(log,readsBefore);
      const stopped=await journal();assert(stopped?.stopped&&stopped.id===before.id&&JSON.stringify(stopped.snapshot)===JSON.stringify(before.snapshot),'Stop changed or erased evidence');
      assert(!await sheet.getByRole('button',{name:'Send discussion entry'}).isEnabled(),'Uncertainty released slot');
      resolution=mode.startsWith('uncertain')?'committed':mode;
    }
    await page.reload();await page.locator('.main-feed-section').waitFor();const readsAtReload=log.filter(x=>x.method==='GET').length;await open();
    if(!definite&&!mode.startsWith('uncertain')) {
      await bounded(log,readsAtReload);
      const retained=await journal();assert(retained?.stopped&&retained.id===before.id&&JSON.stringify(retained.snapshot)===JSON.stringify(before.snapshot),'Access/expiry/mismatch lost evidence');
      assert(!await sheet.getByRole('button',{name:'Send discussion entry'}).isEnabled(),'Access/expiry/mismatch released slot');
      assert(await sheet.getByRole('button',{name:/retry|check outcome/i}).count()===0,'Technical retry control returned after stop');
      // Still-open recovery is bounded. A later visit may safely re-read.
      resolution='committed';await reopen();
    }
    await sheet.locator('.main-pending-comment').waitFor({state:'detached'});
    if(!definite)await sheet.getByText('Resolved Verse persona',{exact:true}).waitFor();
    assert(!await journal(),'Matched resolution did not release journal');
    assert(await sheet.getByText(canonical.text,{exact:true}).count()===(definite?0:1),'Canonical/grey duplicate survived');
    assert(await sheet.getByRole('textbox').inputValue()===later,'Later draft was cleared');
    assert((await sheet.locator('.main-comments-replying').count()>0)===reply,'Later draft lost its reply identity');
    assert(await sheet.getByRole('button',{name:'Send discussion entry'}).isEnabled(),'Resolved slot still blocks Send');
    assert(log.filter(x=>x.method==='POST').length===1,'Cancel/reload/resolution resent submission');
    await sheet.getByRole('button',{name:'Send discussion entry'}).click();await sheet.locator('.main-comments-threads').getByText(later,{exact:true}).waitFor();await sheet.locator('.main-pending-comment').waitFor({state:'detached'});
    const posts=log.filter(x=>x.method==='POST');
    assert(posts.length===2&&posts[1].id!==firstId&&posts[1].body.operationId===posts[1].id,'Subsequent legitimate submission identity incorrect');
    assert(posts[1].body.text===later&&(posts[1].body.parentId||null)===(reply?root.id:null),'Subsequent payload lost text/reply');
    assert(posts[0].body.operationId===firstId&&JSON.stringify(posts[0].body)===JSON.stringify(firstBody),'Original body/ID changed');
    assert(await sheet.getByText(later,{exact:true}).count()===1,'Subsequent submission duplicated');
    assert(!await journal(),'Subsequent acknowledgment left journal');
    await page.reload();await page.locator('.main-feed-section').waitFor();await open();
    assert(await sheet.getByText(later,{exact:true}).count()===1&&log.filter(x=>x.method==='POST').length===2,'Restart resurrected or resent resolved intent');
    assert(!await journal(),'Resolved journal resurrected after reload');
    observations.push({mode,posts:2,originalPosts:1,reads:log.filter(x=>x.method==='GET').length,canonicalCopies:definite?0:1,laterDraftAndReplyPreserved:true,subsequentDistinctSubmission:true,resolvedJournalAbsentAfterReload:true,noCancelEndpoint:true});
    await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});await page.unroute(endpoint);await page.unroute(statusEndpoint);
  }
  return observations;
}
