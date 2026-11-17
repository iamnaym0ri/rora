async page => {
 const out='C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp0607-installed-evidence',checks=[],errors=[];
 page.on('pageerror',error=>errors.push(error.message)); await page.setViewportSize({width:390,height:844});
 const open=async params=>{await page.goto(`http://127.0.0.1:4197/?reset=1&${params}`);await page.locator('main').waitFor();};
 const shot=async name=>{await page.screenshot({path:`${out}/${name}.png`});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('overflow '+name);checks.push(name);};
 await open('variant=not-applied'); await page.getByRole('checkbox',{name:'Require Verse membership'}).click();
 await page.getByRole('button',{name:'Check current setting'}).click();
 await page.getByText(/Your change was not applied/).waitFor();
 if(await page.getByRole('checkbox',{name:'Require Verse membership'}).isDisabled())throw Error('toggle stuck');
 if(await page.evaluate(()=>window.__CP0607_FIXTURE__.requests.filter(r=>r.method==='patch').length)!==1)throw Error('resend');await shot('comments-not-applied');
 await open('page=setup&variant=no-command');await page.getByText('Do this in the Verse.').waitFor();await shot('setup-no-command');
 await open('family=cp05');await page.getByRole('button',{name:'Load more',exact:true}).click();
 const target=page.locator('[data-resource-id="61"]');await target.click();
 await page.locator('[data-role=resource-detail]').waitFor();
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await page.waitForFunction(()=>window.__CP05_FIXTURE__.requests.filter(r=>r.method==='get'&&r.url.endsWith('/resources')&&r.params?.cursor==='50').length>=2);
 await page.locator('.cp-task-heading').getByRole('button',{name:'Back',exact:true}).click();
 await target.waitFor({state:'visible'});
 const anchor=await target.boundingBox();if(anchor.y<0||anchor.y>844)throw Error('return anchor lost');await shot('resource-page2-return');
 await open('family=cp05&variant=stored-no-file');
 await page.getByRole('button',{name:'Check saved resource'}).click();await page.getByRole('button',{name:'Open saved upload'}).click();
 await page.getByText(/Remove it here/).first().waitFor();await page.locator('.cp-task-heading').getByRole('button',{name:'Back',exact:true}).click();
 await page.getByRole('button',{name:'Continue saved resource draft'}).click();
 await page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').filter({hasText:'Choose the file again before saving this draft.'}).first().waitFor(); // 2.2.19h: Command Panel resource errors are 5-second toasts
 if(await page.getByText(/Remove it here/).count())throw Error('old receipt');
 if(await page.getByRole('textbox',{name:'Title',exact:true}).inputValue()!=='Saved fixture upload')throw Error('draft lost');await shot('stored-draft-scoped');
 await open('family=cp05&variant=admission-states');await page.getByText("Its check hasn't started",{exact:true}).waitFor();await shot('admission-states');
 await open('recipe=showcase_wall&page=recipe');await page.getByRole('button',{name:/^Add a material/}).click();
 await page.getByRole('heading',{name:'Add link',exact:true}).waitFor();await shot('showcase-add-material-entry');
 if(errors.length)throw Error(JSON.stringify(errors));return {checks,errors,proof:'isolated browser; no physical claim'};
}
