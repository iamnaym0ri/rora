async (page) => {
  await page.goto('http://127.0.0.1:5193/main/feed');
  await page.evaluate(()=>{
    localStorage.setItem('rora.main.recent-searches.v1:1001',JSON.stringify(['newest','second','third','older'].map(query=>({query,mode:'users'}))));
    localStorage.setItem('rora.main.recent-searches.v1:2002',JSON.stringify([{query:'other-account',mode:'users'}]));
  });
  await page.reload();
  await page.getByRole('button',{name:'Open Search users'}).click();
  const history=page.locator('.main-mobile-search-sheet .main-recent-searches');
  await history.waitFor();
  const before=await history.locator('.main-recent-search-row').allTextContents();
  if(before.length!==3 || before.join(',')!=='newest,second,third') throw Error(JSON.stringify(before));
  const row=history.getByRole('button',{name:'Search again for newest',exact:true});
  await row.dispatchEvent('pointerdown',{pointerId:19,pointerType:'touch',isPrimary:true,clientX:200,clientY:180});
  await row.dispatchEvent('pointermove',{pointerId:19,pointerType:'touch',isPrimary:true,clientX:120,clientY:180});
  await row.dispatchEvent('pointerup',{pointerId:19,pointerType:'touch',isPrimary:true,clientX:120,clientY:180});
  const remove=history.getByRole('button',{name:'Remove recent search',exact:true});
  const x=await remove.evaluate(n=>({text:n.textContent.trim(),shape:getComputedStyle(n).borderRadius,color:getComputedStyle(n).color}));
  await remove.click();
  const after=await history.locator('.main-recent-search-row').allTextContents();
  const other=await page.evaluate(()=>localStorage.getItem('rora.main.recent-searches.v1:2002'));
  if(after.includes('newest') || after.length!==3 || !other.includes('other-account') || x.text!=='') throw Error(JSON.stringify({after,other,x}));
  return {before,after,otherAccountPreserved:true,x,swipeDidNotDismiss:true};
}
