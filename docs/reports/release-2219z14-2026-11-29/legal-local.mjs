// Local: integrity with sources, and the 2 Dec arming inspection with the HEAD~ (before) and the working (after) release.json.
import { readFileSync } from 'node:fs';
const root = process.argv[2];
const g = await import(root + '/shared/legal/releaseGuard.mjs');
const catalog = JSON.parse(readFileSync(root + '/shared/legal/catalog.json', 'utf8'));
const before = JSON.parse(readFileSync(process.argv[3], 'utf8'));
const after = JSON.parse(readFileSync(root + '/shared/legal/release.json', 'utf8'));
let integrity; try { g.assertLegalArtifactIntegrity({ verifySources: true }); integrity = 'PASS'; } catch (e) { integrity = 'FAIL ' + (e.issues || []).join(','); }
const nowI = (r) => g.inspectScheduledActivation(catalog, r, { now: new Date() });
const dueI = (r) => g.inspectScheduledActivation(catalog, r, { now: new Date('2026-12-02T00:00:00Z') });
const strip = (r) => { const { sourceBindings, ...rest } = r; return rest; };
const req = Object.values(after.requirements).filter((v) => v === true).length + '/' + Object.keys(after.requirements).length;
const diffKeys = Object.keys(after.sourceBindings).filter((k) => after.sourceBindings[k] !== before.sourceBindings[k]);
console.log(JSON.stringify({ integrity, requirements: req, activationAllowed: after.activationAllowed,
  nowBefore: nowI(before), nowAfter: nowI(after), dueBefore: dueI(before), dueAfter: dueI(after),
  inspectionIdentical: JSON.stringify(nowI(before)) === JSON.stringify(nowI(after)) && JSON.stringify(dueI(before)) === JSON.stringify(dueI(after)),
  nonBindingFieldsIdentical: JSON.stringify(strip(before)) === JSON.stringify(strip(after)),
  sourceBindingsChanged: diffKeys, sourceBindingsCount: [Object.keys(before.sourceBindings).length, Object.keys(after.sourceBindings).length] }, null, 1));
