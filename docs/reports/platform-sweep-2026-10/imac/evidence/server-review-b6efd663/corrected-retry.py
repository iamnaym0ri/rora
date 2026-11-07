"""Append independent corrected assertions to an exact source archive's Cloudflare harness.
All external effects mocked. Run inside archive/backend-logic after the supplied tests.
"""
from pathlib import Path
p = Path('tests/cloudflareNotice.test.mjs')
p.write_text(p.read_text() + r'''

for (const failure of ['owner', 'bytes']) {
  test(`R1 corrected retry: unresolved ${failure} read failures count to one manual handoff`, async () => {
    const d = intakeDb({ downloads: failure === 'bytes' ? ['ok', 'temporary'] : ['ok'] });
    const manualAlert = vi.fn(async () => ({ sent: true }));
    const handleMatch = vi.fn(async (a) => ({ evidenceId: a.evidenceId, steps: { durable: 'memory_only', recorded: false } }));
    const attemptState = vi.fn(async () => ({ known: true, exists: false, durable: false }));
    const first = await run(d, { handleMatch, manualAlert, attemptState });
    expect(first).toMatchObject({ status: 'incomplete', reason: 'match_outcome_unknown' });
    expect(d.view()).toMatchObject({ state: 'unresolved', attempts: 1 });
    if (failure === 'owner') d.from = () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '08006' } }) }) }) }) });
    d.tick(601_000);
    const second = await run(d, { handleMatch, manualAlert, attemptState, now: () => Date.parse('2026-11-07T12:00:00Z') + 601_000 });
    expect(second).toMatchObject({ status: 'incomplete', attempts: 2, reason: `${failure}_unavailable` });
    expect(d.view()).toMatchObject({ state: 'unresolved', attempts: 2, evidenceId: first.evidenceId, token: null });
    d.tick(601_000);
    const third = await run(d, { handleMatch, manualAlert, attemptState, now: () => Date.parse('2026-11-07T12:00:00Z') + 1_202_000 });
    expect(third).toMatchObject({ status: 'manual', reason: `${failure}_unavailable`, alerted: true, recorded: true });
    expect(d.view()).toMatchObject({ state: 'manual', attempts: 3, evidenceId: first.evidenceId, token: null });
    expect(await run(d, { handleMatch, manualAlert, attemptState })).toMatchObject({ status: 'already_handled', outcome: 'manual' });
    expect(handleMatch).toHaveBeenCalledTimes(1);
    expect(manualAlert).toHaveBeenCalledTimes(1);
    expect(d.calls.filter(c => c[0] === 'rpc' && c[1] === 'advance_cloudflare_notice_v1' && c[2].p_state === 'open')).toHaveLength(0);
  });
}
''')
