import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceTimeZone } from './deviceTimeZone.js';
test('fresh IANA zone and UTC are retained; missing, invalid or failed detection returns null', () => {
  for (const zone of ['America/Chicago', 'Asia/Taipei', 'UTC', null, '', 'Invalid/Zone', 'x'.repeat(65)]) {
    const intl = { DateTimeFormat: function(locale, options) {
      return options ? new Intl.DateTimeFormat(locale, options) : { resolvedOptions: () => ({ timeZone: zone }) };
    } };
    assert.equal(deviceTimeZone(intl), ['America/Chicago', 'Asia/Taipei', 'UTC'].includes(zone) ? zone : null);
  }
  assert.equal(deviceTimeZone({ DateTimeFormat() { throw new Error('unavailable'); } }), null);
});
