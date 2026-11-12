// Read-only timeline of OAuth / handoff / connector requests on one API deployment. Safe fields only:
// time, message, provider, intent, booleans, response status, route TEMPLATE (never the path), err type/code.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [id, start, end] = process.argv.slice(2);
const u = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user;
const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: 'Bearer ' + (u.accessToken || u.token), 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query($d:String!,$l:Int,$s:DateTime,$e:DateTime){deploymentLogs(deploymentId:$d,limit:$l,startDate:$s,endDate:$e){timestamp message attributes{key value}}}', variables: { d: id, l: 5000, s: start, e: end } }) });
const logs = (await r.json()).data.deploymentLogs;
const j = (v) => { try { return JSON.parse(v); } catch { return v; } };
const ROUTE = /auth|oauth|mobile|connect|disconnect|identit|provider|login|register|signup|session|redeem|handoff|attempt|cancel|complete|eligib/i;
for (const l of logs) {
  const a = Object.fromEntries((l.attributes || []).map(({ key, value }) => [key, j(value)]));
  const t = l.timestamp.slice(11, 23);
  if (/^OAuth|Processing OAuth/.test(l.message)) {
    const o = { provider: a.provider, intent: a.intent, hasCode: a.hasCode, hasState: a.hasState, emailPresent: a.emailPresent, sessionUser: a.sessionUserPresent ?? (a.sessionUserId != null ? !!a.sessionUserId : undefined), origin: typeof a.origin === 'string' ? (a.origin.match(/^https?:\/\/([^/]+)/)?.[1] ?? a.origin.slice(0, 20)) : a.origin };
    console.log(t, l.message.padEnd(26), JSON.stringify(o));
  } else if (/request (completed|errored|aborted)/.test(l.message)) {
    const route = a.route ?? a.req?.route;
    if (route && ROUTE.test(String(route))) console.log(t, (a.req?.method || '') + ' ' + route, a.res?.statusCode, a.err ? JSON.stringify({ type: a.err.type, code: a.err.code }) : '');
  } else if (/Disconnect|Mobile trial|handoff|link/i.test(l.message)) console.log(t, l.message, JSON.stringify({ provider: a.provider, errType: a.err?.type, errCode: a.err?.code }));
}
