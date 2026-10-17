async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  const base = 'http://127.0.0.1:4195/output/playwright/main-batch4-attachments';
  const blocked = [];
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === 'http://127.0.0.1:4195') return route.continue();
    blocked.push(route.request().url()); return route.abort();
  });
  await page.goto(`${base}/index.html`);
  await page.waitForFunction(() => window.__attach?.snapshot);
  const input = page.locator('input[type=file]');
  assert(await input.evaluate(node => node.multiple), 'existing multiselect retained');
  await page.evaluate(async base => {
    const image = await (await fetch(`${base}/photo.png`)).blob(), video = await (await fetch(`${base}/clip.mp4`)).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([image], 'My original photo.png', {type:'image/png'}));
    transfer.items.add(new File([video], 'My original clip.mp4', {type:'video/mp4'}));
    transfer.items.add(new File([video], 'Second clip.mp4', {type:'video/mp4'}));
    const input = document.querySelector('input[type=file]'); input.files = transfer.files; input.dispatchEvent(new Event('change',{bubbles:true}));
  }, base);
  await page.waitForFunction(() => document.querySelector('.main-chat-compose-preview img')?.naturalWidth > 0);
  try { await page.waitForFunction(() => [...document.querySelectorAll('video')].length === 2 && [...document.querySelectorAll('video')].every(v => v.videoWidth > 0 && v.readyState >= 2)); }
  catch (error) { throw Error(String(error) + ': ' + JSON.stringify(await page.evaluate(() => ({videos:[...document.querySelectorAll('video')].map(v=>({ready:v.readyState,width:v.videoWidth,error:v.error?.code,network:v.networkState,src:v.src})),text:document.querySelector('.main-chat-compose-files')?.innerText,files:window.__attach.snapshot()})))); }
  const media = await page.locator('.main-chat-compose-preview img, .main-chat-compose-preview video').evaluateAll(nodes => nodes.map(node => ({
    tag:node.tagName, width:node.naturalWidth || node.videoWidth, height:node.naturalHeight || node.videoHeight,
    box:[node.getBoundingClientRect().width,node.getBoundingClientRect().height],src:node.getAttribute('src'),preload:node.preload,controls:node.controls,playsInline:node.playsInline,
  })));
  assert(media.length === 3 && media.every(row => row.src.startsWith('blob:') && row.box[0] <= 160 && row.box[1] <= 90), 'compact actual local media: '+JSON.stringify(media));
  // Keep the tiny test clip playing long enough to exercise single-video ownership.
  await page.locator('video').evaluateAll(nodes => nodes.forEach(node => {node.loop=true;}));
  await page.getByRole('button',{name:'Play preview of My original clip.mp4',exact:true}).click();
  await page.waitForFunction(() => !document.querySelector('video').paused && document.querySelector('video').currentTime > .1);
  await page.screenshot({path:'C:/rw/main-b4/rora-frontend/output/playwright/main-batch4-attachments/chromium-video-playing.png'});
  await page.getByRole('button',{name:'Play preview of Second clip.mp4',exact:true}).click();
  await page.waitForFunction(() => {const v=document.querySelectorAll('video');return v[0].paused && !v[1].paused && v[1].currentTime > .1;});
  await page.locator('video').evaluateAll(nodes => nodes.forEach(node => node.pause()));
  const before = await page.evaluate(() => window.__attach.snapshot());
  await input.dispatchEvent('cancel');
  await page.evaluate(() => window.__attach.pick([]));
  assert(JSON.stringify(await page.evaluate(() => window.__attach.snapshot())) === JSON.stringify(before), 'cancel and empty pick preserve selection/draft');
  await page.evaluate(() => window.__attach.pick([new File(['overflow'], 'Overflow.png', {type:'image/png'})]));
  await page.waitForFunction(() => window.__attach.snapshot().notice.includes('Up to 3'));
  assert((await page.evaluate(() => window.__attach.snapshot())).files.length === 3, 'count retained');
  const count = await page.evaluate(() => window.__attach.created.length);
  await page.evaluate(() => {const large = Object.defineProperty(new File(['tiny'],'Too large.mp4',{type:'video/mp4'}),'size',{value:12582913});window.__attach.pick([large]);});
  await page.waitForFunction(() => window.__attach.snapshot().notice.includes('12 MB'));
  assert(await page.evaluate(() => window.__attach.created.length) === count, 'size rejected before preview allocation');
  await page.getByRole('button',{name:'Remove My original clip.mp4',exact:true}).click();
  await page.waitForFunction(() => window.__attach.snapshot().files.length === 2);
  assert(await page.evaluate(url => window.__attach.revoked.includes(url), before.files[1].previewUrl), 'remove revokes exact video URL');
  await page.evaluate(() => window.__attach.unmount());
  await page.locator('.main-chat-compose').waitFor({state:'detached'});
  const cleanup = await page.evaluate(() => ({created:window.__attach.created.length,revoked:window.__attach.revoked.length,allReleased:window.__attach.created.every(row=>window.__attach.revoked.includes(row.url)),sends:window.__attach.sends}));
  assert(cleanup.allReleased && cleanup.sends === 0, 'owning composer unmount releases all local URLs; no send');

  await page.goto(`${base}/index.html?surface=channelHub`);
  await page.waitForFunction(() => window.__attach?.snapshot);
  await page.evaluate(() => window.__attach.pick([new File(['%PDF fixture'],'My original notes.pdf',{type:'application/pdf'})]));
  await page.getByText('My original notes.pdf',{exact:true}).waitFor();
  assert(await page.locator('.main-chat-compose-preview').count() === 0 && await page.evaluate(() => window.__attach.created.length) === 0, 'document remains filename card without media allocation');
  await page.evaluate(() => window.__attach.pick([new File(['video'],'Channel video.mp4',{type:'video/mp4'})]));
  await page.waitForFunction(() => window.__attach.snapshot().notice.includes("can't be sent here"));
  assert(await page.evaluate(() => window.__attach.snapshot().files[0].name) === 'My original notes.pdf', 'Channel type rejection preserves prior document');
  await page.getByRole('button',{name:'Remove My original notes.pdf',exact:true}).click();
  await page.evaluate(() => window.__attach.pick([new File(['invalid image'],'Broken.png',{type:'image/png'})]));
  await page.getByText('Image preview unavailable',{exact:true}).waitFor();
  assert(await page.evaluate(() => window.__attach.snapshot().files[0].name) === 'Broken.png', 'decode failure remains truthful; does not discard selection');
  await page.evaluate(() => window.__attach.unmount());
  await page.locator('.main-chat-compose').waitFor({state:'detached'});
  assert(await page.evaluate(() => window.__attach.created.every(row=>window.__attach.revoked.includes(row.url)) && window.__attach.sends === 0), 'Channel cleanup and no send');
  return {browserOnly:true,media,localPlaybackProgress:true,singlePlayingVideo:true,cancelPreserved:true,countAndBaselineSize:true,documentName:true,decodeFailure:true,cleanup,blockedRequests:blocked,devicePreviewUnverified:true,new50MBContractPending:true};
}
