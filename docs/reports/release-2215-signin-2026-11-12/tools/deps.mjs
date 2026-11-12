import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const u = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.railway/config.json'), 'utf8')).user;
const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { authorization: 'Bearer ' + (u.accessToken || u.token), 'content-type': 'application/json' }, body: JSON.stringify({ query: 'query{deployments(first:25,input:{projectId:"694d97d3-76cc-4fac-a1e0-1c376221b722",environmentId:"85b92c97-449a-42ec-9919-0be2d81e43b8",serviceId:"6c69ae7e-7a42-40a1-9cf7-45936d7e298c"}){edges{node{id status createdAt meta}}}}' }) });
const b = await r.json(); if (b.errors) throw Error(b.errors[0].message);
for (const { node: d } of b.data.deployments.edges) console.log(d.id, d.status, d.createdAt, String(d.meta?.commitHash || '').slice(0, 8));
