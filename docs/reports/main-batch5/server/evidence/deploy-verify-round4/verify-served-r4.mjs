// MAIN-B5 round 4 deploy verification (server, read-only; GET only, no redirects followed).
// On both hosts: index.html, then the JS/CSS graph followed from the served bytes (as round 3's w1-assets.mjs),
// every graph asset fetched from BOTH hosts and compared byte for byte. Then the round-4 modal checks on the served
// entry CSS, the absence of the resume box and the triangle wrapper anywhere, and the absence of R4's five fixture
// markers (read from R4's own verifier) in every served file, including the unhashed public files.
//   node verify-served-r4.mjs <R4 worktree> <R4 commit> <out.json>
import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const [wt, r4, out] = process.argv.slice(2);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Rora-MainB5-Round4-deploy-verify/1' }, redirect: 'manual', signal: AbortSignal.timeout(30000) }); return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }; };
const hosts = ['https://rorasocial.com', 'https://app.rorasocial.com'];
const checks = []; const check = (name, ok, detail) => { checks.push({ name, ok: !!ok, detail }); };

// Fixture markers, from R4's committed verifier (not retyped).
const verifier = execFileSync('git', ['-C', wt, 'show', `${r4}:rora-frontend/tests/fixtures/verify-service-notice-release.mjs`]).toString();
const markers = JSON.parse(verifier.match(/const forbidden = (\[[^\]]*\]);/)[1].replaceAll("'", '"'));

const html = {};
for (const h of hosts) { const r = await get(h + '/'); html[h] = { status: r.status, type: r.type, sha256: sha(r.buf), bytes: r.buf.length, buf: r.buf, text: r.buf.toString('utf8') }; }
check('index.html 200 on both hosts', hosts.every((h) => html[h].status === 200), hosts.map((h) => `${h} ${html[h].status}`).join('; '));
check('index.html identical on both hosts', html[hosts[0]].sha256 === html[hosts[1]].sha256, `${html[hosts[0]].sha256} / ${html[hosts[1]].sha256}`);

const refs = (text) => [...new Set([...text.matchAll(/["'(`]\.?\.?\/?(?:assets\/)?([A-Za-z0-9_.-]+\.(?:js|css))["')`]/g)].map((m) => m[1]))];
const seed = [...new Set([...html[hosts[0]].text.matchAll(/\/assets\/([A-Za-z0-9_.-]+\.(?:js|css))/g)].map((m) => m[1]))];
const seen = new Map(); const queue = [...seed];
while (queue.length) {
  const name = queue.shift(); if (seen.has(name)) continue;
  const a = await get(`${hosts[0]}/assets/${name}`);
  const isAsset = a.status === 200 && /javascript|css/.test(a.type || '');
  const entry = { status: a.status, type: a.type, bytes: a.buf.length, sha256: sha(a.buf), asset: isAsset };
  if (isAsset) { const b = await get(`${hosts[1]}/assets/${name}`); entry.otherHost = { status: b.status, sha256: sha(b.buf) }; entry.buf = a.buf; }
  seen.set(name, entry);
  if (isAsset && name.endsWith('.js')) for (const n of refs(a.buf.toString('utf8'))) if (!seen.has(n) && /\.(js|css)$/.test(n) && /-[A-Za-z0-9_-]{6,}\.(js|css)$/.test(n)) queue.push(n);
}
const assets = [...seen].filter(([, v]) => v.asset).sort(([x], [y]) => x.localeCompare(y));
const entryJs = seed.find((n) => /^index-.*\.js$/.test(n)); const entryCss = seed.find((n) => /^index-.*\.css$/.test(n));
check('graph assets all byte-identical on both hosts', assets.every(([, v]) => v.otherHost.status === 200 && v.otherHost.sha256 === v.sha256), `${assets.length} assets (${assets.filter(([n]) => n.endsWith('.js')).length} JS, ${assets.filter(([n]) => n.endsWith('.css')).length} CSS); non-assets referenced: ${[...seen].filter(([, v]) => !v.asset).length}`);

// Round-4 modal on the served entry CSS.
const css = seen.get(entryCss).buf.toString('utf8');
const rules = (re) => [...css.matchAll(re)].map((m) => m[0]);
const dialog = rules(/\.rora-service-dialog\{[^}]*\}/g).find((r) => r.includes('background')) || '';
const icon = rules(/\.rora-service-icon\{[^}]*\}/g)[0] || '';
const button = rules(/\.rora-service-actions button\{[^}]*\}/g)[0] || '';
const focus = rules(/\.rora-service-actions button:focus-visible\{[^}]*\}/g)[0] || '';
check('dialog: background #000, border 1px solid #FFFFFF, color #fff', /background:#000[;}]/.test(dialog) && /border:1px solid #FFFFFF/i.test(dialog) && /color:#fff[;}]/i.test(dialog), dialog);
check('icon: color #d83a7b', /color:#d83a7b/i.test(icon), icon);
check('buttons: black, 1px white border, white text', /background:#000[;}]/.test(button) && /border:1px solid #FFFFFF/i.test(button) && /color:#fff[;}]/i.test(button), button);
check('focus ring #D83A7B', /outline:2px solid #D83A7B/i.test(focus), focus);
const modalRules = rules(/\.rora-service-(?:layer|dialog|icon|actions|warning)[^{]*\{[^}]*\}/g);
const old = ['19191f', '393943', '302b39', '46414f', 'bcb8c9', 'd0cbd8', 'cab4ff'];
const oldHits = old.filter((c) => modalRules.some((r) => r.toLowerCase().includes('#' + c)));
check("none of R's old colours in the modal's rules", oldHits.length === 0, `${modalRules.length} modal rules read; old colours found: ${oldHits.join(',') || 'none'}`);

// Absences everywhere: resume box, triangle wrapper, fixture markers.
const publicFiles = ['/fonts/rora-fonts.css', '/.well-known/apple-app-site-association', '/.well-known/assetlinks.json', '/_postponed_avatars/catalog.json'];
const scanned = [];
for (const h of hosts) scanned.push({ file: `${h}/`, buf: html[h].buf, status: html[h].status });
for (const [n, v] of assets) scanned.push({ file: `assets/${n}`, buf: v.buf, status: v.status });
for (const h of hosts) for (const p of publicFiles) { const r = await get(h + p); scanned.push({ file: h + p, buf: r.buf, status: r.status }); }
const find = (needle) => scanned.filter((s) => s.buf.includes(Buffer.from(needle))).map((s) => s.file);
for (const n of ['rora-service-resume', 'rora-service-warning']) { const f = find(n); check(`${n} nowhere served`, f.length === 0, f.length ? f.join(', ') : `absent from ${scanned.length} files`); }
const markerHits = markers.map((m) => [m, find(m)]).filter(([, f]) => f.length);
check('R4 fixture markers absent from every served file', markerHits.length === 0, markerHits.length ? JSON.stringify(markerHits) : `${markers.length} markers, ${scanned.length} files (all ${scanned.every((s) => s.status === 200) ? '200' : 'NOT all 200'})`);
check('positive: new dialog string in served entry CSS', css.includes('border:1px solid #FFFFFF;border-radius:22px;background:#000'), entryCss);

const lines = assets.map(([n, v]) => `${v.sha256}  assets/${n}`);
const result = { at_utc: new Date().toISOString(), r4, markers,
  html: Object.fromEntries(hosts.map((h) => [h, { status: html[h].status, type: html[h].type, sha256: html[h].sha256, bytes: html[h].bytes }])),
  entryJs, entryJsSha256: seen.get(entryJs)?.sha256, entryCss, entryCssSha256: seen.get(entryCss)?.sha256,
  assetCount: assets.length, receiptSha256: sha(lines.join('\n') + '\n'),
  served: { dialog, icon, button, focus },
  checks, pass: checks.filter((c) => c.ok).length, fail: checks.filter((c) => !c.ok).length, files: lines };
fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'} ${c.name} | ${c.detail}`);
console.log(`entry ${entryJs} ${result.entryJsSha256}; css ${entryCss} ${result.entryCssSha256}; assets ${assets.length}; receipt ${result.receiptSha256}`);
console.log(`TOTAL pass=${result.pass} fail=${result.fail}`);
process.exit(result.fail ? 1 : 0);
