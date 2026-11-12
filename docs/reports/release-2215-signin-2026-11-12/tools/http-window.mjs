// Read-only: HTTP requests on one API deployment in a time window. Prints time, method, a REDUCED path (no query,
// only the first segments of known static prefixes), status, duration, and a platform category from the UA. No ids.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [id, start, end] = process.argv.slice(2);
const u = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user;
const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: 'Bearer ' + (u.accessToken || u.token), 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query($d:String!,$a:String,$bl:Int){httpLogs(deploymentId:$d,anchorDate:$a,beforeLimit:$bl,afterLimit:0){timestamp method path httpStatus totalDuration clientUa}}', variables: { d: id, a: end, bl: 5000 } }) });
const b = await r.json(); if (b.errors) throw Error(b.errors[0].message);
const STATIC = /^\/rora\/main\/(auth|mobile-trial|connectors|legal|settings|session|me|notifications|health)(\/[a-z-]+)?(\/[a-z-]+)?/;
const ua = (s = '') => /Android/.test(s) ? (/wv\)|; wv/.test(s) ? 'android-webview' : 'android-browser') : /iPhone|iPad/.test(s) ? (/Safari\//.test(s) ? 'ios-safari' : 'ios-webview') : /Windows|Macintosh|Linux/.test(s) ? 'desktop' : (s ? 'other' : '-');
const reduce = (p = '') => { const q = p.split('?')[0]; const m = q.match(STATIC); return m ? m[0].replace(/\/(apple|google|discord)(?=\/|$)/, '/$1') : q.split('/').slice(0, 3).join('/') + '/…'; };
for (const l of b.data.httpLogs.filter((x) => x.timestamp >= start && x.timestamp <= end).sort((a, c) => a.timestamp.localeCompare(c.timestamp))) console.log(l.timestamp.slice(11, 23), l.method.padEnd(5), reduce(l.path).padEnd(48), l.httpStatus, String(l.totalDuration).padStart(6) + 'ms', ua(l.clientUa));
