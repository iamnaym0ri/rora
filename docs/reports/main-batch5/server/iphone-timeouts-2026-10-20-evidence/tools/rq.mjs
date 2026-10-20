// Read-only Railway GraphQL query helper (diagnosis 2026-10-20). Refuses any mutation. Never prints the token.
//   node rq.mjs '<query>' '<variables json>'
import fs from 'node:fs';
const [query, vars = '{}'] = process.argv.slice(2);
if (/^\s*mutation\b/i.test(query) || /\bmutation\s*[({]/i.test(query)) throw new Error('read-only helper: mutation refused');
const cfg = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json', 'utf8'));
const token = typeof cfg.user?.accessToken === "string" ? cfg.user.accessToken : cfg.user?.token; // the CLI now keeps an OAuth access token (refreshed by `railway whoami`)
const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'Rora-B5-timeout-diagnosis-readonly/1' },
  body: JSON.stringify({ query, variables: JSON.parse(vars) }), signal: AbortSignal.timeout(60000) });
const b = await r.json();
if (!r.ok || b.errors) { console.error(JSON.stringify({ http: r.status, errors: b.errors?.map((e) => e.message) })); process.exit(1); }
console.log(JSON.stringify(b.data));
