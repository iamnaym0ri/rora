import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [id, start, end] = process.argv.slice(2);
const u = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user;
const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: 'Bearer ' + (u.accessToken || u.token), 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query($d:String!,$l:Int,$s:DateTime,$e:DateTime){deploymentLogs(deploymentId:$d,limit:$l,startDate:$s,endDate:$e){message attributes{key}}}', variables: { d: id, l: 5000, s: start, e: end } }) });
const logs = (await r.json()).data.deploymentLogs; const m = new Map();
for (const l of logs) { const k = l.message.slice(0, 60); const s = m.get(k) || new Set(); (l.attributes || []).forEach((a) => s.add(a.key)); m.set(k, s); }
for (const [k, s] of m) if (/OAuth|request|Disconnect|Protected/.test(k)) console.log(k, '=>', [...s].join(','));
