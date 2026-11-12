// Read-only: Google OAuth outcomes per API deployment (counts only; safe fields: provider, intent, bucket, failure code).
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const u = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user;
const gql = async (query, variables) => { const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: 'Bearer ' + (u.accessToken || u.token), 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) }); const b = await r.json(); if (b.errors) throw Error(b.errors[0].message); return b.data; };
const j = (v) => { try { return JSON.parse(v); } catch { return v; } };
for (const id of process.argv.slice(2)) {
  let logs = [];
  try { logs = (await gql('query($d:String!,$f:String){deploymentLogs(deploymentId:$d,filter:$f,limit:5000){timestamp message attributes{key value}}}', { d: id, f: 'OAuth' })).deploymentLogs || []; } catch (e) { console.log(id.slice(0, 8), 'logs unavailable:', e.message); continue; }
  const c = {};
  for (const l of logs) {
    const a = Object.fromEntries((l.attributes || []).map(({ key, value }) => [key, j(value)]));
    if (!/OAuth|oauth/.test(l.message)) continue;
    const k = `${l.message} | provider=${a.provider ?? '-'} intent=${a.intent ?? '-'}${a.code ? ' code=' + a.code : ''}${a.err?.type ? ' err=' + a.err.type : ''}`;
    c[k] = (c[k] || 0) + 1;
  }
  console.log('==', id.slice(0, 8), 'lines', logs.length, logs[0]?.timestamp?.slice(0, 16) ?? '', '→', logs.at(-1)?.timestamp?.slice(0, 16) ?? '');
  for (const [k, n] of Object.entries(c).sort()) if (/google|connect|failed/i.test(k)) console.log('  ', n, k);
}
