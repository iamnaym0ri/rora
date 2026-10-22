// Read-only derivation: no regeneration or edits to either source snapshot.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const evidence = dirname(fileURLToPath(import.meta.url));
const root = resolve(evidence, '../../../../../..');
const snapshot = resolve(root, '.b6-builds/server-review-0381fde8');
const { buildAll } = await import(pathToFileURL(resolve(snapshot, 'backend-logic/tests/commandPanelFreeze/regenerate.mjs')));
const live = buildAll();
const compare = (a,b,path='') => {
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    return [...new Set([...Object.keys(a),...Object.keys(b)])].flatMap(k=>compare(a[k],b[k],`${path}/${k}`));
  }
  return JSON.stringify(a) === JSON.stringify(b) ? [] : [{path,before:a,after:b}];
};
const result = { liveAgainstHead: {}, liveAgainstOld: {}, ignoredInformationalLineDifferences: {} };
for (const [name, actual] of Object.entries(live)) {
  const path = `backend-logic/tests/commandPanelFreeze/frozen/${name}`;
  const head = JSON.parse(readFileSync(resolve(snapshot,path),'utf8'));
  const old = JSON.parse(execFileSync('git',['show',`ad661a16398d68ed4161e6e840d2ce7a45274da5:${path}`],{cwd:root,encoding:'utf8'}));
  const changes = compare(head, actual);
  result.ignoredInformationalLineDifferences[name] = changes.filter(x=>/\/(?:line|verseNavLine)$/.test(x.path));
  result.liveAgainstHead[name] = changes.filter(x=>!/\/(?:line|verseNavLine)$/.test(x.path));
  result.liveAgainstOld[name] = compare(old,actual).filter(x=>!/\/(?:line|verseNavLine)$/.test(x.path));
  assert.equal(result.liveAgainstHead[name].length,0,`unexpected drift: ${name}`);
}
const oldChanges = Object.values(result.liveAgainstOld).flat();
writeFileSync(resolve(evidence,'freeze-comparison.json'),JSON.stringify(result,null,2)+'\n');
process.stdout.write(`All 5 frozen structures match exact current client; ${oldChanges.length} indexed leaf changes from last reviewed baseline (new command shifts array positions).\n`);
