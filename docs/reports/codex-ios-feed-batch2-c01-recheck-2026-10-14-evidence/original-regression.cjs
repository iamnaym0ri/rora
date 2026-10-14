async page => {
const observations=[];
for(const mode of ['uncertain-then-committed','definite-refusal']) {
 await page.evaluate(()=>localStorage.removeItem('rora.recovery.v1'));await page.reload();await page.locator('.main-feed-section').waitFor();
 let posts=0,status=0,resolve=false,body;const canonical={id:'resolved-comment',text:'Original cancelled payload',parentId:null,createdAt:'2026-10-14T00:00:00Z',author:{displayName:'Resolved Verse persona'},replies:[]};
 await page.route('**/verses/20/reader/works/reader-1/discussion',r=>{if(r.request().method()==='GET')return r.fulfill({json:{threads:resolve&&mode==='uncertain-then-committed'?[canonical]:[],capabilities:{canComment:true,canReply:true}}});posts++;body=r.request().postDataJSON();return mode==='definite-refusal'?r.fulfill({status:403,json:{code:'discussion_forbidden',message:'Access ended'}}):r.abort('failed');});
 await page.route('**/rora/main/actions/main_comment/*',r=>{status++;return resolve?r.fulfill({json:{state:'committed',committed:true,result:{interaction:{...canonical,postId:'reader-1'}}}}):r.fulfill({status:404,json:{code:'operation_not_found'}});});
 const opener=page.locator('.main-recipe-card.is-reader').first().getByRole('button',{name:/open discussion/});await opener.click();const sheet=page.locator('.main-comments-sheet');await sheet.getByRole('textbox').fill(canonical.text);await sheet.getByRole('button',{name:'Send discussion entry'}).click();
 await sheet.getByRole('button',{name:'Cancel',exact:true}).waitFor();const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.find(r=>r.type==='action').value);
 await sheet.getByRole('button',{name:'Cancel',exact:true}).click();if(mode==='uncertain-then-committed')await sheet.getByText('Further attempts cancelled. This may already have been sent.',{exact:true}).last().waitFor();else await sheet.locator('.main-pending-comment').waitFor({state:'detached'});
 const statusAtCancel=status;resolve=true;await page.reload();await page.locator('.main-feed-section').waitFor();await opener.click();
 await sheet.getByRole('textbox').waitFor();
 await page.waitForTimeout(2200);await sheet.getByRole('textbox').fill('A later legitimate comment');
 const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.find(r=>r.type==='action')?.value);
 const result={mode,posts,statusBeforeCancel:statusAtCancel,statusAfterCancel:status-statusAtCancel,canonicalVisible:await sheet.getByText('Resolved Verse persona',{exact:true}).count(),originalTextCopies:await sheet.getByText(canonical.text,{exact:true}).count(),sendEnabled:await sheet.getByRole('button',{name:'Send discussion entry'}).isEnabled(),retryControls:await sheet.getByRole('button',{name:/retry|check outcome/i}).count(),journalRetained:!!after,originalIDRetained:after?.id===before.id,exactPayloadRetained:JSON.stringify(after?.snapshot)===JSON.stringify(before.snapshot),journalState:after?.state};observations.push(result);
 await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});await page.unroute('**/verses/20/reader/works/reader-1/discussion');await page.unroute('**/rora/main/actions/main_comment/*');
}
fs.writeFileSync(evidence+'/original-regression-observations.json',JSON.stringify(observations,null,2)+'\n');
if(observations.some(x=>!x.sendEnabled||x.originalTextCopies>1))throw Error('Resolved Cancel must release slot without resending or duplicate row: '+JSON.stringify(observations));
return observations;
}