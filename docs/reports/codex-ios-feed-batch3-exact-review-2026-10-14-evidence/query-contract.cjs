async page => {
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:4187'?r.continue():r.abort());
  await page.goto('http://127.0.0.1:4187/output/playwright/feed-batch3/contract.html');
  await page.waitForFunction(()=>window.__fb3?.openShare);
  await page.evaluate(()=>window.__fb3.openShare());
  const card=page.locator('.main-share-sheet-card'), input=card.getByRole('searchbox');
  await card.locator('.main-share-recipient-list > button').first().waitFor();
  await input.fill('@FrIeNd1');
  await page.waitForFunction(()=>document.querySelectorAll('.main-share-recipient-list > button').length===1);
  await input.fill('@@FrIeNd1');
  await page.waitForFunction(()=>window.__fb3.requests.at(-1)?.params?.q==='@friend1');
  await page.waitForFunction(()=>document.querySelector('.main-share-recipient-error') || document.querySelectorAll('.main-share-recipient-list > button').length===1);
  const actual=await page.evaluate(()=>({error:document.querySelector('.main-share-recipient-error')?.textContent,rows:document.querySelectorAll('.main-share-recipient-list > button').length,requests:window.__fb3.requests}));
  assert(actual.rows===1 && !actual.error,'S normalizes repeated leading @, but C rejects successful response: '+JSON.stringify(actual));
  return actual;
}
