"""Append independent fixtures to copies of the source's own test harnesses.
Run from a review copy's backend-logic directory. Never edits product source.
"""
from pathlib import Path

cases = {
    'callIncoming226.test.mjs': '''
test('R5 reproduced: fifty newer unrelated calls hide this account own incoming call', async () => {
  const own = call(10, { created_at: '2026-11-07T11:58:00Z' });
  const unrelated = Array.from({ length: 50 }, (_, i) => call(100 + i, {
    thread_id: '77', created_at: new Date(Date.parse('2026-11-07T11:59:00Z') + i).toISOString(),
  }));
  seed({ sessions: [own, ...unrelated] });
  const res = await request(await app()).get('/calls/incoming');
  expect(res.status).toBe(200); expect(res.body).toEqual({ available: true, calls: [] });
});
''',
    'deletionHoldVisibility.test.mjs': '''
test('R7 reproduced: failed hold read still exposes the held account in exact lookup', async () => {
  seed({ account_deletion_requests: down });
  const res = await request(app(identity.searchUser, 'post')).post('/x').send({ identifier: `fixture_hold_${HELD}` });
  expect(res.status).toBe(200); expect(res.body.fUser.id).toBe(HELD);
  expect(res.body.fUser.redacted).toBe(false); expect(res.body.fUser.canOpenProfile).toBe(false);
});
''',
}
for name, suffix in cases.items():
    p = Path('tests') / name
    p.write_text(p.read_text() + suffix)
