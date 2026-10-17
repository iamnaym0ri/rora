async page => {
  const assert=(ok,why)=>{if(!ok)throw Error(why);};
  const base='http://127.0.0.1:4195/output/playwright/main-batch4-attachments';
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:4195'?route.continue():route.abort());
  await page.goto(base+'/index.html');await page.waitForFunction(()=>window.__attach?.pick);
  await page.evaluate(async base=>{
    const bytes=await(await fetch(base+'/photo.png')).blob();
    window.__attach.pick([new File([bytes],'Real image.png',{type:'image/png'}),new File(['invalid video'],'Unsupported clip.mp4',{type:'video/mp4'})]);
  },base);
  await page.waitForFunction(()=>document.querySelector('.main-chat-compose-preview img')?.naturalWidth>0);
  await page.getByText('Video preview unavailable',{exact:true}).waitFor();
  const before=await page.evaluate(()=>window.__attach.snapshot());
  await page.locator('input[type=file]').dispatchEvent('cancel');await page.evaluate(()=>window.__attach.pick([]));
  assert(JSON.stringify(before)===JSON.stringify(await page.evaluate(()=>window.__attach.snapshot())),'nonempty cancellation preserves all files and text');
  await page.getByRole('button',{name:'Remove Unsupported clip.mp4',exact:true}).click();
  await page.waitForFunction(()=>window.__attach.snapshot().files.length===1);
  assert(await page.evaluate(url=>window.__attach.revoked.includes(url),before.files[1].previewUrl),'failed video still releases its URL on removal');
  await page.evaluate(()=>window.__attach.unmount());await page.locator('.main-chat-compose').waitFor({state:'detached'});
  assert(await page.evaluate(()=>window.__attach.created.every(row=>window.__attach.revoked.includes(row.url))),'unmount releases remaining image');
  await page.goto(base+'/index.html?surface=channelHub');await page.waitForFunction(()=>window.__attach?.pick);
  await page.evaluate(()=>window.__attach.pick([new File(['pdf'],'Original notes.pdf',{type:'application/pdf'}),new File(['extra'],'Another.txt',{type:'text/plain'})]));
  await page.getByText('Original notes.pdf',{exact:true}).waitFor();
  await page.getByText('Up to 1 attachment per message.',{exact:true}).waitFor();
  assert(await page.locator('.main-chat-compose-preview').count()===0,'document card, no fabricated media');
  await page.locator('input[type=file]').dispatchEvent('cancel');
  assert(await page.evaluate(()=>window.__attach.snapshot().files[0].name)==='Original notes.pdf','document name and selection kept');
  await page.evaluate(()=>window.__attach.unmount());await page.locator('.main-chat-compose').waitFor({state:'detached'});
  return {browserOnly:true,actualImageDecode:true,invalidVideoTruthful:true,nonemptyCancel:true,removeUnmountCleanup:true,originalDocumentName:true,channelCountOne:true,noSend:await page.evaluate(()=>window.__attach.sends===0),validVideoPlaybackNotCovered:true};
}
