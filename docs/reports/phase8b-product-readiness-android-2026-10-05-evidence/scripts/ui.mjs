// Android system UI (permission dialogs, photo picker, camera, document chooser) for the A16 harness: uiautomator
// dump, node lookup by text / content-desc / resource-id / package, tap at a node's centre. The dump stays on the
// phone and in memory only (it can contain on-screen text) and is deleted by cleanup(); callers log the matched
// system controls, never the dump.
import { execFileSync } from 'node:child_process';
import { ADB } from './cdp.mjs';

const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const run = (...args) => execFileSync(ADB, args, { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
const DUMP = '/sdcard/wm1-ui.xml';

export function nodes() {
  try { run('shell', 'uiautomator', 'dump', DUMP); } catch { return []; }
  const xml = run('shell', 'cat', DUMP);
  const out = [];
  for (const m of xml.matchAll(/<node [^>]*?>/g)) {
    const a = {};
    for (const kv of m[0].matchAll(/([\w-]+)="([^"]*)"/g)) a[kv[1]] = kv[2];
    const b = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(a.bounds || '');
    if (b) { a.cx = Math.round((+b[1] + +b[3]) / 2); a.cy = Math.round((+b[2] + +b[4]) / 2); a.w = +b[3] - +b[1]; a.h = +b[4] - +b[2]; }
    out.push(a);
  }
  return out;
}
export const find = (pred) => nodes().filter(pred);
export const byText = (re) => (n) => re.test(n.text || '') || re.test(n['content-desc'] || '');
export const byId = (re) => (n) => re.test(n['resource-id'] || '');
export const tap = (n) => run('shell', 'input', 'tap', String(n.cx), String(n.cy));
export const key = (code) => run('shell', 'input', 'keyevent', String(code));
export const top = () => (/topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(run('shell', 'dumpsys activity activities | grep -m1 topResumedActivity')) || [])[1] || null;
export const packages = () => [...new Set(nodes().map((n) => n.package).filter(Boolean))];
export const brief = (n) => n && { text: (n.text || '').slice(0, 40), desc: (n['content-desc'] || '').slice(0, 40), id: (n['resource-id'] || '').split('/').pop(), pkg: n.package, at: [n.cx, n.cy] };
export async function waitFor(pred, ms = 8000) {
  const t = Date.now();
  while (Date.now() - t < ms) { const hit = find(pred); if (hit.length) return hit; await new Promise((r) => setTimeout(r, 400)); }
  return [];
}
export function cleanup() { try { run('shell', 'rm', '-f', DUMP); } catch { /* gone */ } }
