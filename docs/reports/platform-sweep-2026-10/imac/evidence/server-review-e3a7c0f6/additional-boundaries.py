"""Append independent fixtures to a fresh e3a7c0f6 archive's existing harnesses.
Run inside that archive's backend-logic directory. Provider, mail, database and
storage interfaces are mocked. Payload is generated benign text, never imagery.
"""
from pathlib import Path

cases = {
    'cloudflareNotice.test.mjs': r'''

test('R1 unresolved: committed match with lost replies is reopened under a new evidence ID', async () => {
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
    expect(one).toMatchObject({ status: 'incomplete', reason: 'match_not_durable' });
    expect(outcomes[0].steps).toMatchObject({ durable: 'memory_only', recorded: false });
    expect(casesByEvidenceId.size).toBe(1); expect(d.view().state).toBe('open');
    const two = await run(d, { handleMatch, attemptState });
    expect(two.status).toBe('incomplete');
    expect(casesByEvidenceId.size).toBe(2);
    expect(outcomes[0].evidenceId).not.toBe(outcomes[1].evidenceId);
    expect(attemptState).not.toHaveBeenCalled();
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
''',
    'ncmecReporter.test.mjs': r'''

test('R2 unresolved: already-finished response without report identity marks a case reported', async () => {
  const body = '<reportDoneResponse><responseCode>5102</responseCode><files/></reportDoneResponse>';
  const st = stateDb({ cases: { [CASE]: { ncmec_report_state: 'described', ncmec_environment: 'production', ncmec_report_id: '4242', token: 't', lease: -1 } } });
  const { r, state } = reporter({ env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: 'production' }, state: st,
    answers: { '/finish': { status: 200, text: async () => body } } });
  assert.deepEqual(await r.recover(), { finished: 1, manual: 0, pending: 0 });
  assert.equal(state.rows[CASE].ncmec_report_state, 'finished');
  assert.equal(state.rows[CASE].external_report_status, 'reported');
});
''',
}
for name, suffix in cases.items():
    p = Path('tests') / name
    p.write_text(p.read_text() + suffix)
