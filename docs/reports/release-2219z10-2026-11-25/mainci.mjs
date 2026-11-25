// Read-only: main's push CI runs for one commit. Prints names, ids, status, conclusion. Never prints the token.
import fs from 'node:fs';
const sha = process.argv[2];
const t = fs.readFileSync(process.env.HOME + '/.config/rora-release/github-token', 'utf8').trim();
const r = await fetch(`https://api.github.com/repos/iamnaym0ri/rora/actions/runs?branch=main&head_sha=${sha}&event=push&per_page=20`, { headers: { authorization: `Bearer ${t}`, accept: 'application/vnd.github+json' } });
const d = await r.json();
const runs = (d.workflow_runs || []).map((x) => ({ name: x.name, id: x.id, status: x.status, conclusion: x.conclusion }));
const done = runs.length >= 3 && runs.every((x) => x.status === 'completed');
console.log(JSON.stringify({ http: r.status, done, green: done && runs.every((x) => x.conclusion === 'success'), runs }));
