async(page)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4197/?reset=1');
 await page.getByLabel('Search members',{exact:true}).fill('Member persona');
 const row=page.getByRole('button',{name:'Member persona Member',exact:true});
 await row.waitFor();const memberId=await row.getAttribute('data-member-id');
 await row.click();await page.locator('[data-role="command-panel-member-preview"]').getByRole('button',{name:'Back',exact:true}).click();
 await page.waitForFunction(id=>document.activeElement?.dataset.memberId===id,memberId);
 const query=await page.getByLabel('Search members',{exact:true}).inputValue();
 if(query!=='Member persona')throw new Error('Search lost on return');
 return {memberId,query,focused:await page.evaluate(()=>document.activeElement.dataset.memberId),requests:await page.evaluate(()=>window.__CP04_FIXTURE__.requests),errors};
}
