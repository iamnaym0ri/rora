// #2744 evidence: Forgot password (served bundle still loaded) with the flow's arrow; then Back x2 to the profile.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { adb, connect, sleep, ADB } from './l04cdp.mjs';
const c = await connect();
try {
  const entry = await c.evaluate(`[...document.scripts].map(s => s.src).filter(s => /index-/.test(s)).map(s => s.split('/').pop()).join(',')`);
  console.log('ENTRY', entry);
  if (!/cD9eULl/.test(entry)) throw new Error('not the served bundle');
  const addRow = `[...document.querySelectorAll('button')].find((b) => /Create or log into existing account/i.test(b.textContent || ''))`;
  if (!(await c.evaluate(`!!(${addRow})`))) { await c.tap(`document.querySelector('button.main-mobile-title-switch')`); await sleep(1400); }
  await c.tap(addRow); await sleep(1800);
  await c.tap(`[...document.querySelectorAll('a[href="/forgot-password"]')].find((a) => a.getBoundingClientRect().width > 0)`); await sleep(2500);
  console.log('AT', await c.evaluate('location.pathname'), 'arrow', await c.evaluate(`JSON.stringify(document.querySelector('.account-switch-add-back')?.getBoundingClientRect())`));
  writeFileSync('C:/rw/fp-ev/forgot-arrow-served.png', execFileSync(ADB, ['-s', 'R5GL54K932P', 'exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
  for (let i = 0; i < 2; i += 1) { if (!c.front()) throw new Error('not front'); adb('shell', 'input', 'keyevent', '4'); await sleep(1600); }
  console.log('END', (await c.evaluate('location.pathname')).replace(/^\/profile\/[^/]+/, '/profile/<own>'));
} finally { c.close(); }
