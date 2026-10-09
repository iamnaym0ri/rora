// Investigate only geometry flagged by independent-ui.json; no UI actions.
import { execFileSync } from 'node:child_process';
import { writeFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { attach, ADB } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/cdp.mjs';
const outFile = new URL('./layout-detail.json', import.meta.url);
if (existsSync(outFile)) throw new Error('Evidence path already exists');
process.env.ANDROID_SERIAL = 'R5GL54K932P';
const adb = (...args) => execFileSync(ADB, ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 15000 });
assert.equal(adb('forward', '--list').trim(), '');
let session;
const out = { startedAtUtc: new Date().toISOString() };
try {
  session = await attach({ start: false });
  assert.equal(await session.eval('document.hidden'), true);
  out.detail = await session.eval(`(() => {
    const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const brief = (el) => { const cs = getComputedStyle(el); return { tag: el.tagName, classes: String(el.className?.baseVal ?? el.className).slice(0, 180), rect: rect(el), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, overflowX: cs.overflowX, overflowY: cs.overflowY, transform: cs.transform, border: cs.borderWidth, padding: cs.padding, tabIndex: el.tabIndex, role: el.getAttribute('role'), ariaHidden: el.getAttribute('aria-hidden'), inert: el.inert, pseudoBefore: getComputedStyle(el, '::before').content, pseudoAfter: getComputedStyle(el, '::after').content }; };
    const items = [...document.querySelectorAll('button')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (el.scrollWidth > el.clientWidth + 1 || r.x < -1 || r.right > innerWidth + 1); });
    return { route: location.pathname, hidden: document.hidden, items: items.map((el) => { let p = el.parentElement; const ancestors = []; for (let i = 0; p && i < 7; i++, p = p.parentElement) ancestors.push(brief(p)); return { element: brief(el), children: [...el.children].map(brief), ancestors }; }) };
  })()`);
  out.settingsChanged = false; out.navigationPerformed = false;
} catch (error) { out.error = 'Geometry inspection failed (private details omitted)'; process.exitCode = 1; }
finally { session?.close(); adb('forward', '--remove', 'tcp:9222'); out.finishedAtUtc = new Date().toISOString(); out.forwardRemoved = true; writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n'); }
process.stdout.write(JSON.stringify({ error: out.error || null, items: out.detail?.items.map((item) => ({ classes: item.element.classes, rect: item.element.rect, overflowX: item.element.overflowX, children: item.children.map((child) => ({ classes: child.classes, rect: child.rect })), ancestors: item.ancestors.map((parent) => ({ classes: parent.classes, overflowX: parent.overflowX, transform: parent.transform, ariaHidden: parent.ariaHidden, inert: parent.inert })) })) }) + '\n');
