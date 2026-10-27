// Same semantic assertion as server Phase8's grep-dependent source check.
// This is separate evidence; it does not relabel the Windows suite failure.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const files = execFileSync('rg', ['--files', 'rora-frontend/src'], { encoding: 'utf8' }).trim().split(/\r?\n/);
const checked = [];
for (const file of files.filter(f => /\.(js|jsx)$/.test(f) && !f.endsWith('commandResult.js'))) {
  const source = readFileSync(file, 'utf8');
  let count = 0;
  for (const call of source.matchAll(/partiallyApplied\(\{([\s\S]*?)\}\)/g)) { assert.match(call[1], /\bmessage\b/, file); count++; }
  if (count) checked.push({ file, count });
}
const source=readFileSync('rora-frontend/src/commands/commandOutcome.js','utf8');
assert.match(source,/outcome\.applied/); assert.match(source,/outcome\.notApplied/);
writeFileSync(new URL('partial-messages-check.json',import.meta.url),JSON.stringify({proof:'C/source',status:'pass',checked},null,2)+'\n');
process.stdout.write(`PASS ${checked.reduce((n,f)=>n+f.count,0)} partial calls have a message; both response lists retained\n`);
