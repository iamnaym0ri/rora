// MAIN-B4 release SQL: the reviewed exports, verbatim, each owner step in one
// bounded transaction. Writes files only; it never connects to a database.
// node docs/reports/main-batch4/server/release/materialize.mjs [outDir]
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../..');
const out = resolve(process.argv[2] || here);
const load = (file) => import(join(root, 'backend-logic/scripts', file));
const { batch4NativeLifecyclePreludeSql, batch4NativeMessageSql } = await load('batch4NativeMessageProposal.mjs');
const { batch4HubLimitSql } = await load('batch4HubLimitProposal.mjs');
const { batch4FavouriteSql } = await load('batch4VerseFavouriteProposal.mjs');
const { batch4ReportDuplicateSql } = await load('batch4ReportDuplicateProposal.mjs');
const firstGeneration = readFileSync(join(here, '../evidence/catalog-owner-policy-proposal.sql'), 'utf8');
const sha = (text) => createHash('sha256').update(text).digest('hex');
const part = (name, body) => `-- >>> ${name} sha256=${sha(body)}\n${body.trim()}\n-- <<< ${name}\n`;
const step = (title, parts) => [
  `-- MAIN-B4 ${title}`,
  '-- Owner/operator only, per docs/reports/main-batch4/server/release-proposal.md.',
  '-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <this file>',
  '-- Any error aborts psql and rolls the whole transaction back.',
  'BEGIN;',
  "SET LOCAL lock_timeout = '5s';",
  "SET LOCAL statement_timeout = '120s';",
  ...parts.map(([name, body]) => part(name, body)),
  'COMMIT;', '',
].join('\n');
const files = {
  'step1-native-prelude.sql': step('step 1: native no-table compactor prelude', [
    ['batch4NativeLifecyclePreludeSql', batch4NativeLifecyclePreludeSql]]),
  'step3-schema-bundle.sql': step('step 3: atomic four-schema bundle', [
    ['batch4NativeMessageSql', batch4NativeMessageSql], ['batch4HubLimitSql', batch4HubLimitSql],
    ['batch4FavouriteSql', batch4FavouriteSql], ['batch4ReportDuplicateSql', batch4ReportDuplicateSql]]),
  'step5-first-generation.sql': step('step 5: first-generation media preservation and invite-only rows', [
    ['catalog-owner-policy-proposal.sql', firstGeneration]]),
};
for (const [name, text] of Object.entries(files)) {
  writeFileSync(join(out, name), text);
  console.log(`${sha(text)}  ${name}`);
}
