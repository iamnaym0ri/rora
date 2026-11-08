// Incoming call island on ONE line (owner, 8 Nov; PLATFORM-SWEEP 2.2.7 final additions).
//
//   node tests/fixtures/incomingCallOneLine227.browser.mjs      (from rora-frontend; Chromium via Playwright)
//
// The REAL IncomingCallIsland.jsx and incoming-call-island.css, bundled with esbuild and rendered by React 19 in
// Chromium; only the component's data and native seams are stubbed (auth, the two reads, the call context, the
// ring, media lifecycle, the session boundary, the router, the icon and the picture). The island appears through
// its own poll, so the measured line is the one its ref fitted. Proves, at 360, 384 and 414 px, for a short name
// and for the longest username Rora allows (30 characters, usernamePolicy.js; widest letters and a realistic one),
// voice and video:
//   * "{name} is calling" / "is video calling" and then ONLY the three animated dots, on one line inside the text
//     box: no wrap, no ellipsis, no clipping, no static "...", never under the pick-up button;
//   * the type is left exactly as styled when the line fits, and shrinks (dots with it) until it fits when not;
//   * a later width change refits (rotation / split screen).
// Writes the measured widths to the server's round-227 evidence. No network: every request is aborted.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ISLAND = resolve(ROOT, 'src/main/messages/notifications/IncomingCallIsland.jsx');
const CSS = readFileSync(resolve(ROOT, 'src/main/messages/notifications/incoming-call-island.css'), 'utf8');

const STUBS = {
  '../../../useAuth.js': `export function useAuth() { return { user: { id: 30 }, accountState: { status: 'active' } }; }`,
  '../../../axios.jsx': `export default { async get(url) {
      const caller = window.__caller;
      if (url.includes('/calls/incoming')) return { data: { available: true, calls: [{ sessionId: '901', threadId: '991',
        callerUserId: '28', video: caller.video, lifecycle: { state: 'ringing', serverNow: new Date().toISOString(),
        ringingUntil: new Date(Date.now() + 600000).toISOString() } }] } };
      return { data: { threads: [{ id: '991', participantProfiles: [{ id: '28', username: caller.username }] }] } };
    } };`,
  '../../../components/media/ProtectedImage.jsx': `import { createElement } from 'react';
    export default function ProtectedImage(props) { return createElement('span', { className: props.className }); }`,
  '../../utils/profileDefaults.js': `export const DEFAULT_PFP_URL = '';`,
  '../../../platform/sessionBoundary.js': `export const nativeSessionBoundary = { capture: () => 1, current: () => true,
    account: () => '30', onReset: () => () => {} };`,
  '../CallContext.js': `export function useCall() { return { callSession: null, callBusy: false, roomStatus: 'idle',
    answerIncomingCall: async () => {} }; }`,
  '../vc/lib/incomingRing.js': `export function createIncomingRing() { return { update() {}, stop() {}, reset() {} }; }`,
  '../../../platform/mediaLifecycle.js': `export const isMediaActive = () => true; export const observeMediaActivity = () => () => {};`,
  'react-router': `export const useLocation = () => ({ pathname: '/main/feed', search: '', hash: '', state: null });`,
  'lucide-react': `import { createElement } from 'react'; export const Phone = () => createElement('svg', { width: 21, height: 21 });`,
  './incoming-call-island.css': '',
};

const bundle = await build({
  stdin: {
    contents: `import { createElement } from 'react';
      import { createRoot } from 'react-dom/client';
      import IncomingCallIsland from ${JSON.stringify(ISLAND)};
      window.__mount = caller => { window.__caller = caller; createRoot(document.getElementById('root')).render(createElement(IncomingCallIsland)); };`,
    resolveDir: ROOT, loader: 'jsx',
  },
  bundle: true, write: false, format: 'iife', jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' },
  define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent',
  plugins: [{
    name: 'island-seams',
    setup(b) {
      b.onResolve({ filter: /.*/ }, args => (args.importer === ISLAND && args.path in STUBS
        ? { path: args.path, namespace: 'stub' } : undefined));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: STUBS[args.path], loader: 'jsx', resolveDir: ROOT }));
    },
  }],
});
const script = bundle.outputFiles[0].text;

const LONGEST = 30;
const CALLERS = [
  { label: 'short', username: 'ana' },
  { label: 'longest (30, widest letters)', username: 'W'.repeat(LONGEST) },
  { label: 'longest (30, realistic)', username: 'the_longest.allowed_username30' },
];
assert.equal(CALLERS[2].username.length, LONGEST);
assert.ok(CALLERS.every(c => /^[A-Za-z0-9_.]{3,30}$/.test(c.username)), 'every sample is an allowed username');

function measure() {
  const q = s => document.querySelector(s);
  const copy = q('.incoming-call-island-copy'), line = q('.incoming-call-island-line'), dots = q('.incoming-call-island-dots');
  const strong = line.querySelector('strong'), phrase = q('.incoming-call-island-phrase'), join = q('.incoming-call-island-join');
  const range = document.createRange(); range.selectNodeContents(phrase.firstChild);
  const r = el => el.getBoundingClientRect();
  const box = r(copy), l = r(line), d = r(dots), words = range.getBoundingClientRect(), name = r(strong), button = r(join);
  // The natural width: the same line, unfitted, in the same box.
  const probe = line.cloneNode(true); probe.removeAttribute('style'); probe.style.position = 'absolute'; probe.style.visibility = 'hidden';
  copy.appendChild(probe); const natural = probe.getBoundingClientRect().width; probe.remove();
  const inside = (a, b) => a.left >= b.left - 0.5 && a.right <= b.right + 0.5;
  const sameRow = el => el.getClientRects().length === 1;
  const styles = [copy, line, strong, phrase].map(el => getComputedStyle(el));
  return {
    text: line.textContent, nameText: strong.textContent, phraseText: phrase.firstChild.textContent,
    boxWidth: +box.width.toFixed(2), naturalWidth: +natural.toFixed(2), lineWidth: +l.width.toFixed(2),
    baseFontPx: parseFloat(getComputedStyle(copy).fontSize), fontPx: parseFloat(getComputedStyle(line).fontSize),
    inlineFontSize: line.style.fontSize, dotPx: parseFloat(getComputedStyle(dots.children[0]).width),
    oneLine: sameRow(strong) && range.getClientRects().length === 1 && l.height === 20
      && Math.abs((name.top + name.bottom) / 2 - (words.top + words.bottom) / 2) < 1 && d.top >= l.top - 1 && d.bottom <= l.bottom + 1,
    fits: inside(l, box) && inside(name, box) && inside(words, box) && inside(d, box),
    dotsAfterWords: d.left >= words.right - 0.5, clearOfButton: l.right <= button.left - 0.5,
    noEllipsis: styles.every(s => s.textOverflow !== 'ellipsis'), noClip: styles.every(s => s.overflowX === 'visible'),
    noStaticDots: !/\.\.\.|…/.test(line.textContent),
    dots: dots.children.length, dotAnimation: getComputedStyle(dots.children[0]).animationName,
  };
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
let externalRequests = 0;
await page.route('**/*', route => { externalRequests += 1; return route.abort(); });
const cases = [];
try {
  for (const width of [360, 384, 414]) for (const caller of CALLERS) for (const video of [false, true]) {
    await page.setViewportSize({ width, height: 800 });
    await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#111} ${CSS}</style><div id="root"></div>`);
    await page.addScriptTag({ content: script });
    await page.evaluate(c => window.__mount(c), { username: caller.username, video });
    await page.waitForFunction(() => document.querySelector('.incoming-call-island-line')?.textContent.includes(' is '));
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const m = await page.evaluate(measure);
    const where = JSON.stringify({ width, caller: caller.label, video, m });
    assert.equal(m.text, `@${caller.username} ${video ? 'is video calling' : 'is calling'}`, where);
    assert.equal(m.phraseText, video ? 'is video calling' : 'is calling', where);
    for (const key of ['oneLine', 'fits', 'dotsAfterWords', 'clearOfButton', 'noEllipsis', 'noClip', 'noStaticDots']) {
      assert.equal(m[key], true, `${key}: ${where}`);
    }
    assert.equal(m.dots, 3, where);
    assert.equal(m.dotAnimation, 'incoming-call-island-wave', where);
    if (m.naturalWidth <= m.boxWidth) {
      assert.equal(m.inlineFontSize, '', `unchanged when it fits: ${where}`);
      assert.equal(m.fontPx, m.baseFontPx, where);
      assert.equal(m.dotPx, 4, `the dots stay exactly as before: ${where}`);
    } else {
      assert.ok(m.fontPx < m.baseFontPx && m.lineWidth <= m.boxWidth + 0.5, `shrunk until it fits: ${where}`);
      assert.ok(m.boxWidth - m.lineWidth < 2, `shrunk no further than needed: ${where}`);
    }
    cases.push({ viewportPx: width, caller: caller.label, chars: caller.username.length + 1, video, ...m });
  }
  // A width change refits: mounted at 414, then the phone turns narrower.
  await page.setViewportSize({ width: 414, height: 800 });
  await page.setContent(`<!doctype html><style>body{margin:0} ${CSS}</style><div id="root"></div>`);
  await page.addScriptTag({ content: script });
  await page.evaluate(c => window.__mount(c), { username: CALLERS[2].username, video: true });
  await page.waitForFunction(() => document.querySelector('.incoming-call-island-line')?.textContent.includes(' is '));
  const wide = await page.evaluate(measure);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const narrow = await page.evaluate(measure);
  assert.equal(narrow.fits && narrow.oneLine && narrow.clearOfButton, true, JSON.stringify(narrow));
  assert.ok(narrow.boxWidth < wide.boxWidth && narrow.fontPx < wide.fontPx, JSON.stringify({ wide, narrow }));
  assert.equal(externalRequests, 0);
  const out = resolve(ROOT, '../docs/reports/platform-sweep-2026-10/server/evidence/round-227/island-one-line.json');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify({
    proof: 'Chromium (Playwright) render of the real IncomingCallIsland.jsx + incoming-call-island.css under React 19; data and native seams stubbed; not a device proof',
    chromium: browser.version(), longestUsername: LONGEST, externalRequests, cases,
    refit: { from: { viewportPx: 414, boxWidth: wide.boxWidth, fontPx: wide.fontPx }, to: { viewportPx: 360, boxWidth: narrow.boxWidth, fontPx: narrow.fontPx, fits: narrow.fits } },
  }, null, 2)}\n`);
  process.stdout.write(`${cases.length} one-line island checks + 1 refit passed; ${externalRequests} external requests\n`);
  for (const c of cases) {
    process.stdout.write(`${c.viewportPx}px ${c.video ? 'video' : 'voice'} ${c.caller.padEnd(28)} box ${c.boxWidth} natural ${c.naturalWidth} -> line ${c.lineWidth} at ${c.fontPx}px (base ${c.baseFontPx}px, dots ${c.dotPx}px)\n`);
  }
} finally { await browser.close(); }
