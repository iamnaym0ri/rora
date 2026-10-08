// Phase 8B media window, A7 on a phone: the A16 (mr.jj) as the RECIPIENT of media the owner sends from the website as
// @rora in conversation 210. Rora goes to the background first (Home), so its conversation is closed on the phone.
// Polls Android's notification list for Rora's records only and logs, for each new or updated one: when this laptop
// first saw it, the record's own times (post/creation/interruption), its channel and group, and the LENGTHS of its
// title and text (never the words). Read with the server's createdAt/visibleAt for the same messages (mw-case.mjs
// recipient-check) to show no push before release and exactly one after it.
// C7: only after C7_LIVE and owner START C7-A. --dry-run checks arguments without a device action.
// Usage: node mw-push-watch.mjs <out.json> --window=C7-A --serial=R5GL54K932P --stop-file=<path> [--minutes=10] [--every=500]
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ADB } from './cdp.mjs';

const OUT = process.argv[2];
const opt = (n, d) => Number((process.argv.find((a) => a.startsWith(`--${n}=`)) || `--${n}=${d}`).split('=')[1]);
const MINUTES = opt('minutes', 10);
const EVERY = opt('every', 500);
const arg = (name) => process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const SERIAL = arg('serial');
const STOP = arg('stop-file');
if (!OUT || OUT.startsWith('--') || !SERIAL || !/^[a-zA-Z0-9._:-]+$/.test(SERIAL) || !STOP || arg('window') !== 'C7-A') throw new Error('Require output, serial, stop-file and window=C7-A');
if (!Number.isFinite(MINUTES) || MINUTES <= 0 || MINUTES > 90 || !Number.isFinite(EVERY) || EVERY < 250 || EVERY > 5000) throw new Error('Require 0 < minutes <= 90 and 250 <= every <= 5000');
if (path.resolve(OUT) === path.resolve(STOP) || existsSync(OUT) || existsSync(STOP)) throw new Error('Use distinct, unused output and stop paths');
if (process.argv.includes('--dry-run')) {
  process.stdout.write(JSON.stringify({ valid: true, minutes: MINUTES, everyMs: EVERY, serial: SERIAL, deviceAccessed: false }) + '\n');
  process.exit(0);
}
const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const device = (...args) => execFileSync(ADB, ['-s', SERIAL, ...args], { encoding: 'utf8', env, timeout: 10000, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const sh = (cmd) => device('shell', cmd);
const out = { started: new Date().toISOString(), window: 'C7-A', serial: SERIAL, minutes: MINUTES, everyMs: EVERY, readyAt: null, baseline: [], events: [], polls: 0 };
const save = () => writeFileSync(OUT, JSON.stringify(out, null, 1));
const emit = (value) => process.stdout.write(JSON.stringify(value) + '\n');

function records(dump) {
  const found = [];
  const blocks = dump.split(/\n(?=\s*NotificationRecord\()/);
  for (const b of blocks) {
    if (!/NotificationRecord\(.*pkg=com\.rorasocial\.app/.test(b)) continue;
    const head = b.split('\n')[0];
    const key = (/key=([^\s:]+)/.exec(head) || [])[1] || null;
    const times = {};
    for (const m of b.matchAll(/\b(\w*(?:Time|time)\w*|when)=(\d{10,13})\b/g)) times[m[1]] = Number(m[2]);
    const len = (field) => {
      const m = new RegExp(`${field.replace('.', '\\.')}=([^\\n]*)`).exec(b);
      if (!m) return null;
      const v = m[1].trim();
      const r = /^(?:String|SpannableString)\s*\((\d+)\)/.exec(v);
      return r ? Number(r[1]) : v.length; // a length only, never the words
    };
    found.push({ key, channel: (/channel=([^\s)]+)/.exec(b) || [])[1] || null, group: (/(?:mGroupKey|groupKey)=([^\s]+)/.exec(b) || [])[1] || null,
      times, titleLength: len('android.title'), textLength: len('android.text'), seen: /seen=true/.test(b) || undefined });
  }
  return found;
}

const known = new Map();
const tEnd = Date.now() + MINUTES * 60000;
let stopReason = null;
process.on('SIGINT', () => { stopReason = 'SIGINT'; });
process.on('SIGTERM', () => { stopReason = 'SIGTERM'; });
try {
if (device('get-state').trim() !== 'device') throw new Error('Device is not authorized');
device('shell', 'input', 'keyevent', '3'); // Home: Rora to the background
out.homeAt = new Date().toISOString();
save();
while (Date.now() < tEnd && !stopReason && !existsSync(STOP)) {
  const dump = sh("dumpsys notification | grep -E -A 60 'NotificationRecord\\(.*pkg=com.rorasocial.app' || true");
  out.polls += 1;
  const now = new Date().toISOString();
  const recs = records(dump);
  if (!out.readyAt) {
    out.baseline = recs;
    for (const r of recs) known.set(r.key, JSON.stringify([r.times, r.titleLength, r.textLength]));
    out.readyAt = now;
    save();
    emit({ status: 'C7_A_ANDROID_WATCHER_READY', at: now, serial: SERIAL, baselineRecords: recs.length });
  }
  for (const r of recs) {
    const sig = JSON.stringify([r.times, r.titleLength, r.textLength]);
    if (!known.has(r.key)) { known.set(r.key, sig); out.events.push({ firstSeenAt: now, kind: 'new', ...r }); emit({ at: now, kind: 'new', ...r }); save(); }
    else if (known.get(r.key) !== sig) { known.set(r.key, sig); out.events.push({ firstSeenAt: now, kind: 'updated', ...r }); emit({ at: now, kind: 'updated', ...r }); save(); }
  }
  for (const k of [...known.keys()]) if (!recs.some((r) => r.key === k)) { known.delete(k); out.events.push({ firstSeenAt: now, kind: 'removed', key: k }); emit({ at: now, kind: 'removed', key: k }); save(); }
  if (out.polls % 120 === 0) save();
  await new Promise((r) => setTimeout(r, EVERY));
}
out.stopReason = stopReason || (existsSync(STOP) ? 'owner stop file' : 'deadline');
} catch (error) {
  out.error = { code: error.code || 'collector_failed', message: 'Collector stopped; investigate device/tool state before restarting.' };
  out.stopReason = 'error';
  process.exitCode = 1;
} finally {
out.ended = new Date().toISOString();
save();
}
