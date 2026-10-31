import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizeStoreAgeSignal } from './storeAgeSignalClient.mjs';
const signals = JSON.parse(fs.readFileSync(new URL('./signals.json', import.meta.url)));
for (const signal of signals) {
  const normalized = normalizeStoreAgeSignal(signal, 'ios');
  assert.deepEqual(normalized, signal, 'actual Swift payload survives the pinned shared adapter unchanged');
  assert(!('installId' in signal));
  assert(!('birthday' in signal));
}
process.stdout.write(JSON.stringify({ signals: signals.length, normalizedUnchanged: signals.length,
  adapterSource: 'be9a22ce02278fe30d3699209e8de74c2256f879', syntheticOnly: true }) + '\n');
