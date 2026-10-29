import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const a = read('preservation-before.json'), b = read('preservation-final.json');
const same = (x,y) => JSON.stringify(x) === JSON.stringify(y);
const originalRows = a.rows.filter(r => r.key !== 'draft:message:main:2');
const result = {
  originalRowsPreserved: originalRows.length === 4 && originalRows.every(r => same(r, b.rows.find(x=>x.key===r.key && x.account===r.account))),
  changedKeys: a.rows.filter(r => !same(r, b.rows.find(x=>x.key===r.key && x.account===r.account))).map(r=>r.key),
  addedKeys: b.rows.filter(r => !a.rows.some(x=>x.key===r.key && x.account===r.account)).map(r=>r.key),
  draftsBefore: a.drafts, draftsAfter: b.drafts,
  actionsBefore: a.actions, actionsAfter: b.actions,
  accountPreserved: same(a.accounts, [30]) && same(a.accounts, b.accounts),
  cookiesPreserved: same(a.cookies,b.cookies),
  recoveryMirrorMatches: b.journalHash === b.workingHash,
  dmEnvelopeEmpty: b.dmEnvelope?.textEmpty && b.dmEnvelope?.replyEmpty && b.dmEnvelope?.files===0 && b.dmEnvelope?.selection===0 && b.dmEnvelope?.gifHint===false,
  outstandingTestContent: { threadId: 2, messageId: 336, author: 30, counterparty: 28, reason: 'Retained for required iMac neutral report and server portal pass; unsend after portal closure before final findings.' },
};
assert.equal(result.originalRowsPreserved,true);
assert.deepEqual(result.changedKeys,['draft:message:main:2']);
assert.deepEqual(result.addedKeys,[]);
assert.equal(result.actionsAfter,0);
assert.equal(result.cookiesPreserved,true);
assert.equal(result.dmEnvelopeEmpty,true);
writeFileSync(new URL('preservation-comparison.json', import.meta.url), JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result,null,2)+'\n');
