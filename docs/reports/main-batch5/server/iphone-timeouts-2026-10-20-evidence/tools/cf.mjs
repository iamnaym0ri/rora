// Read-only Cloudflare API helper (diagnosis 2026-10-20): GET requests and the GraphQL analytics endpoint only. Never prints the token.
//   node cf.mjs get <path>            node cf.mjs gql '<query>' '<vars json>'
import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env', 'utf8').split('\n').filter((l) => /^CLOUDFLARE_TOKEN=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^['"]|['"]$/g, '').trim()]));
const headers = { authorization: `Bearer ${env.CLOUDFLARE_TOKEN}`, 'content-type': 'application/json' };
const [mode, a, b = '{}'] = process.argv.slice(2);
let r;
if (mode === 'get') r = await fetch(`https://api.cloudflare.com/client/v4${a}`, { headers, signal: AbortSignal.timeout(30000) });
else if (mode === 'gql') { if (/\bmutation\b/i.test(a)) throw new Error('read-only: mutation refused'); r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers, body: JSON.stringify({ query: a, variables: JSON.parse(b) }), signal: AbortSignal.timeout(60000) }); }
else throw new Error('mode');
console.log(JSON.stringify(await r.json()));
