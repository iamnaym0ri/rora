async (page) => {
 const measures = [];
 for (const width of [390, 412]) {
  await page.setViewportSize({width,height:844});
  measures.push(await page.evaluate(() => {
   const list = document.querySelector('.main-comments-threads');
   const rows = [...list.querySelectorAll('.main-profile-verse-comment')];
   const bottom = list.getBoundingClientRect().bottom;
   const fullyVisible = rows.filter(row => row.getBoundingClientRect().top >= list.getBoundingClientRect().top && row.getBoundingClientRect().bottom <= bottom + 1).length;
   const field = document.querySelector('textarea'); field.focus();
   return {width:innerWidth, fullyVisible, scrollHeight:list.scrollHeight, clientHeight:list.clientHeight, gap:document.querySelector('.main-profile-comment-composer-gap').getBoundingClientRect().top-bottom, border:getComputedStyle(field).borderColor, overflow:document.documentElement.scrollWidth > innerWidth};
  }));
 }
 if(measures.some(m=>m.fullyVisible!==3 || m.gap<7 || m.overflow || m.border!=='rgb(255, 255, 255)')) throw Error(JSON.stringify(measures));
 await page.getByRole('button',{name:'Edit',exact:true}).click();
 await page.getByRole('textbox',{name:'Edit comment',exact:true}).fill('Changed in place');
 await page.getByRole('button',{name:'Update comment',exact:true}).click();
 const row = page.locator('[data-comment-id="1"]');
 await row.locator('p').filter({hasText:'Changed in place'}).waitFor();
 if(!await row.evaluate(e=>e.classList.contains('is-pending'))) throw Error('not grey pending');
 await page.screenshot({path:'output/playwright/main-batch5-comments/edit-pending-412.png'});
 await page.evaluate(()=>window.finishEdit());
 await page.waitForFunction(()=>!document.querySelector('[data-comment-id="1"]').classList.contains('is-pending'));
 if(await row.locator('p .rora-comment-edited').count()!==1) throw Error('edited marker not in text');
 await page.getByRole('button',{name:'Edit',exact:true}).click();
 await page.getByRole('textbox',{name:'Edit comment',exact:true}).fill('Failed edit preserved');
 await page.getByRole('button',{name:'Update comment',exact:true}).click();
 await page.evaluate(()=>window.failEdit());
 await row.getByRole('button',{name:'Retry',exact:true}).waitFor();
 const patchesBefore=await page.evaluate(()=>window.calls.filter(c=>c.method==='patch').length);
 await row.getByRole('button',{name:'Retry',exact:true}).click();
 const patchesAfter=await page.evaluate(()=>window.calls.filter(c=>c.method==='patch').length);
 if(patchesBefore!==patchesAfter) throw Error('unsafe PATCH resend');
 if(!await row.evaluate(e=>e.classList.contains('is-failed'))) throw Error('failed not red');
 await row.getByRole('button',{name:'Report bug',exact:true}).click();
 await row.getByText('Bug reporting is not available yet. Your change is kept.').waitFor();
 await page.screenshot({path:'output/playwright/main-batch5-comments/edit-failed-412.png'});
 console.log(JSON.stringify({measures, pending:'pass', confirmed:'pass', failed:'pass', safeEditRetry:{patchesBefore,patchesAfter}, reportAdapter:'truthful unavailable'}));
}
