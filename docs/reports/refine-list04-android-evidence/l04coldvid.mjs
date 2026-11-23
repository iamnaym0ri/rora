// Item 4 after an app restart (the installed build): force-stop, launch, watch the network from the start, open
// thread 2 (trusted taps, Rora in front), and count requests for the thread's videos (/media/v1/o/*.mov).
// usage: node l04coldvid.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, connect, sleep } from './l04cdp.mjs';

const [out = 'coldvid.json'] = process.argv.slice(2);
adb('shell', 'am', 'force-stop', 'com.rorasocial.app');
await sleep(1500);
adb('shell', 'am', 'start', '-n', 'com.rorasocial.app/com.rorasocial.trial.MainActivity');
const c = await connect();
await c.send('Network.enable', {});
const reqs = new Map();
c.on((msg) => {
  if (msg.method === 'Network.requestWillBeSent') reqs.set(msg.params.requestId, { url: msg.params.request.url, status: null, cache: false });
  else if (msg.method === 'Network.requestServedFromCache') { const r = reqs.get(msg.params.requestId); if (r) r.cache = true; }
  else if (msg.method === 'Network.responseReceived') { const r = reqs.get(msg.params.requestId); if (r) { r.status = msg.params.response.status; if (msg.params.response.fromDiskCache) r.cache = true; } }
});
await sleep(3000);
const entry = await c.evaluate(`[...document.scripts].map(s => s.src).filter(s => /index-/.test(s)).map(s => s.split('/').pop()).join(',')`);
await c.tap(`document.querySelector('button.main-dock-btn[aria-label=Messages]')`);
await sleep(1500);
await c.evaluate(`document.querySelector('.main-thread-row[data-message-list-id="2"]')?.scrollIntoView({ block: 'center' }); 1`);
await sleep(400);
await c.tap(`document.querySelector('.main-thread-row[data-message-list-id="2"]')`);
await sleep(10000);
const videos = JSON.parse(await c.evaluate(`JSON.stringify([...document.querySelectorAll('.main-chat-body video')].map(v => ({ id: v.closest('[data-message-id]')?.dataset.messageId, stored: v.dataset.mediaStored === 'true', src: (v.currentSrc || v.src || '').slice(0, 5), ready: v.readyState })))`));
const mov = [...reqs.values()].filter((r) => /\/media\/v1\/o\/[^?]*\.(mov|mp4|webm)/i.test(r.url));
// The URLs this account keeps (compared here, never printed).
const kept = new Set(JSON.parse(await c.evaluate(`(async () => { const cc = await caches.open('rora-media-v1'); const r = await cc.match('https://rora-media.cache/index.json'); const rows = r ? await r.json() : []; return JSON.stringify(rows.filter(x => /^video/.test(x.type || '') && !x.negative).map(x => x.url)); })()`, { awaitPromise: true })));
const keptReqs = mov.filter((r) => kept.has(r.url.split('#')[0]));
const result = { entry, videos: videos.length, fromStore: videos.filter((v) => v.stored).length, fromStoreIds: videos.filter((v) => v.stored).map((v) => v.id),
  streaming: videos.filter((v) => !v.stored).map((v) => v.id), keptUrls: kept.size,
  requestsForKeptVideos: keptReqs.length, requestsForOtherVideos: mov.length - keptReqs.length,
  network: mov.filter((r) => !r.cache).length, statuses: mov.map((r) => r.status) };
writeFileSync(out, JSON.stringify({ result, videos }, null, 2));
console.log(JSON.stringify(result));
c.close();
