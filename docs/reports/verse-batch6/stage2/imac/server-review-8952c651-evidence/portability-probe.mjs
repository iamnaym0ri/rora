// Pure probe of the exact newly added W6 path expression.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const source = fs.readFileSync(process.argv[2], 'utf8');
const expression = source.match(/const here = ([^;]+);/)[1];
assert.equal(expression, 'nodePath.dirname(new URL(import.meta.url).pathname)');
const rows = [];
for (const [name, url, impl, windows] of [
  ['windows-drive', 'file:///C:/rw/main-b4/backend-logic/tests/commandPanelFreezeScanner.contract.mjs', path.win32, true],
  ['windows-space', 'file:///C:/rw/space%20checkout/backend-logic/tests/commandPanelFreezeScanner.contract.mjs', path.win32, true],
  ['posix-space', 'file:///repo/space%20checkout/backend-logic/tests/commandPanelFreezeScanner.contract.mjs', path.posix, false],
]) {
  const observed = vm.runInNewContext(expression.replace('import.meta.url', 'sourceURL'), { nodePath: impl, URL, sourceURL: url });
  const expected = impl.dirname(fileURLToPath(url, { windows }));
  const suffix = 'commandPanelFreeze/destinations.mjs';
  const actualRead = impl.join(observed, suffix);
  const expectedRead = impl.join(expected, suffix);
  assert.notEqual(actualRead, expectedRead);
  rows.push({ name, actualRead, expectedRead, defectReproduced: true });
}
process.stdout.write(JSON.stringify({ sourceExpression: expression, rows, fix: 'nodePath.dirname(fileURLToPath(import.meta.url))' }, null, 2) + '\n');
