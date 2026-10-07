// Phase 8B media window, A7 on a phone: the A16 (mr.jj) as the RECIPIENT of media the owner sends from the website as
// @rora in conversation 210. Rora goes to the background first (Home), so its conversation is closed on the phone.
// Polls Android's notification list for Rora's records only and logs, for each new or updated one: when this laptop
// first saw it, the record's own times (post/creation/interruption), its channel and group, and the LENGTHS of its
// title and text (never the words). Read with the server's createdAt/visibleAt for the same messages (mw-case.mjs
// recipient-check) to show no push before release and exactly one after it.
// Usage: node mw-push-watch.mjs <out.json> [--minutes=90] [--every=500]
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { ADB } from './cdp.mjs';

const OUT = process.argv[2];
const opt = (n, d) => Number((process.argv.find((a) => a.startsWith(`--${n}=`)) || `--${n}=${d}`).split('=')[1]);
const MINUTES = opt('minutes', 90);
const EVERY = opt('every', 500);
const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
const sh = (cmd) => { try { return execFileSync(ADB, ['shell', cmd], { encoding: 'utf8', env, maxBuffer: 32 * 1024 * 1024 }); } catch (e) { return e.stdout || ''; } };
const out = { started: new Date().toISOString(), minutes: MINUTES, everyMs: EVERY, events: [], polls: 0 };
const save = () => writeFileSync(OUT, JSON.stringify(out, null, 1));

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
execFileSync(ADB, ['shell', 'input', 'keyevent', '3'], { env }); // Home: Rora to the background
out.homeAt = new Date().toISOString();
save();
while (Date.now() < tEnd) {
  const dump = sh("dumpsys notification | grep -E -A 60 'NotificationRecord\\(.*pkg=com.rorasocial.app' || true");
  out.polls += 1;
  const now = new Date().toISOString();
  const recs = records(dump);
  for (const r of recs) {
    const sig = JSON.stringify([r.times, r.titleLength, r.textLength]);
    if (!known.has(r.key)) { known.set(r.key, sig); out.events.push({ firstSeenAt: now, kind: 'new', ...r }); console.log(now, 'new', JSON.stringify(r)); save(); }
    else if (known.get(r.key) !== sig) { known.set(r.key, sig); out.events.push({ firstSeenAt: now, kind: 'updated', ...r }); console.log(now, 'updated', JSON.stringify(r)); save(); }
  }
  for (const k of [...known.keys()]) if (!recs.some((r) => r.key === k)) { known.delete(k); out.events.push({ firstSeenAt: now, kind: 'removed', key: k }); console.log(now, 'removed', k); save(); }
  if (out.polls % 120 === 0) save();
  await new Promise((r) => setTimeout(r, EVERY));
}
out.ended = new Date().toISOString();
save();
