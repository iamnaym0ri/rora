async (page) => {
 const results=[]; const check=(ok,label,value)=>{if(!ok)throw Error(label+': '+JSON.stringify(value));results.push({label,value});};
 await page.setViewportSize({width:390,height:844});
 await page.goto('http://127.0.0.1:5194/tests/fixtures/batch5-round2-share.html');
 await page.locator('#member').click();
 const dialog=page.getByRole('dialog',{name:'Shared post',exact:true});
 await dialog.locator('.main-recipe-card.is-reader').waitFor();
 await dialog.locator('.main-reader-work-trigger').click();
 check(await dialog.locator('.main-live-feed-post.is-expanded .main-recipe-card.is-reader').count()===1,'expanded Reader retains Joined renderer');
 await dialog.getByRole('button',{name:'Like post, 2 likes',exact:true}).click();
 await dialog.getByRole('button',{name:'Unlike post, 2 likes',exact:true}).waitFor();
 await dialog.getByRole('button',{name:'More post actions',exact:true}).click();
 await page.getByRole('menuitem',{name:'Save',exact:true}).click();
 await page.waitForFunction(()=>window.packet.meta.isSaved===true);
 check((await page.evaluate(()=>window.calls)).some(call=>call.method==='put' && call.url==='/verses/999/reader/works/9991/save'),'Reader saves through existing native route');
 await dialog.getByRole('button',{name:'3 discussion entries, open discussion',exact:true}).click();
 await page.locator('.main-comments-sheet').waitFor();check(true,'centre discussion opens actual sheet');
 await page.keyboard.press('Escape');
 await dialog.getByRole('button',{name:'Share',exact:true}).click();
 await page.getByRole('button',{name:'Copy link',exact:true}).waitFor();check(true,'centre Share opens common overlay');
 await page.keyboard.press('Escape');
 await dialog.getByRole('button',{name:'Close',exact:true}).click();
 for(const recipe of ['showcase_wall','collection_atlas','discovery_loop','channel_hub','aesthetics']) {
   await page.evaluate(recipe=>{ const p=window.packet; p.verse={verseId:999,verseKey:recipe,recipeKey:recipe,verseName:'Fixture '+recipe};p.content.contentType='post';p.payload.extra={recipeContent:{title:'Fixture '+recipe,statement:'Fixture statement',note:'Fixture note',caption:'Fixture caption'}};p.payload.mediaPresentation={contentKind:'image',mediaItems:['red','blue'].map(color=>({kind:'image',url:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="'+color+'"/></svg>'),width:300,height:300}))};},recipe);
   await page.locator('#member').click();await dialog.locator('.main-live-feed-post').waitFor();
   if(['showcase_wall','collection_atlas','discovery_loop'].includes(recipe)) {
     await dialog.locator('button.main-recipe-media').click();
     const pages=dialog.locator('.main-recipe-media-pages');await pages.waitFor();
     check(await pages.locator(':scope > div').count()===2,recipe+' expanded media retains shared renderer with two pages');
     await pages.evaluate(el=>el.scrollLeft=el.clientWidth);
     await dialog.getByText('2/2',{exact:true}).waitFor();
   } else check(await dialog.locator('.main-live-feed-post .main-media-tile').count()>0,recipe+' uses Joined media renderer');
   check(await dialog.getByRole('button',{name:/^Share( post)?$/,exact:true}).count()>0,recipe+' centre has working share action');
   await page.screenshot({path:'output/playwright/b5r2-centre-'+recipe+'.png'});
   await dialog.getByRole('button',{name:'Close',exact:true}).click();
 }
 await page.goto('http://127.0.0.1:5194/tests/fixtures/batch5-round2-engagement.html');
 await page.locator('#saved').click();await page.locator('.main-profile-saved-native-library').waitFor();
 const tile=page.locator('.main-profile-saved-native-library [role="button"]').first();await tile.click();
 await page.getByRole('dialog',{name:'Shared post',exact:true}).locator('.main-recipe-card.is-reader').waitFor();
 check(true,'Saved tile opens same Joined Reader centre renderer');
 return {pass:true,results};
}