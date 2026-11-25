// 2.2.19z.7: Joined feed images that are ON SCREEN, screen by screen (reading only; scrolls the feed, then back to the top).
import { writeFileSync } from 'node:fs';
import { connect, sleep } from './l04cdp.mjs';
const OUT = process.argv[2];
const c = await connect();
const rows = [];
const VISIBLE = `(() => { const vh = innerHeight; const imgs = [...document.querySelectorAll('img')].filter(i => { const r = i.getBoundingClientRect();
    return r.width > 8 && r.height > 8 && r.bottom > 0 && r.top < vh && getComputedStyle(i).visibility !== 'hidden'; });
  const s = { visible: imgs.length, loaded: 0, broken: 0, pending: 0 };
  for (const i of imgs) s[!i.complete ? 'pending' : i.naturalWidth > 0 ? 'loaded' : 'broken'] += 1;
  const lazyOff = [...document.querySelectorAll('img')].filter(i => !i.complete && i.loading === 'lazy').length;
  return { ...s, lazyNotLoadedAnywhere: lazyOff }; })()`;
const SCROLLER = `(() => { const l = document.querySelector('.main-packet-list'); return l && l.scrollHeight > l.clientHeight + 40 ? l : document.scrollingElement; })()`;
try {
  if (!(await c.evaluate(`location.pathname === '/main/feed'`))) throw new Error('not on the feed');
  for (let screen = 0; screen < 6; screen += 1) {
    await sleep(3500);
    const s = await c.evaluate(VISIBLE);
    const top = await c.evaluate(`${SCROLLER}.scrollTop`);
    rows.push({ screen, top, ...s });
    console.log('screen', screen, 'scrollTop', top, JSON.stringify(s));
    await c.evaluate(`(() => { const l = ${SCROLLER}; l.scrollBy({ top: Math.round(innerHeight * 0.8) }); return l.scrollTop; })()`);
  }
  await c.evaluate(`${SCROLLER}.scrollTo({ top: 0 }); 1`);
  await sleep(1500);
  rows.push({ end: await c.evaluate(`({ path: location.pathname, top: ${SCROLLER}.scrollTop })`) });
} catch (error) { rows.push({ error: String(error) }); console.log('ERROR', String(error)); }
writeFileSync(`${OUT}/feed-images.json`, JSON.stringify(rows, null, 1));
console.log('END', JSON.stringify(rows.at(-1)));
c.close();
