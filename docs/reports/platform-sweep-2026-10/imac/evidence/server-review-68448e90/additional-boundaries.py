"""Append independent corrected-case checks and unresolved retry-boundary defect assertions.
Run in a fresh reviewed archive/backend-logic. All interfaces mocked; generated benign text only.
"""
from pathlib import Path

cases = {
    'cloudflareNotice.test.mjs': r'''

test('R1 corrected: committed match with lost replies reconciles ONE evidence ID', async () => {
  const { createMatchHandler } = await import('../mediaArch/knownContent/matchHandling.js');
  const os = await import('node:os'); const path = await import('node:path');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rora-review-e3-'));
  const blocker = path.join(tmp, 'not-a-directory'); fs.writeFileSync(blocker, 'fixture');
  try {
    const d = intakeDb(); const originalRpc = d.rpc;
    const casesByEvidenceId = new Map();
    d.rpc = async (name, args) => {
      if (name === 'record_known_content_match_v1') {
        // The DB commits once per evidence ID, but every response is lost.
        // Status reads also fail: the real handler cannot establish the outcome.
        if (!casesByEvidenceId.has(args.p_evidence_id)) casesByEvidenceId.set(args.p_evidence_id, `RORA-CASE-${casesByEvidenceId.size + 1}`);
        return { error: { code: '08006' } };
      }
      if (name === 'known_content_match_status_v1') return { error: { code: '08006' } };
      return originalRpc(name, args);
    };
    const originalStorage = d.storage.from;
    d.storage.from = (bucket) => bucket === 'rora-media' ? originalStorage(bucket) : {
      upload: async () => ({ error: { code: 'fixture_storage_unavailable' } }),
      download: async () => ({ error: { statusCode: '503' } }),
    };
    const { publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });
    const real = createMatchHandler({ db: d, env: {
      ...ENV, RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'pem' }),
    }, reporter: null, send: async () => ({ sent: false }), log: quietLog,
      spoolDir: path.join(blocker, 'spool'), endStreams: () => {} });
    const outcomes = [];
    const handleMatch = async (a) => { const out = await real(a); outcomes.push(out); return out; };
    const attemptState = vi.fn(async (_db, id) => ({ known: true, exists: casesByEvidenceId.has(id), durable: true, caseReference: casesByEvidenceId.get(id) }));
    const one = await run(d, { handleMatch, attemptState });
    expect(one).toMatchObject({ status: 'incomplete', reason: 'match_outcome_unknown' });
    expect(outcomes[0].steps).toMatchObject({ durable: 'memory_only', recorded: false });
    expect(casesByEvidenceId.size).toBe(1); expect(d.view().state).toBe('unresolved');
    const two = await run(d, { handleMatch, attemptState });
    expect(two.status).toBe('handled');
    expect(casesByEvidenceId.size).toBe(1);
    expect(outcomes).toHaveLength(1);
    expect(attemptState).toHaveBeenCalledTimes(1);
    expect(two.evidenceId).toBe(outcomes[0].evidenceId);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});


for (const failure of ['owner', 'bytes']) {
  test(`R1 new retry boundary: unresolved ${failure} read failure never consumes retry budget`, async () => {
    const d = intakeDb({ downloads: failure === 'bytes' ? ['ok', 'temporary'] : ['ok'] });
    const manualAlert = vi.fn(async () => ({ sent: true }));
    const handleMatch = vi.fn(async (a) => ({ evidenceId: a.evidenceId, steps: { durable: 'memory_only', recorded: false } }));
    const attemptState = vi.fn(async () => ({ known: true, exists: false, durable: false }));
    const first = await run(d, { handleMatch, manualAlert, attemptState });
    expect(first).toMatchObject({ status: 'incomplete', reason: 'match_outcome_unknown' });
    expect(d.view()).toMatchObject({ state: 'unresolved', attempts: 1 });
    if (failure === 'owner') d.from = () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '08006' } }) }) }) }) });
    const outcomes = [];
    for (let paste = 1; paste <= 3; paste++) {
      d.tick(601_000);
      outcomes.push(await run(d, { handleMatch, manualAlert, attemptState, now: () => Date.parse('2026-11-07T12:00:00Z') + paste * 601_000 }));
    }
    // Defect assertion: every call announces attempt 2; SQL's modeled transition
    // refuses unresolved -> open, so the persisted attempt counter remains 1.
    expect(outcomes.map(x => [x.status, x.attempts, x.reason])).toEqual(Array(3).fill(['incomplete', 2, `${failure}_unavailable`]));
    expect(d.view()).toMatchObject({ state: 'unresolved', attempts: 1, evidenceId: first.evidenceId });
    expect(handleMatch).toHaveBeenCalledTimes(1);
    expect(manualAlert).not.toHaveBeenCalled();
    expect(d.calls.filter(c => c[0] === 'rpc' && c[1] === 'advance_cloudflare_notice_v1' && c[2].p_state === 'open')).toHaveLength(3);
  });
}
''',
    'ncmecReporter.test.mjs': r'''

test('R2 corrected: already-finished response without identity stays recoverable', async () => {
  const body = '<reportDoneResponse><responseCode>5102</responseCode><files/></reportDoneResponse>';
  const st = stateDb({ cases: { [CASE]: { ncmec_report_state: 'described', ncmec_environment: 'production', ncmec_report_id: '4242', token: 't', lease: -1 } } });
  const { r, state } = reporter({ env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: 'production' }, state: st,
    answers: { '/finish': { status: 200, text: async () => body } } });
  assert.deepEqual(await r.recover(), { finished: 0, manual: 0, pending: 1 });
  assert.equal(state.rows[CASE].ncmec_report_state, 'described');
  assert.equal(state.rows[CASE].external_report_status, 'not_reported');
});
''',

}
for name, suffix in cases.items():
    p = Path('tests') / name
    p.write_text(p.read_text() + suffix)
