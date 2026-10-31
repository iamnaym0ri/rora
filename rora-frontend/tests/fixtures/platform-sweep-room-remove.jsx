import axios from '../../src/axios.jsx';
await import('./platform-sweep-held-verse.jsx');
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const base = axios.defaults.adapter, source = '33333333-3333-4333-8333-333333333333';
const desktop = new URLSearchParams(location.search).get('ui') === 'desktop';
const fresh = () => ({ id: source, sender_subaccount_id: 998, room_id: 992, channel_id: desktop ? 990 : null,
  content: '[sweep-test] failed room image', created_at: '2026-10-31T10:00:00Z',
  attachments: [{ name: 'shape.png', type: 'image/png', url: `${location.origin}/tests/fixtures/cs1-shape.svg` }],
  _moderation: { admission: { state: 'failed' }, viewerVisibility: 'own_content' } });
window.fixtureRows = [fresh()]; window.fixtureRoomMode = '';
window.fixtureRoom = { source, fresh, refresh: () => document.dispatchEvent(new Event('visibilitychange')) };
axios.defaults.adapter = async config => {
  const log = () => window.fixtureCalls.push({ method: config.method, url: config.url, params: config.params,
    body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data });
  const answer = data => ({ status: 200, data: structuredClone(data), config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture only', 'ERR_BAD_RESPONSE', config, null, { status, data: { code }, config, headers: {} }));
  if (config.method === 'get' && config.url === '/verses/chat/messages') {
    log(); const freshRead = config.headers?.get?.('Cache-Control') === 'no-store';
    const rows = structuredClone(window.fixtureRows), routing = { room_id: 992, channel_id: desktop ? 990 : null };
    if (freshRead) {
      if (window.fixtureRoomMode === 'denied') return fail(403, 'forbidden');
      if (window.fixtureRoomMode === 'changed') rows[0]._moderation.admission.state = 'released';
      if (window.fixtureRoomMode === 'peer') rows[0].sender_subaccount_id = 997;
      if (window.fixtureRoomMode === 'routing') routing.room_id++;
      if (window.fixtureRoomMode === 'missing') rows.length = 0;
      if (window.fixtureRoomMode === 'account') window.fixtureAccount();
    }
    return answer({ messages: rows, routing, nextCursor: null, hasMore: false });
  }
  if (config.method === 'delete' && config.url === `/verses/chat/messages/${source}`) {
    log();
    const finish = () => {
      if (window.fixtureRoomMode === 'lost') return fail(503, 'unavailable');
      if (window.fixtureRoomMode === 'malformed') return answer({ ok: true });
      if (window.fixtureRoomMode === '404') return fail(404, 'not_found');
      window.fixtureRows = [];
      return answer({ ok: true, deleted: true, messageId: source });
    };
    if (window.fixtureDelayRemove) return new Promise((resolve, reject) => { window.fixtureFinishRemove = () => Promise.resolve(finish()).then(resolve, reject); });
    return finish();
  }
  return base(config);
};
window.fixtureRoom.refresh();
