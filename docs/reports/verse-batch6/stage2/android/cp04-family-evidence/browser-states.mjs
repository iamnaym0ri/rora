async (page) => {
 const root='C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-family-evidence/',results=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const go=async query=>{await page.goto('http://127.0.0.1:4197/?reset=1&'+query);await page.locator('.cp-prototype-body').waitFor();};
 const snap=async name=>{await page.screenshot({path:root+name+'.png'});results.push({name,text:await page.locator('.cp-prototype-body').innerText(),overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),requests:await page.evaluate(()=>window.__CP04_FIXTURE__.requests)});};
 for(const recipe of ['reader','channel_hub','showcase_wall']){
  await go('recipe='+recipe+'&scale=200');await page.getByRole('button',{name:'Roles Choose what each role can do'}).click();await page.getByRole('button',{name:'Helper 1 members',exact:true}).click();await page.getByLabel('Role name',{exact:true}).fill('Edited helper');
  await page.getByRole('button',{name:'Back',exact:true}).first().click();await page.getByRole('button',{name:'Keep editing',exact:true}).waitFor();await snap(recipe+'-dirty-200');await page.getByRole('button',{name:'Keep editing',exact:true}).click();
  await page.getByRole('button',{name:'Keep editing',exact:true}).waitFor({state:'detached'});
  if(await page.getByLabel('Role name',{exact:true}).inputValue()!=='Edited helper')throw new Error('Draft not kept');
  await page.getByRole('button',{name:'Save role',exact:true}).scrollIntoViewIfNeeded();await snap(recipe+'-save-200');
  await page.getByRole('button',{name:'Back',exact:true}).first().click();await page.getByRole('button',{name:'Discard changes',exact:true}).click();await page.getByRole('heading',{name:'Roles',exact:true}).waitFor();
 }
 await go('tier=owner');await page.getByRole('button',{name:'Member persona Member',exact:true}).click();await page.getByRole('button',{name:'Add private note',exact:true}).click();await page.getByRole('textbox',{name:'Private owner note',exact:true}).fill('Fixture owner note');await page.getByRole('button',{name:'Save owner note',exact:true}).click();await page.getByText('Owner note saved. Only you can read it.',{exact:true}).waitFor();await page.getByRole('button',{name:'Member history',exact:true}).click();await page.getByText('Fixture owner note',{exact:true}).waitFor();await snap('owner-history-fresh-read');
 await go('tier=mod');await page.getByRole('button',{name:'Helper persona Helper',exact:true}).click();await page.getByText('Moderators cannot act on peers or the owner.',{exact:true}).waitFor();await snap('moderator-custom-peer');
 await go('tier=reviewOnly&page=reports');await page.getByRole('button',{name:'Price list Other open',exact:true}).click();await page.getByText('You can review reports but not decide them.',{exact:true}).waitFor();await snap('review-only-report');
 await go('page=invites');await page.getByRole('button',{name:/Create invite link/}).click();await page.getByRole('button',{name:'Create invite',exact:true}).click();await page.getByRole('status').filter({hasText:'Invite created.'}).waitFor();await snap('invite-created');
 await go('recipe=showcase_wall&stored=old&page=invites');await snap('stored-showcase-no-invites');
 for(const variant of ['denied','unavailable','empty','long','dense']){await go('variant='+variant);await page.waitForTimeout(150);await snap('members-'+variant);}
 await go('variant=unknown');await page.getByRole('button',{name:'Roles Choose what each role can do'}).click();await page.getByRole('button',{name:'Helper 1 members',exact:true}).click();await page.getByLabel('Role name',{exact:true}).fill('Unknown helper');await page.getByRole('button',{name:'Save role',exact:true}).click();await page.getByRole('button',{name:'Check saved roles',exact:true}).click();await page.getByText('The saved roles match your change.',{exact:true}).waitFor();await snap('role-unknown-recovered');
 return {results,errors};
}
