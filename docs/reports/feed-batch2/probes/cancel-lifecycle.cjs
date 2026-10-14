async page => {
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  page.setDefaultTimeout(8000);page.setDefaultNavigationTimeout(12000);
  const observations=[];
  for(const mode of ['closed-resource','session-reset']) {
    await page.evaluate(()=>localStorage.removeItem('rora.recovery.v1'));await page.reload();await page.locator('.main-feed-section').waitFor();
    let lookup,hold=false,posts=0,reads=0,committed=false;
    const canonical={id:'late-original',text:'Original held comment',parentId:null,createdAt:'2026-10-14T00:00:00Z',author:{displayName:'Original Verse persona'},replies:[]};
    await page.route('**/verses/20/reader/works/reader-1/discussion',r=>{
      if(r.request().method()==='GET')return r.fulfill({json:{threads:committed?[canonical]:[],capabilities:{canComment:true,canReply:true}}});
      posts++;return r.abort('failed');
    });
    await page.route('**/rora/main/actions/main_comment/*',r=>{
      reads++;
      if(hold&&!committed){lookup=r;return;}
      return committed?r.fulfill({json:{state:'committed',committed:true,result:{interaction:{...canonical,postId:'reader-1'}}}}):r.fulfill({status:404,json:{code:'operation_not_found'}});
    });
    const opener=page.locator('.main-recipe-card.is-reader').first().getByRole('button',{name:/open discussion/});
    const sheet=page.locator('.main-comments-sheet');await opener.click();await sheet.getByRole('textbox').fill(canonical.text);await sheet.getByRole('button',{name:'Send discussion entry'}).click();await sheet.getByRole('button',{name:'Cancel',exact:true}).waitFor();
    hold=true;await sheet.getByRole('button',{name:'Cancel',exact:true}).click();
    for(let i=0;i<30&&!lookup;i++)await page.waitForTimeout(50);
    assert(lookup,'Stopped receipt read did not start');
    await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});
    if(mode==='session-reset')await page.evaluate(async()=>{const {nativeSessionBoundary}=await import('/src/platform/sessionBoundary.js');nativeSessionBoundary.reset(2);});
    else {
      await page.locator('.main-media-tile').first().getByRole('button',{name:'1 comment',exact:true}).click();await sheet.getByRole('textbox').fill('Other resource draft');
    }
    committed=true;await lookup.fulfill({json:{state:'committed',committed:true,result:{interaction:{...canonical,postId:'reader-1'}}}}).catch(()=>{});
    // Observe beyond both bounded timer slots; late read cannot reopen a sheet,
    // clear another resource's draft, or run a stale continuation.
    await page.waitForTimeout(1600);
    assert(posts===1&&reads===3,'Late callback started extra reads or resend');
    if(mode==='session-reset') {
      assert(await sheet.count()===0,'Late session result reopened the sheet');
      const rows=await page.evaluate(()=>JSON.parse(localStorage.getItem('rora.recovery.v1')||'{"rows":[]}').rows);
      assert(!rows.some(r=>r.account==='2'&&r.type==='action'),'Old operation crossed into new account');
    } else {
      assert(await sheet.getByRole('textbox').inputValue()==='Other resource draft','Late result changed other draft');
      assert(await sheet.getByText(canonical.text,{exact:true}).count()===0,'Late result crossed resource');
      await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});await opener.click();
      await sheet.getByText('Original Verse persona',{exact:true}).waitFor();await sheet.locator('.main-pending-comment').waitFor({state:'detached'});
      assert(await sheet.getByText(canonical.text,{exact:true}).count()===1,'Original resource did not resolve on revisit');
      assert(posts===1,'Revisit resent stopped operation');
      await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});
    }
    observations.push({mode,posts,staleContinuationBlocked:true,resourceAndSessionIsolation:true});
    await page.unroute('**/verses/20/reader/works/reader-1/discussion');await page.unroute('**/rora/main/actions/main_comment/*');
  }
  return observations;
}
