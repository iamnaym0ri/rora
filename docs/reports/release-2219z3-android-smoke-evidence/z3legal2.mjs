// 2.2.19z.3 legal smoke, part 2 (from Settings): Terms › Upcoming › the upcoming Privacy document; Privacy in force.
// Records how each Back press moves (the reader's pages replace each other, so one Back leaves to Settings).
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open, sleep } from './z9lib.mjs';
import { ADB } from './l04cdp.mjs';
const OUT = process.argv[2] || 'C:/rw/z3-ev';
const c = await open(`${OUT}/legal2-net.json`);
const PAGE = `({ path: location.pathname + location.search, idx: history.state && history.state.idx, title: document.querySelector('.info-title-row h1')?.textContent, updated: document.querySelector('.info-updated')?.textContent || null,
  notice: document.querySelector('.info-document-notice')?.innerText || null, sections: document.querySelectorAll('.legal-section').length })`;
const result = { backs: [] };
const where = () => c.evaluate(`JSON.stringify({ p: location.pathname + location.search, idx: history.state && history.state.idx })`).then(JSON.parse);
const back = async (label) => {
  if (!c.front()) throw new Error('Rora not in front');
  const from = await where();
  execFileSync(ADB, ['-s', 'R5GL54K932P', 'shell', 'input', 'keyevent', '4']);
  await sleep(2200);
  const to = await where();
  result.backs.push({ label, from, to });
  console.log('BACK', label, JSON.stringify(from), '->', JSON.stringify(to));
};
const read = async (key, shot) => {
  await c.waitFor(`document.querySelector('.legal-section') && document.querySelector('.info-title-row h1')`, 20000);
  await sleep(2500);
  result[key] = await c.evaluate(PAGE);
  if (shot) c.shot(`${OUT}/${key}.png`);
  console.log(key, JSON.stringify({ ...result[key], notice: result[key].notice?.slice(0, 140) }));
};
const tapText = async (re) => {
  const el = `[...document.querySelectorAll('button, a')].find(e => ${re}.test((e.getAttribute('aria-label') || e.textContent).trim()) && e.getBoundingClientRect().width)`;
  await c.waitFor(`!!(${el})`, 10000);
  await c.evaluate(`(${el}).scrollIntoView({ block: 'center' })`);
  await sleep(500);
  await c.tap(el);
};
try {
  if (!await c.evaluate(`[...document.querySelectorAll('button, a')].some(e => (e.getAttribute('aria-label') || e.textContent).trim() === 'Open Terms' && e.getBoundingClientRect().width)`)) {
    const legal = `[...document.querySelectorAll('.main-settings-rail-btn')].find(b => b.textContent.trim() === 'Legal')`;
    await c.evaluate(`(${legal}).scrollIntoView({ block: 'center' })`); await sleep(400); await c.tap(legal); await sleep(1500);
  }
  await tapText('/^Open Terms$/');
  await c.waitFor(`document.querySelector('.legal-section')`, 20000); await sleep(1500);
  await tapText('/^Upcoming/');
  await c.waitFor(`document.querySelector('.info-title-row h1')?.textContent === 'Upcoming updates'`, 20000); await sleep(1500);
  await tapText('/^Privacy Policy — version /');
  await read('upcomingPrivacy', true);
  await back('upcoming privacy document');
  if (!/^\/settings/.test((await where()).p)) await back('again');
  await tapText('/^Open Privacy$/');
  await read('privacy', true);
  await back('privacy');
  if (!/^\/settings/.test((await where()).p)) await back('again');
  result.legalRequests = c.log.filter(r => /legal/.test(r.path)).map(r => `${r.method} ${r.path} ${r.status}`);
  result.all409 = c.log.filter(r => r.status === 409).map(r => `${r.method} ${r.path}`);
  result.errors4xx5xx = c.log.filter(r => typeof r.status === 'number' && r.status >= 400).map(r => `${r.method} ${r.path} ${r.status}`);
} catch (error) { result.error = String(error); }
writeFileSync(`${OUT}/legal2.json`, JSON.stringify(result, null, 1));
console.log('LEGAL', JSON.stringify(result.legalRequests), '409', JSON.stringify(result.all409), '4xx/5xx', JSON.stringify(result.errors4xx5xx), result.error || '');
c.close();
