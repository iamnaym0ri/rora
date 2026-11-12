// Read-only: the API deployment's log lines that match a pattern, reduced to safe fields only.
// Prints time, level, context, message text, err.type/err.code/err.message (scrubbed again), provider name, status, route.
// Never prints user ids, usernames, emails, tokens, provider ids, URLs.
// usage: RAIL_TOKEN=cli node safe-logs.mjs <deploymentId> <startIso> <endIso|now> [filter]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [id, start, end, filter = ''] = process.argv.slice(2);
const u = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user;
const token = u.accessToken || u.token;
const gql = async (query, variables) => { const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) }); const b = await r.json(); if (b.errors) throw Error(b.errors[0].message); return b.data; };
const scrub = (s) => s == null ? undefined : String(s).replace(/(?:https?|wss?):\/\/\S+/gi, '[url]').replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[uuid]').replace(/[A-Za-z0-9+/_=-]{20,}/g, '[opaque]').replace(/\d{4,}/g, '[n]').slice(0, 300);
const SAFE = new Set(['level', 'context', 'msg', 'provider', 'statusCode', 'status', 'code', 'reason', 'outcome', 'intent', 'mode', 'stage', 'step', 'phase', 'kind']);
const q = 'query($d:String!,$f:String,$l:Int,$s:DateTime,$e:DateTime){deploymentLogs(deploymentId:$d,filter:$f,limit:$l,startDate:$s,endDate:$e){timestamp message severity attributes{key value}}}';
const logs = (await gql(q, { d: id, f: filter || null, l: 5000, s: start, e: end === 'now' ? new Date().toISOString() : end })).deploymentLogs || [];
const rows = logs.map((l) => {
  const a = Object.fromEntries((l.attributes || []).map(({ key, value }) => [key, value]));
  const o = { at: l.timestamp, sev: l.severity, msg: scrub(l.message) };
  for (const [k, v] of Object.entries(a)) {
    if (SAFE.has(k)) o[k] = scrub(typeof v === 'string' ? v.replace(/^"|"$/g, '') : v);
    if (k === 'err' || k === 'error') { try { const e = JSON.parse(v); o.err = { type: scrub(e.type), code: scrub(e.code), message: scrub(e.message), frames: (e.frames || []).slice(0, 4) }; } catch { o.err = scrub(v); } }
  }
  return o;
});
const seen = new Map();
for (const r of rows) { const k = JSON.stringify({ ...r, at: undefined }); const s = seen.get(k) || { ...r, n: 0, last: r.at }; s.n++; s.last = r.at; seen.set(k, s); }
console.log(JSON.stringify({ deploymentId: id.slice(0, 8), lines: logs.length, first: logs[0]?.timestamp, last: logs.at(-1)?.timestamp, distinct: [...seen.values()] }, null, 1));
