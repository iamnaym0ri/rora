// Read-only: build the sanitized evidence for the iPhone-timeout diagnosis from the pulled Railway logs (scratchpad only).
// Client IPs are replaced by role labels (no address, no hash); media object keys are truncated; no tokens are read here.
//   node evidence.mjs <logsDir> <outDir>
import fs from 'node:fs'; import crypto from 'node:crypto'; import path from 'node:path';
const [L, O] = process.argv.slice(2);
const read = (f) => fs.readFileSync(path.join(L, f), 'utf8').trim().split('\n').map(JSON.parse);
const tagOf = (ip) => crypto.createHash('sha256').update(ip).digest('hex').slice(0, 4);
// Role labels for the four client addresses seen, keyed locally by a short digest of the address. The map lives in a local
// file outside the repository (LABELS_FILE), so nothing derived from an address is committed.
const LABEL = JSON.parse(fs.readFileSync(process.env.LABELS_FILE, 'utf8'));
const label = (ip) => LABEL[tagOf(ip)] || 'other';
const kind = (r) => /iPhone/.test(r.clientUa) ? 'iPhone' : /Android/.test(r.clientUa) ? 'Android' : /Windows NT 10.0; Win64/.test(r.clientUa) ? 'Windows' : /^curl\//.test(r.clientUa) ? 'curl' : 'other';
const p = (r) => (r.path.startsWith('/media/v1/o/') ? '/media/v1/o/…' : r.path);
const http = [...read('http-A-1420-1520.jsonl'), ...read('http-B-1800-1950.jsonl')].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
const line = (r, prev) => `${r.timestamp.slice(11, 23)} ${(prev ? ((Date.parse(r.timestamp) - Date.parse(prev)) / 1000).toFixed(1) : '').padStart(6)} ${label(r.srcIp).padEnd(12)} ${r.method.padEnd(7)} ${p(r).slice(0, 52).padEnd(52)} ${r.httpStatus} ${String(r.totalDuration).padStart(7)}`;
function timeline(file, from, to, title) {
  const rows = http.filter((r) => kind(r) === 'iPhone' && r.timestamp >= from && r.timestamp < to);
  let prev = null; const out = [`# ${title}`, '# Railway edge log (httpLogs) of API deployment 9df352ba, iPhone user agent only. Columns: UTC time, seconds since previous', '# iPhone row, network path label, method, path (Railway logs carry no query string), status, total ms (SSE streams last up to 900000).', ''];
  for (const r of rows) { out.push(line(r, prev)); prev = r.timestamp; }
  out.push('', `# ${rows.length} rows`); fs.writeFileSync(path.join(O, file), out.join('\n') + '\n');
}
timeline('iphone-timeline-A-1438-1510.txt', '2026-10-20T14:38:00Z', '2026-10-20T15:10:00Z', 'Window A: iPhone requests 14:38-15:10Z (dialog captured 14:56:06.769Z, iOS return-guard.json)');
timeline('iphone-timeline-B-1900-1930.txt', '2026-10-20T19:00:00Z', '2026-10-20T19:30:00Z', 'Window B: iPhone requests 19:00-19:30Z (two dialogs; the second closed 19:23:33Z)');
// preflight bursts and the heartbeat preflight chain
const ip = http.filter((r) => kind(r) === 'iPhone');
const pf = ['# iPhone CORS preflight (OPTIONS) bursts: OPTIONS within 3 s of each other form one burst. "order" lists each preflight\'s path in arrival order (4 = home-v4, 6 = the iPhone\'s IPv6 path).', ''];
for (const [a, b, t] of [['2026-10-20T14:20', '2026-10-20T15:20', 'A'], ['2026-10-20T18:00', '2026-10-20T19:50', 'B']]) {
  const opt = ip.filter((r) => r.method === 'OPTIONS' && r.timestamp >= a && r.timestamp < b); const bursts = []; let cur = [];
  for (const r of opt) { if (cur.length && Date.parse(r.timestamp) - Date.parse(cur.at(-1).timestamp) > 3000) { bursts.push(cur); cur = []; } cur.push(r); } if (cur.length) bursts.push(cur);
  pf.push(`## window ${t} ${a.slice(11)}-${b.slice(11)}Z: ${opt.length} preflights in ${bursts.length} bursts`); let prevEnd = null;
  for (const g of bursts) { const gap = prevEnd ? ((Date.parse(g[0].timestamp) - Date.parse(prevEnd)) / 1000).toFixed(0) : ''; pf.push(`${g[0].timestamp.slice(11, 23)}  since previous burst ${String(gap).padStart(5)} s  n=${String(g.length).padStart(2)}  order ${g.map((r) => (label(r.srcIp) === 'home-v4' ? '4' : label(r.srcIp).startsWith('iphone-v6') ? '6' : '?')).join('')}  paths ${[...new Set(g.map((r) => r.path))].join(' ')}`); prevEnd = g.at(-1).timestamp; }
  pf.push('');
}
fs.writeFileSync(path.join(O, 'iphone-preflight-bursts.txt'), pf.join('\n'));
const hb = ['# iPhone presence heartbeat (POST every 60 s, MainShell.jsx) and its CORS preflight. The server sends Access-Control-Max-Age: 600,', '# and WebKit caps the preflight cache at 600 s, so a beat whose preflight is older than 600 s needs a new OPTIONS first.', ''];
for (const [a, b] of [['2026-10-20T14:38', '2026-10-20T15:10'], ['2026-10-20T19:00', '2026-10-20T19:30']]) {
  hb.push(`## ${a.slice(11)}-${b.slice(11)}Z`); let lastOpt = null, lastPost = null;
  for (const r of ip.filter((r) => r.path === '/rora/main/presence/heartbeat' && r.timestamp >= a && r.timestamp < b)) {
    if (r.method === 'OPTIONS') { lastOpt = r.timestamp; hb.push(`OPTIONS ${r.timestamp.slice(11, 23)} ${label(r.srcIp)}`); continue; }
    const gap = lastPost ? ((Date.parse(r.timestamp) - Date.parse(lastPost)) / 1000).toFixed(0) : '';
    hb.push(`POST    ${r.timestamp.slice(11, 23)} ${label(r.srcIp).padEnd(12)} ${r.httpStatus} ${String(r.totalDuration).padStart(4)} ms  since previous beat ${String(gap).padStart(4)} s  preflight age ${lastOpt ? ((Date.parse(r.timestamp) - Date.parse(lastOpt)) / 1000).toFixed(0) : '?'} s`); lastPost = r.timestamp;
  }
  hb.push('');
}
fs.writeFileSync(path.join(O, 'iphone-heartbeat-preflight-chain.txt'), hb.join('\n'));
// summary
const q = (a, x) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * x))] : null;
const win = (a, b) => http.filter((r) => r.timestamp >= a && r.timestamp < b);
const S = { generated_at_utc: new Date().toISOString(), deployment: '9df352ba-4d71-475d-8643-c57ab0c10e2e (R 1805fe28)', labels: { 'home-v4': 'one IPv4 address (the home connection) shared by the iPhone, a Windows PC (Chrome), macOS curl 8.7.1 (most likely the iMac) and this server', 'iphone-v6-a / iphone-v6-b': 'the iPhone\'s IPv6 address in window A / B (most likely cellular; nothing else on home-v4 ever used IPv6)', 'android-v6': 'the Android phone (IPv6 only)' }, windows: {} };
for (const [k, a, b] of [['A', '2026-10-20T14:20:00Z', '2026-10-20T15:20:00Z'], ['B', '2026-10-20T18:00:00Z', '2026-10-20T19:50:00Z']]) {
  const w = win(a, b), ns = w.filter((r) => !/realtime\/v1\/stream/.test(r.path));
  const st = {}; for (const r of w) st[r.httpStatus] = (st[r.httpStatus] || 0) + 1;
  const app = read(`app-${k}.jsonl`); const lv = {}; for (const r of app) { const l = (r.attributes || []).find((x) => x.key === 'level')?.value ?? r.severity; lv[l] = (lv[l] || 0) + 1; }
  S.windows[k] = { from: a, to: b, edgeRows: w.length, appRequestLines: app.filter((r) => /request (completed|aborted)/.test(r.message)).length, appLogLevels: lv, statuses: st, fiveXX: w.filter((r) => r.httpStatus >= 500).length,
    sseStreams: w.length - ns.length, nonStreamOver10s: ns.filter((r) => r.totalDuration > 10000).length, nonStreamMaxMs: Math.max(...ns.map((r) => r.totalDuration)),
    byClient: Object.fromEntries(['iPhone', 'Android', 'Windows'].map((c) => { const d = ns.filter((r) => kind(r) === c).map((r) => r.totalDuration).sort((x, y) => x - y); return [c, { nonStream: d.length, p50: q(d, 0.5), p95: q(d, 0.95), max: d.at(-1) }]; })),
    status499: w.filter((r) => r.httpStatus === 499).map((r) => ({ at: r.timestamp.slice(11, 23), client: kind(r), method: r.method, path: r.path, ms: r.totalDuration, detail: r.responseDetails })),
    iphoneEndpoints: Object.fromEntries(['/rora/main/verses/hub', '/rora/main/verses/metadata', '/rora/main/verses/likes', '/rora/main/presence/heartbeat'].map((pp) => { const rs = ns.filter((r) => kind(r) === 'iPhone' && r.path === pp && r.method !== 'OPTIONS'); const d = rs.map((r) => r.totalDuration).sort((x, y) => x - y); return [pp, { n: d.length, maxMs: d.at(-1) ?? null, p50: q(d, 0.5), statuses: rs.reduce((m, r) => (m[r.httpStatus] = (m[r.httpStatus] || 0) + 1, m), {}) }]; })),
    healthReads: w.filter((r) => r.path === '/health' && r.method === 'GET').map((r) => ({ at: r.timestamp.slice(11, 23), client: kind(r), path: label(r.srcIp), status: r.httpStatus, ms: r.totalDuration })) };
}
S.otherClientsDuringIphoneSilences = [['2026-10-20T19:10:48.2Z', '2026-10-20T19:11:47.8Z'], ['2026-10-20T19:20:54.1Z', '2026-10-20T19:23:52.0Z']].map(([a, b]) => { const w = win(a, b).filter((r) => !/realtime\/v1\/stream/.test(r.path)); const by = {}; for (const r of w) { const k = `${kind(r)} ${label(r.srcIp)}`; (by[k] ??= { n: 0, maxMs: 0, statuses: {} }); by[k].n++; by[k].maxMs = Math.max(by[k].maxMs, r.totalDuration); by[k].statuses[r.httpStatus] = (by[k].statuses[r.httpStatus] || 0) + 1; } return { from: a, to: b, byClient: by }; });
const m = JSON.parse(fs.readFileSync(path.join(L, 'metrics-api.json'), 'utf8')).metrics;
S.apiMetrics = Object.fromEntries(m.map((s) => [s.measurement, Object.fromEntries([['A 14:35-15:05', '14:35', '15:05'], ['B 19:00-19:30', '19:00', '19:30']].map(([n, a, b]) => { const v = s.values.filter((x) => { const t = new Date(x.ts * 1000).toISOString().slice(11, 16); return t >= a && t < b; }).map((x) => x.value); return [n, { samples: v.length, min: +Math.min(...v).toFixed(4), max: +Math.max(...v).toFixed(4) }]; }))]));
fs.writeFileSync(path.join(O, 'summary.json'), JSON.stringify(S, null, 2) + '\n');
console.log('ok', fs.readdirSync(O).join(' '));
