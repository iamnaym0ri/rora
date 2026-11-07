"""Append independent review fixtures to a fresh 270b7815 archive's test harnesses.
Run from the archive's backend-logic directory. No product edits or network calls.
All match bytes, keys, response bodies and provider clients are generated mocks.
"""
from pathlib import Path

cases = {
    'cloudflareNotice.test.mjs': r'''

test('R1 remaining: actual non-durable handler failure is terminally handled', async () => {
  const { createMatchHandler } = await import('../mediaArch/knownContent/matchHandling.js');
  const os = await import('node:os');
  const path = await import('node:path');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rora-review-270-'));
  const blocker = path.join(tmp, 'not-a-directory');
  fs.writeFileSync(blocker, 'fixture');
  try {
    const d = intakeDb();
    const storageFrom = d.storage.from;
    d.storage.from = (bucket) => bucket === 'rora-media' ? storageFrom(bucket) : {
      upload: async () => ({ error: { code: 'fixture_store_unavailable' } }),
      download: async () => ({ error: { statusCode: '503' } }),
    };
    // Non-intake RPCs fail in intakeDb; simulate an unavailable evidence store
    // and an unwritable local spool. Intake bookkeeping itself remains available.
    const { publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 3072 });
    const handler = createMatchHandler({ db: d, env: {
      ...ENV, RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'pem' }),
    }, reporter: null, send: async () => ({ sent: false }), log: quietLog,
      spoolDir: path.join(blocker, 'spool'), endStreams: () => {} });
    let actual;
    const handleMatch = vi.fn(async (a) => { actual = await handler(a); return actual; });
    const first = await run(d, { handleMatch });
    expect(actual.steps).toMatchObject({ durable: 'memory_only', recorded: false, bytesPreserved: false, suspended: false, alerted: false });
    expect(first).toMatchObject({ status: 'handled', caseReference: null });
    expect(d.view().state).toBe('handled');
    expect(await run(d, { handleMatch })).toMatchObject({ status: 'already_handled', outcome: 'handled' });
    expect(handleMatch).toHaveBeenCalledTimes(1);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('R1 remaining: delayed first handler survives lease expiry and creates a second case', async () => {
  const d = intakeDb();
  let finishFirst, entered;
  const started = new Promise((r) => { entered = r; });
  const cases = [];
  const first = run(d, { newEvidenceId: () => '00000000-0000-4000-8000-0000000000e1',
    handleMatch: async (a) => {
      entered(); await new Promise((r) => { finishFirst = r; });
      cases.push(a.evidenceId);
      return { evidenceId: a.evidenceId, caseReference: 'RORA-FIRST', steps: { recorded: true, sealed: true, suspended: true } };
    } });
  await started;
  d.tick(20 * 60_000);
  const second = await run(d, { now: () => Date.parse('2026-11-07T12:00:00Z') + 20 * 60_000,
    attemptState: async () => ({ known: true, exists: false }),
    newEvidenceId: () => '00000000-0000-4000-8000-0000000000e2',
    handleMatch: async (a) => { cases.push(a.evidenceId); return { evidenceId: a.evidenceId, caseReference: 'RORA-SECOND' }; } });
  finishFirst(); const late = await first;
  expect(second.status).toBe('handled'); expect(late.status).toBe('handled');
  expect(new Set(cases).size).toBe(2);
  expect(d.view().caseReference).toBe('RORA-SECOND');
});
''',
    'ncmecReporter.test.mjs': r'''

test('R2 remaining: malformed XML and conflicting success fields finish a production-mode fixture case', async () => {
  const bodies = [
    '<reportDoneResponse><unclosed><responseCode>0</responseCode><reportId>4242</reportId></reportDoneResponse>',
    '<reportDoneResponse><responseCode>0</responseCode><responseCode>1300</responseCode><reportId>4242</reportId></reportDoneResponse>',
    '<reportDoneResponse><!--<responseCode>0</responseCode><reportId>4242</reportId>--><responseCode>1300</responseCode><reportId>different</reportId></reportDoneResponse>',
  ];
  for (const body of bodies) {
    const { r, state } = reporter({ env: { ...ENV, NCMEC_CYBERTIP_ENVIRONMENT: 'production' },
      answers: { ...happy(), '/finish': { status: 200, text: async () => body } } });
    await r.file(record());
    assert.equal(state.rows[CASE].ncmec_report_state, 'finished');
    assert.equal(state.rows[CASE].external_report_status, 'reported');
  }
});
''',
}

for name, suffix in cases.items():
    p = Path('tests') / name
    p.write_text(p.read_text() + suffix)
