async page=>{
 const projection=JSON.parse(fs.readFileSync(evidence+'/server-recovery-fixture.json','utf8'));
 const assert=(ok,m)=>{if(!ok)throw Error(m);};const all=[];
 for(const mode of ['automatic','explicit-reconciled-retry']){
  await page.evaluate(()=>localStorage.removeItem('rora.recovery.v1'));await page.reload();await page.locator('.main-feed-section').waitFor();
  const log=[];let committed=mode==='automatic',posts=0,body;
  const canonical={id:'90',text:'Original',parentId:null,createdAt:'2026-10-14T00:00:00Z',author:{subaccountId:'18',displayName:'Typed Reader persona'},canManage:true,replies:[]};
  await page.route('**/verses/20/reader/works/100/discussion',r=>{log.push({method:r.request().method(),kind:'typed'});if(r.request().method()==='POST'){posts++;body=r.request().postDataJSON();return r.abort('failed');}return r.fulfill({json:{threads:posts&&committed?[canonical]:[],nextCursor:null,capabilities:{canComment:true,canReply:true}}});});
  await page.route('**/rora/main/actions/main_comment/*',r=>{log.push({method:'GET',kind:'status'});return committed?r.fulfill({json:projection.response}):r.fulfill({status:404,json:{code:'operation_not_found'}});});
  const opener=page.locator('.main-recipe-card.is-reader').first().getByRole('button',{name:/open discussion/});const before=await opener.getAttribute('aria-label');await opener.click();const sheet=page.locator('.main-comments-sheet');const input=sheet.getByRole('textbox');await input.fill('Original');await sheet.getByRole('button',{name:'Send discussion entry'}).click();await input.fill('Newer legitimate draft');
  if(mode==='explicit-reconciled-retry'){await sheet.getByRole('button',{name:'Tap to retry sending'}).waitFor();committed=true;await sheet.getByRole('button',{name:'Tap to retry sending'}).click();}
  await sheet.getByText('Typed Reader persona',{exact:true}).waitFor();await sheet.locator('.main-pending-comment').waitFor({state:'detached'});
  const after=await opener.getAttribute('aria-label');const journal=await page.evaluate(()=>JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.filter(r=>r.type==='action'));
  assert(posts===1,'Reconciled retry POST duplicate');assert(await sheet.getByText('Original',{exact:true}).count()===1,'Duplicate rendered acknowledgment');assert(journal.length===0,'Matched journal retained');assert(await input.inputValue()==='Newer legitimate draft','Newer draft lost');assert(before===after,'Recovery count incremented twice');
  all.push({mode,posts,log,pairedOperationId:body.operationId,canonicalRows:1,actionRows:journal.length,before,after,newerDraftPreserved:true,nativePersonaRefreshed:true});await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});await page.unroute('**/verses/20/reader/works/100/discussion');await page.unroute('**/rora/main/actions/main_comment/*');
 }
 return {source:projection.source,client:'b0db2dc52b442981a767d97688109616a813fa5e',transport:'Actual S2 serialized operation result from isolated service/DB/auth fixture; typed refresh transport mocked',all};
}