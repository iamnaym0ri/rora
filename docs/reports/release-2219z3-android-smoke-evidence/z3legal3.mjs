// 2.2.19z.3: which legal reader page swallows the first Back press? Then Privacy in force. Reading only.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open, sleep } from './z9lib.mjs';
import { ADB } from './l04cdp.mjs';
const OUT = process.argv[2] || 'C:/rw/z3-ev';
const c = await open(`${OUT}/legal3-net.json`);
const result = { cases: [] };
const where = () => c.evaluate(`JSON.stringify({ p: location.pathname + location.search, idx: history.state && history.state.idx, active: document.activeElement && (document.activeElement.tagName + '.' + String(document.activeElement.className || '').slice(0, 40)), open: [...document.querySelectorAll('dialog[open],details[open],[role=dialog],[aria-expanded="true"]')].map(e => e.tagName + '.' + String(e.className || '').slice(0, 40)) })`).then(JSON.parse);
const press = async () => { if (!c.front()) throw new Error('Rora not in front'); execFileSync(ADB, ['-s', 'R5GL54K932P', 'shell', 'input', 'keyevent', '4']); await sleep(2200); };
const tapText = async (re) => {
  const el = `[...document.querySelectorAll('button, a')].find(e => ${re}.test((e.getAttribute('aria-label') || e.textContent).trim()) && e.getBoundingClientRect().width)`;
  await c.waitFor(`!!(${el})`, 10000);
  await c.evaluate(`(${el}).scrollIntoView({ block: 'center' })`); await sleep(500); await c.tap(el);
};
const toLegal = async () => {
  if (await c.evaluate(`[...document.querySelectorAll('button, a')].some(e => (e.getAttribute('aria-label') || e.textContent).trim() === 'Open Terms' && e.getBoundingClientRect().width)`)) return;
  const legal = `[...document.querySelectorAll('.main-settings-rail-btn')].find(b => b.textContent.trim() === 'Legal')`;
  await c.waitFor(`!!(${legal})`, 10000);
  await c.evaluate(`(${legal}).scrollIntoView({ block: 'center' })`); await sleep(400); await c.tap(legal); await sleep(1500);
};
const leave = async (name) => {
  await sleep(2500);
  const at = await where();
  let presses = 0;
  while (presses < 3 && /^\/(terms|privacy|legal)/.test((await where()).p)) { await press(); presses += 1; }
  const row = { name, at, presses, end: (await where()).p };
  result.cases.push(row); console.log('CASE', JSON.stringify(row));
};
try {
  await toLegal(); await tapText('/^Open Terms$/'); await c.waitFor(`document.querySelector('.legal-section')`, 20000); await leave('terms');
  await toLegal(); await tapText('/^Open Terms$/'); await c.waitFor(`document.querySelector('.legal-section')`, 20000);
  await tapText('/^Upcoming/'); await c.waitFor(`document.querySelector('.info-title-row h1')?.textContent === 'Upcoming updates'`, 20000); await leave('terms>upcoming');
  await toLegal(); await tapText('/^Open Privacy$/');
  await c.waitFor(`document.querySelector('.legal-section') && document.querySelector('.info-title-row h1')?.textContent === 'Privacy Policy'`, 20000);
  await sleep(2500);
  result.privacy = await c.evaluate(`({ path: location.pathname, title: document.querySelector('.info-title-row h1')?.textContent, updated: document.querySelector('.info-updated')?.textContent || null, notice: document.querySelector('.info-document-notice')?.innerText || null, sections: document.querySelectorAll('.legal-section').length })`);
  c.shot(`${OUT}/privacy.png`);
  console.log('privacy', JSON.stringify({ ...result.privacy, notice: result.privacy.notice?.slice(0, 160) }));
  await leave('privacy');
  result.legalRequests = c.log.filter(r => /legal/.test(r.path)).map(r => `${r.method} ${r.path} ${r.status}`);
  result.all409 = c.log.filter(r => r.status === 409).map(r => `${r.method} ${r.path}`);
  result.errors4xx5xx = c.log.filter(r => typeof r.status === 'number' && r.status >= 400).map(r => `${r.method} ${r.path} ${r.status}`);
} catch (error) { result.error = String(error); }
writeFileSync(`${OUT}/legal3.json`, JSON.stringify(result, null, 1));
console.log('LEGAL', JSON.stringify(result.legalRequests), '409', JSON.stringify(result.all409), '4xx/5xx', JSON.stringify(result.errors4xx5xx), result.error || '');
c.close();
