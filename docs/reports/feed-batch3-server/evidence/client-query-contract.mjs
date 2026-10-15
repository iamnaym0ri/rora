// Exact-source contract boundary check. No database, network or user session.
// Only module imports are replaced; both actual exported query functions run.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';

const client = '73837907e68003afde8a35f847257f97f5404071';
const clientBlob = '4e07b58191d2504530d832390749248dc857996e';
const server = '79b56524cfd64e52d574a683a9f42fef4a7175e9';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const url = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const reliable = pathToFileURL(resolve('rora-frontend/src/platform/reliableActions.js')).href;
let clientSource = git('cat-file', 'blob', clientBlob);
clientSource = clientSource.replace("'../../platform/reliableActions.js'", JSON.stringify(reliable));
let serverSource = git('show', `${server}:backend-logic/roraArch/services/feedShareRecipientsService.js`);
serverSource = serverSource.replace("import { supabase } from '../../shared/db.js';", 'const supabase = { rpc() { throw Error("Unexpected database access"); } };');
serverSource = serverSource.replace("import { logger } from '../../shared/logger.js';", 'const logger = { warn() {} };');
const { normalizeRecipientQuery } = await import(url(clientSource));
const { parseShareRecipientQuery } = await import(url(serverSource));
const cases = ['', ' Alice ', '@ALICE', '  @A_% ', '@@alice', '@@@Alice'].map(input => {
  const clientQuery = normalizeRecipientQuery(input);
  const responseQuery = parseShareRecipientQuery({ q: clientQuery }, 90001).q;
  // VerseShareRecipients compares data.query !== normalizedQuery and throws.
  return { input, clientQuery, responseQuery, acceptedByClient: responseQuery === clientQuery };
});
const report = { client, clientBlob, server, checkedAt: new Date().toISOString(), cases,
  passed: cases.filter(row => row.acceptedByClient).length,
  failed: cases.filter(row => !row.acceptedByClient).length,
  productionRequests: 0,
  expectedInvariant: 'A server-normalized response for the client-normalized query is accepted by the client response guard.' };
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
process.exitCode = report.failed ? 1 : 0;
