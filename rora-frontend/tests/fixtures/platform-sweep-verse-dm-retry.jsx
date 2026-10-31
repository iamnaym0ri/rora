import axios from '../../src/axios.jsx';
await import('./platform-sweep-held-verse.jsx');
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const base = axios.defaults.adapter, state = JSON.parse(sessionStorage.getItem('native-verse-server') || '{}');
window.fixtureState = state;
const source = '33333333-3333-4333-8333-333333333333';
const thread = '11111111-1111-4111-8111-111111111111';
if (!state.nativeRecovery) {
  state.nativeRecovery = true; state.stages = {}; state.operations = {};
  state.rows = [{ id: source, messageId: source, thread_id: thread, sender_subaccount_id: 998,
    content: '[sweep-test] failed native image', createdAt: '2026-10-31T00:00:00Z',
    attachments: [{ name: 'shape.png', type: 'image/png', url: `${location.origin}/tests/fixtures/cs1-shape.svg` }],
    _moderation: { viewerVisibility: 'own_content', admission: { state: 'failed' } } }];
}
const persist = () => sessionStorage.setItem('native-verse-server', JSON.stringify(state)); persist();
window.fixtureRecoveryMode = 'success';
axios.defaults.adapter = async config => {
  const body = config.data instanceof FormData ? Object.fromEntries(config.data) : typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const log = () => window.fixtureCalls.push({ method: config.method, url: config.url, body: body instanceof Object ? JSON.parse(JSON.stringify(body)) : body, params: config.params });
  const answer = (data, status = 200) => ({ status, data, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture failure', 'ERR_BAD_RESPONSE', config, null, { status, data: { code }, config, headers: {} }));
  if (config.url === '/verses/dm/messages' && config.method === 'get') {
    log();
    if (config.params?.limit === 100 && window.fixtureRecoveryMode === 'denied') return fail(403, 'forbidden');
    const rows = structuredClone(state.rows);
    if (config.params?.limit === 100 && window.fixtureRecoveryMode === 'changed') rows[0]._moderation.admission.state = 'released';
    if (config.params?.limit === 100 && window.fixtureRecoveryMode === 'human') rows[0]._moderation = { viewerVisibility: 'under_review_notice' };
    if (config.params?.limit === 100 && window.fixtureRecoveryMode === 'retired') window.fixtureAccount();
    return answer({ messages: config.params?.threadId !== thread || config.params?.limit === 100 && window.fixtureRecoveryMode === 'missing' ? [] : rows });
  }
  if (config.method === 'delete' && config.url.startsWith('/verses/dm/messages/')) {
    log();
    window.fixtureDeleteHadReceipt = window.fixtureStore.entries(999, 'native-media-retry:').length > 0;
    if (window.fixtureRecoveryMode === 'lostDelete') return fail(503, 'unavailable');
    if (!state.rows.some(row => row.id === config.url.split('/').at(-1))) return fail(404, 'MESSAGE_NOT_FOUND');
    state.rows = state.rows.filter(row => row.id !== config.url.split('/').at(-1)); persist();
    if (window.fixtureRecoveryMode === 'deletedLost') return fail(503, 'unavailable');
    return answer({ ok: true, deleted: true, messageId: config.url.split('/').at(-1) });
  }
  if (config.url === '/verses/dm/message') {
    log();
    const row = { id: crypto.randomUUID(), thread_id: thread, sender_subaccount_id: 998,
      content: body.content, created_at: new Date().toISOString(), reply_to_message_id: body.replyToMessageId,
      attachments: config.data.getAll('attachments').map(file => ({ name: file.name, type: file.type, size: file.size, url: `${location.origin}/tests/fixtures/cs1-shape.svg` })),
      _moderation: { admission: { state: 'checking' } } };
    state.rows.push(row); persist(); return answer({ message: row });
  }
  if (config.url.includes('/look-into/operations/')) {
    log(); const operationId = config.url.split('/').at(-2);
    if (config.url.endsWith('/status')) {
      if (window.fixtureRecoveryMode === 'unknown') return fail(503, 'unavailable');
      return answer(state.operations[operationId] || { state: 'absent', operationId, reconciliationRequired: true });
    }
    const finish = () => {
      const resultId = crypto.randomUUID();
      const op = { state: 'committed', operationId, resultId, createdAt: new Date().toISOString(), refreshThread: true };
      state.operations[operationId] = op;
      state.rows.push({ id: resultId, messageId: resultId, thread_id: thread, sender_subaccount_id: 998,
        content: body.text || '', attachments: [{ name: 'shape.png', type: 'image/png', url: `${location.origin}/tests/fixtures/cs1-shape.svg` }],
        createdAt: op.createdAt, _moderation: { admission: { state: 'checking' } } }); persist();
      if (window.fixtureRecoveryMode === 'lostSend') return fail(503, 'unavailable');
      return answer({ success: true, operation: op });
    };
    if (window.fixtureHoldSend) return new Promise((resolve, reject) => { window.fixtureFinishSend = () => Promise.resolve(finish()).then(resolve, reject); });
    return finish();
  }
  if (config.url.includes('/uploads/')) {
    log();
    const key = config.url.replace(/\/status$/, '');
    if (config.url.endsWith('/status')) return answer(state.stages[key] || { state: 'absent' });
    const finish = () => {
      if (window.fixtureRecoveryMode === 'fileRefused') return fail(400, 'file_too_large_to_check');
      if (window.fixtureRecoveryMode === 'lostStage') return fail(503, 'unavailable');
      const slot = Number(key.split('/').at(-1)), source = JSON.parse(body.source);
      state.stages[key] = { state: 'stored', attachment: { slot, source }, expiresAt: '2030-01-01T00:00:00Z' }; persist();
      return answer(state.stages[key]);
    };
    if (window.fixtureHoldStage) return new Promise(resolve => { window.fixtureFinishStage = () => resolve(finish()); });
    return finish();
  }
  return base(config);
};
