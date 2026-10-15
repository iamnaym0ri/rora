// Execute the actual client helper and exact proposed backend parser. No DB,
// network or session; only module imports are replaced, as in server's proof.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const before = '73837907e68003afde8a35f847257f97f5404071';
const server = '79b56524cfd64e52d574a683a9f42fef4a7175e9';
const clientPath = 'rora-frontend/src/main/feed/shareDelivery.js';
const serverPath = 'backend-logic/roraArch/services/feedShareRecipientsService.js';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const url = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const reliable = pathToFileURL(resolve('rora-frontend/src/platform/reliableActions.js')).href;
const loadClient = source => import(url(source.replace("'../../platform/reliableActions.js'", JSON.stringify(reliable))));
let source = git('show', `${server}:${serverPath}`);
source = source.replace("import { supabase } from '../../shared/db.js';", 'const supabase = { rpc() { throw Error("Unexpected database access"); } };');
source = source.replace("import { logger } from '../../shared/logger.js';", 'const logger = { warn() {} };');
const { parseShareRecipientQuery } = await import(url(source));
const original = await loadClient(git('show', `${before}:${clientPath}`));
const corrected = await loadClient(readFileSync(clientPath, 'utf8'));
const inputs = ['', ' Alice ', '@ALICE', '  @A_% ', '@@alice', '@@@Alice', '  @@@A_% ', '@@@', ' a@b '];
const cases = helper => inputs.map(input => {
  const clientQuery = helper.normalizeRecipientQuery(input);
  const responseQuery = parseShareRecipientQuery({ q: clientQuery }, 90001).q;
  return { input, clientQuery, responseQuery, accepted: clientQuery === responseQuery };
});
const negative = cases(original), positive = cases(corrected);
assert.equal(negative.find(row => row.input === '@@alice').accepted, false);
assert.equal(negative.find(row => row.input === '@@@Alice').accepted, false);
assert.equal(positive.every(row => row.accepted), true);
const report = { atUtc: new Date().toISOString(), before, server, serverBlob: git('rev-parse', `${server}:${serverPath}`),
  correctedClientBlob: git('hash-object', clientPath), negative, positive, productionRequests: 0, databaseCalls: 0 };
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + '\n');
process.stdout.write(JSON.stringify(report, null, 2) + '\n');
