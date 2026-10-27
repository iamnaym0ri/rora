async(page)=>{
 const errors=[],results=[];page.on('pageerror',e=>errors.push(e.message));
 for(const recipe of ['reader','channel_hub','showcase_wall']){
  await page.setViewportSize({width:384,height:832});await page.goto('http://127.0.0.1:4197/?reset=1&scale=200&recipe='+recipe);
  await page.getByRole('button',{name:'Roles Choose what each role can do'}).click();await page.getByRole('button',{name:'Helper 1 members',exact:true}).click();
  await page.getByLabel('Role name',{exact:true}).fill('Edited helper');await page.getByRole('button',{name:'Back',exact:true}).first().click();await page.getByRole('button',{name:'Keep editing',exact:true}).click();await page.getByRole('button',{name:'Keep editing',exact:true}).waitFor({state:'detached'});
  const save=page.getByRole('button',{name:'Save role',exact:true});await save.scrollIntoViewIfNeeded();
  const box=await save.boundingBox();if(!box||box.y<0||box.y+box.height>832)throw new Error('Save not visible');
  const name=recipe+'-save-200-final';await page.screenshot({path:'C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-family-evidence/'+name+'.png'});
  results.push({name,box,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),requests:await page.evaluate(()=>window.__CP04_FIXTURE__.requests)});
 }
 return {results,errors};
}
