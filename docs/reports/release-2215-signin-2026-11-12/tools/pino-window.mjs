// Read-only: the app's own request log lines (pino-http) in a window: end time, response time, method, route TEMPLATE, status.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [id, start, end] = process.argv.slice(2);
const u = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user;
const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: 'Bearer ' + (u.accessToken || u.token), 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query($d:String!,$l:Int,$s:DateTime,$e:DateTime){deploymentLogs(deploymentId:$d,limit:$l,startDate:$s,endDate:$e){timestamp message attributes{key value}}}', variables: { d: id, l: 5000, s: new Date(Date.parse(start) - 60000).toISOString(), e: new Date(Date.parse(end) + 60000).toISOString() } }) });
const logs = (await r.json()).data.deploymentLogs;
const j = (v) => { try { return JSON.parse(v); } catch { return v; } };
const rows = [];
for (const l of logs) {
  if (!/^request /.test(l.message)) continue;
  const a = Object.fromEntries((l.attributes || []).map(({ key, value }) => [key, j(value)]));
  const endAt = Date.parse(a.time); const ms = Number(a.responseTime);
  if (!(endAt >= Date.parse(start) - 5000 && endAt <= Date.parse(end))) continue;
  rows.push({ start: new Date(endAt - ms).toISOString().slice(11, 23), end: new Date(endAt).toISOString().slice(11, 23), ms, m: a.req?.method, route: a.route ?? a.req?.route ?? '(no route)', status: a.res?.statusCode, msg: l.message.slice(8) });
}
rows.sort((x, y) => x.start.localeCompare(y.start));
for (const x of rows) console.log(x.start, '→', x.end, String(x.ms).padStart(6), (x.m || '').padEnd(6), String(x.route).padEnd(40), x.status, x.msg);
