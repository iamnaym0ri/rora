async (page) => {
 const root='C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-family-evidence/';
 const results=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:384,height:832});
 const capture=async name=>{await page.screenshot({path:root+name+'.png'});results.push({name,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),text:await page.locator('.cp-prototype-body').innerText()});};
 for(const recipe of ['reader','channel_hub','showcase_wall']){
  await page.goto('http://127.0.0.1:4197/?reset=1&recipe='+recipe);await page.getByRole('button',{name:'Member persona Member',exact:true}).waitFor();await capture(recipe+'-roster');
  await page.getByRole('button',{name:'Member persona Member',exact:true}).click();await capture(recipe+'-member');
  await page.getByRole('button',{name:'Change role',exact:true}).click();await page.getByRole('combobox',{name:'New role',exact:true}).selectOption('helper');
  await page.getByRole('button',{name:'Review change',exact:true}).click();await page.getByRole('button',{name:'Confirm change',exact:true}).click();
  await page.getByText('Change role saved for Member persona.',{exact:true}).waitFor();await capture(recipe+'-assigned');
  await page.getByRole('button',{name:'Back',exact:true}).last().click();
  await page.getByRole('button',{name:'Roles Choose what each role can do'}).click();await page.getByRole('button',{name:'Helper 1 members',exact:true}).click();
  await page.getByLabel('Role name',{exact:true}).fill('Helper renamed');await capture(recipe+'-role');
  await page.getByRole('button',{name:'Save role',exact:true}).click();await page.getByText('Role saved.',{exact:true}).waitFor();
  results.push({recipe,requests:await page.evaluate(()=>window.__CP04_FIXTURE__.requests),pending:await page.evaluate(()=>window.__CP04_FIXTURE__.operations())});
 }
 await page.goto('http://127.0.0.1:4197/?reset=1&page=reports');await page.getByRole('button',{name:'Price list Other open',exact:true}).waitFor();await capture('reports-list');
 await page.getByRole('button',{name:'Price list Other open',exact:true}).click();await page.getByRole('button',{name:'Remove resource',exact:true}).waitFor();await capture('report-resource');
 await page.getByRole('button',{name:'Remove resource',exact:true}).click();await page.getByRole('button',{name:'Confirm content change',exact:true}).click();await page.getByText('Resource removed from view.',{exact:true}).waitFor();await capture('resource-removed');
 results.push({reportRequests:await page.evaluate(()=>window.__CP04_FIXTURE__.requests)});
 return {results,errors};
}
