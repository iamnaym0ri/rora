// Read-only Railway GraphQL helper (project token from the backend .env; never printed). node gql.mjs '<query>' '<variables json>'
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/home/iamnaym0ri/projects/rora/backend-logic/package.json');
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const [query, vars] = process.argv.slice(2);
const r = await fetch('https://backboard.railway.com/graphql/v2', { method: 'POST', headers: { 'project-access-token': env.BUILD_RAILWAY_TOKEN, 'content-type': 'application/json', 'user-agent': 'Rora-VerseB6S2-triage-readonly/1' }, body: JSON.stringify({ query, variables: vars ? JSON.parse(vars) : {} }) });
const b = await r.json(); process.stdout.write(JSON.stringify(b) + '\n');
