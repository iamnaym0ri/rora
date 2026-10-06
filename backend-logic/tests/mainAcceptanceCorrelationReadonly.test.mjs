import assert from 'node:assert/strict';
import test from 'node:test';
import { collectDatabase, databaseTimestampParser, parseOptions, sanitizeHttp, sanitizeNse } from '../scripts/mainAcceptanceCorrelationReadonly.mjs';

const argv = ['--run', 'W-A-validation', '--start', '2026-10-05T20:00:00Z', '--end', '2026-10-05T20:10:00Z', '--accounts', '28,30', '--out', '/tmp/evidence.json'];
const options = parseOptions(argv);

test('database timestamps preserve microseconds and known UTC semantics independently of host timezone', () => {
  assert.equal(databaseTimestampParser(1114, 'text')('2026-10-05 20:00:00.123456'), '2026-10-05T20:00:00.123456Z');
  assert.equal(databaseTimestampParser(1184, 'text')('2026-10-05 20:00:00.123456+00'), '2026-10-05T20:00:00.123456+00:00');
});

test('requires explicit narrow window, account allowlist and output; refuses credential URL and unknown switches', () => {
  assert.deepEqual(options.accounts, ['28', '30']);
  for (const args of [[], argv.filter((v, i) => i < 6 || i > 7), [...argv, '--limit', '2001'], [...argv, '--sql', 'SELECT 1'],
    [...argv, '--api-origin', 'https://name:password@example.com'], [...argv, '--api-origin', 'https://example.com/private'],
    argv.map((v) => v === '2026-10-05T20:10:00Z' ? '2026-10-06T20:10:00Z' : v)]) assert.throws(() => parseOptions(args));
});

test('profile report fixtures require a bounded explicit UUID allowlist', () => {
  const report = '00000000-0000-4000-8000-000000000001';
  assert.deepEqual(parseOptions([...argv, '--report-ids', `${report},${report}`]).reportIds, [report]);
  assert.deepEqual(options.reportIds, []);
  for (const value of ['28', 'not-a-report', `${report},`, Array(21).fill(report).join(',')]) {
    assert.throws(() => parseOptions([...argv, '--report-ids', value]), /invalid_report_allowlist/);
  }
});

test('HTTP projection drops query secrets, raw requests and private/unknown paths; upper bound is exclusive', () => {
  const row = { timestamp: '2026-10-05T20:01:00Z', path: '/rora/main/push/display?token=TOPSECRET&e=42', method: 'GET', httpStatus: 200, totalDuration: 7, cookie: 'SECRET' };
  assert.deepEqual(sanitizeHttp(row, options), { at: row.timestamp, method: 'GET', route: '/rora/main/push/display', status: 200, durationMs: 7 });
  assert.equal(sanitizeHttp({ ...row, path: '/private-portal/secret' }, options), null);
  assert.equal(sanitizeHttp({ ...row, timestamp: options.end }, options), null);
  assert.equal(sanitizeHttp({ ...row, path: '/rora/main/account/sessions/SECRET_SESSION' }, options).route, '/rora/main/account/sessions/:sessionId');
});

test('NSE projection accepts only known fields and does not turn unknown outcomes into a failure or sensory proof', () => {
  const value = sanitizeNse({ rx: '2026-10-05T20:01:00Z', apsLevel: 'active', apsSound: 'yes', apsBadge: 3,
    apsCategory: 'n3', outcome: 'dm details, picture', body: 'PRIVATE', token: 'SECRET', username: 'PRIVATE' }, options);
  assert.equal(value.requestedSound, true);
  assert.equal(value.detailsAndPicture, true);
  assert.equal(JSON.stringify(value).includes('PRIVATE'), false);
  assert.equal(sanitizeNse({ rx: '2026-10-05T20:01:00Z', outcome: 'secret', apsSound: 'secret' }, options).detailsAndPicture, null);
});

test('collector starts read-only snapshot, contains section failure, caps records and always rolls back', async () => {
  const calls = [];
  const client = { async query(sql, params) {
    calls.push({ sql, params });
    if (sql.includes('transaction_timestamp()')) return { rows: [{ at: '2026-10-05T20:11:00Z', read_only: 'on' }] };
    if (sql.includes('FROM client_operation_receipts')) throw Object.assign(new Error('secret connection detail'), { code: '42P01' });
    if (sql.includes('FROM main_messages m WHERE m.sender_id')) return { rows: [{ id: '1' }, { id: '2' }] };
    return { rows: [] };
  } };
  const result = await collectDatabase({ ...options, limit: 1 }, client);
  assert.equal(calls[0].sql, 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.equal(calls.at(-1).sql, 'ROLLBACK');
  assert.equal(result.messages.truncated, true);
  assert.deepEqual(result.messages.rows, [{ id: '1' }]);
  assert.deepEqual(result.operations, { status: 'unavailable', databaseCode: '42P01' });
  assert.equal(JSON.stringify(result).includes('secret'), false);
  assert.ok(calls.some((r) => r.sql === 'ROLLBACK TO SAVEPOINT evidence_section'));
  assert.ok(calls.filter((r) => r.params).every((r) => r.params[0] === options.accounts));
});
