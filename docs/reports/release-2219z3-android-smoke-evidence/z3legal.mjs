// 2.2.19z.3 legal smoke on the A16 (installed build, account 28): Settings › Legal › Terms (in force), its Upcoming tab
// (/legal/upcoming: r12 + r19, 2 Dec), each upcoming document, then Privacy (in force). No 409. Reading only.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open, sleep } from './z9lib.mjs';
import { ADB } from './l04cdp.mjs';
const OUT = process.argv[2] || 'C:/rw/z3-ev';
const c = await open(`${OUT}/legal-net.json`);
const back = () => { if (!c.front()) throw new Error('Rora not in front'); execFileSync(ADB, ['-s', 'R5GL54K932P', 'shell', 'input', 'keyevent', '4']); };
const PAGE = `({ path: location.pathname + location.search, title: document.querySelector('.info-title-row h1')?.textContent, updated: document.querySelector('.info-updated')?.textContent || null,
  notice: document.querySelector('.info-document-notice')?.innerText || null, tabs: [...document.querySelectorAll('.info-page-links a')].map(a => a.textContent),
  versions: [...document.querySelectorAll('a')].map(a => a.textContent.trim()).filter(t => /version /i.test(t)),
  current: [...document.querySelectorAll('p')].map(p => p.innerText).find(t => /apply to you right now/.test(t)) || null,
  sections: document.querySelectorAll('.legal-section').length })`;
const result = {};
const read = async (key, shot) => {
  await c.waitFor(`document.querySelector('.legal-section') && document.querySelector('.info-title-row h1')`, 20000);
  await sleep(2500);
  result[key] = await c.evaluate(PAGE);
  if (shot) c.shot(`${OUT}/${key}.png`);
  console.log(key, JSON.stringify({ ...result[key], notice: result[key].notice?.slice(0, 160) }));
};
const tapText = async (re) => {
  const el = `[...document.querySelectorAll('button, a')].find(e => ${re}.test((e.getAttribute('aria-label') || e.textContent).trim()) && e.getBoundingClientRect().width)`;
  await c.evaluate(`(${el}).scrollIntoView({ block: 'center' })`);
  await sleep(500);
  await c.tap(el);
};
try {
  await c.tap(`document.querySelector('button.main-dock-btn[aria-label^="Feed"]')`);
  await sleep(1500);
  await c.tap(`document.querySelector('button.main-mobile-overflow-btn')`);
  await sleep(1000);
  await c.tap(`[...document.querySelectorAll('button, a')].find(e => /^settings$/i.test(e.textContent.trim()) && e.getBoundingClientRect().width)`);
  await c.waitFor(`document.querySelector('.main-settings-rail-btn')`);
  await sleep(1000);
  const legal = `[...document.querySelectorAll('.main-settings-rail-btn')].find(b => b.textContent.trim() === 'Legal')`;
  await c.evaluate(`(${legal}).scrollIntoView({ block: 'center' })`);
  await sleep(400);
  await c.tap(legal);
  await sleep(1500);
  // Terms in force, then its Upcoming tab and both upcoming documents.
  await tapText('/^Open Terms$/');
  await read('terms', true);
  await tapText('/^Upcoming/');
  await read('upcoming', true);
  for (const [key, re] of [['upcomingTerms', '/^Terms of Service — version /'], ['upcomingPrivacy', '/^Privacy Policy — version /']]) {
    await tapText(re);
    await read(key, key === 'upcomingPrivacy');
    back(); await sleep(1800);
    await c.waitFor(`document.querySelector('.info-title-row h1')?.textContent === 'Upcoming updates'`, 8000).catch(() => {});
  }
  back(); await sleep(1800); // Upcoming › Terms
  back(); await sleep(1800); // Terms › Settings › Legal
  await c.waitFor(`[...document.querySelectorAll('button, a')].some(e => (e.getAttribute('aria-label') || e.textContent).trim() === 'Open Privacy')`, 8000).catch(() => {});
  await tapText('/^Open Privacy$/');
  await read('privacy', true);
  back(); await sleep(1800);
  result.catalog = c.log.filter(r => /legal/.test(r.path)).map(r => `${r.method} ${r.path} ${r.status}`);
  result.all409 = c.log.filter(r => r.status === 409).map(r => `${r.method} ${r.path}`);
  result.errors4xx5xx = c.log.filter(r => typeof r.status === 'number' && r.status >= 400).map(r => `${r.method} ${r.path} ${r.status}`);
  result.endPath = await c.evaluate('location.pathname');
} catch (error) { result.error = String(error); }
writeFileSync(`${OUT}/legal.json`, JSON.stringify(result, null, 1));
console.log('CATALOG', JSON.stringify(result.catalog), '409', JSON.stringify(result.all409), '4xx/5xx', JSON.stringify(result.errors4xx5xx), 'END', result.endPath, result.error || '');
c.close();
