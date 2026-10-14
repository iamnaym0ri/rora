async page => {
  const assert=(ok,m)=>{if(!ok)throw Error(m);};
  const evidence=[];
  for(const [index,mode] of ['automatic','explicit-retry'].entries()) {
    const workId=`reader-${index+1}`,log=[];let body,canonical,visible=mode==='automatic';
    await page.route(`**/verses/20/reader/works/${workId}/discussion`,r=>{
      if(r.request().method()==='GET'){log.push('typed-read');return r.fulfill({json:{threads:canonical?[canonical]:[],capabilities:{canComment:true,canReply:true}}});}
      body=r.request().postDataJSON();log.push('POST');canonical={id:`canonical-${mode}`,text:body.text,parentId:null,createdAt:new Date().toISOString(),author:{displayName:'Refreshed Verse persona',avatar:{src:'/brand/default-avatar.png'}},canManage:true,replies:[]};return r.abort('failed');
    });
    await page.route('**/rora/main/actions/main_comment/*',r=>{
      log.push('status');return visible?r.fulfill({json:{state:'committed',committed:true,result:{interaction:{...canonical,author:null,user:{username:'MAIN MUST NOT LEAK'},postId:workId}}}}):r.fulfill({status:404,json:{code:'operation_not_found'}});
    });
    await page.locator('.main-recipe-card.is-reader').nth(index).getByRole('button',{name:/open discussion/}).click();
    const sheet=page.locator('.main-comments-sheet');await sheet.getByRole('textbox').fill(`S2 ${mode} body`);await sheet.getByRole('button',{name:'Send discussion entry'}).click();
    if(mode==='explicit-retry'){await sheet.getByRole('button',{name:'Tap to retry sending'}).waitFor();visible=true;await sheet.getByRole('button',{name:'Tap to retry sending'}).click();}
    await sheet.getByText('Refreshed Verse persona',{exact:true}).waitFor();await sheet.locator('.main-pending-comment').waitFor({state:'detached'});
    assert(await sheet.getByText(body.text,{exact:true}).count()===1,'Recovery duplicated canonical row');
    assert(log.filter(x=>x==='POST').length===1,'Committed retry issued another POST');
    assert(log.at(-1)==='typed-read','Recovered native persona did not refresh');
    assert(!(await sheet.innerText()).includes('MAIN MUST NOT LEAK'),'Recovered Main identity leaked');
    assert(await page.evaluate(()=>!JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.some(r=>r.type==='action')),'Matched recovery journal not cleared');
    evidence.push({mode,workId,log,canonicalId:canonical.id,bodyOperationId:body.operationId,oneRow:true,nativePersonaRefreshed:true});
    await sheet.getByRole('button',{name:'Close',exact:true}).click();await sheet.waitFor({state:'detached'});
  }
  return {contract:'a82a1daf63ebfaa01d62c0c33d35085d391836bc',implementation:'802668777139f01d7ff459203352587c58a93d35',matcher:'actual MainCommentsSheet → acknowledgedComment',evidence};
}
