// Appended to the unchanged author harness prefix (before its describe block).
// All account/session/audit providers and credential verifiers remain isolated.
describe('independent admin availability boundary cases', () => {
  test('missing credentials with an unavailable required audit is service failure', async () => {
    m.auditDatabaseError = new Error('private audit connection reference');
    const response = await request(app()).post('/p/fixture/auth/login')
      .set('Cookie', 'priv_csrf=fixture-csrf').set('x-priv-csrf-token', 'fixture-csrf')
      .send({ username: 'fixture' });
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('database_unavailable');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(accountModel.verifyPassword).not.toHaveBeenCalled();
  });

  test('successful audited login issues one protected cookie and one session row', async () => {
    m.account = { id: 'fixture-account', username: 'fixture', status: 'active', tier: 'admin', ip_allowlist: [] };
    m.passwordValid = true;
    m.session = { id: 'fixture-new-session' };
    const response = await login();
    expect(response.status).toBe(200);
    expect(m.sessionInserts).toBe(1);
    expect(m.sessionInvalidations).toBe(0);
    expect(response.headers['set-cookie']).toHaveLength(1);
    expect(response.headers['set-cookie'][0]).toMatch(/priv_session=.+;.*HttpOnly; SameSite=Strict/);
    expect(response.body.account).toEqual({ id: 'fixture-account', username: 'fixture', tier: 'admin' });
    expect(auditService.recordAuditEventRequired).toHaveBeenCalledTimes(1);
  });

  test('non-database verifier failure cannot forge a database diagnosis with a code', async () => {
    m.account = { id: 'fixture-account', status: 'active', tier: 'admin' };
    m.verifierError = Object.assign(new Error('private verifier detail'), { status: 401, code: 'database_unavailable' });
    const response = await login();
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('privilege_auth_unavailable');
    expect(response.body.dependency).toBeUndefined();
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  test('rejected session query preserves its cookie and correlation while denying content', async () => {
    m.queryRejectTable = 'privileged_sessions';
    const response = await sessionRead();
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ code: 'database_unavailable', requestId: 'fixture-request', retryable: true });
    expect(response.headers['retry-after']).toBe('5');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.body.account).toBeUndefined();
  });

  test('inactive session is a definite denial, independently of the availability path', async () => {
    m.session = { id: 'fixture-session', account_id: 'fixture-account', tier_at_creation: 'admin',
      expires_at: new Date(Date.now() + 60_000).toISOString(), last_activity_at: new Date(0).toISOString() };
    m.account = { id: 'fixture-account', status: 'active', tier: 'admin' };
    const response = await sessionRead();
    expect(response.status).toBe(401);
    expect(response.headers['set-cookie'][0]).toMatch(/^priv_session=;/);
  });

  test('unknown diagnostic text and unsafe codes never reach auth response or auth logger', async () => {
    m.account = { id: 'fixture-account', status: 'active', tier: 'admin' };
    m.verifierError = Object.assign(new Error('PRIVATE-VERIFIER-DETAIL'), { code: 'PRIVATE-CODE!\nsecret' });
    const response = await login();
    expect(response.status).toBe(503);
    expect(JSON.stringify(response.body)).not.toMatch(/PRIVATE|secret/);
    expect(JSON.stringify(m.log.error.mock.calls)).not.toMatch(/PRIVATE|secret/);
    expect(m.log.error).toHaveBeenCalledWith(expect.objectContaining({ causeCode: 'unclassified', requestId: 'fixture-request' }), expect.any(String));
  });
});
