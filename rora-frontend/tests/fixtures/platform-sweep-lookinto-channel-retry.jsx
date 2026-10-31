import axios from '../../src/axios.jsx';
await import('./platform-sweep-held-lookinto.jsx');
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const base = axios.defaults.adapter, state = window.fixtureState;
const id = n => `44444444-4444-4444-8444-${String(n).padStart(12, '0')}`;
const source = id(1), target = { verseId: 82, roomId: 501, channelId: 601 };
const canvas = document.createElement('canvas'); canvas.width = canvas.height = 8;
canvas.getContext('2d').fillRect(2, 2, 4, 4);
const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
const file = new File([blob], 'shape.png', { type: 'image/png' });
window.fixtureFile = { name: file.name, mimeType: file.type, base64: canvas.toDataURL().split(',')[1] };
const click = HTMLInputElement.prototype.click;
HTMLInputElement.prototype.click = function () { if (!this.dataset.channelScanRetryPicker) click.call(this); };
if (!state.channelRecovery) {
  state.channelRecovery = true; state.stages = {}; state.receipts = {};
  state.channels = [{ id: source, sender_subaccount_id: 9001, room_id: 501, channel_id: 601,
    content: '[sweep-test] failed channel image', reply_to_message_id: id(8), created_at: '2026-10-31T10:00:00Z',
    attachments: [{ id: id(101), name: file.name, mimeType: file.type, sizeBytes: file.size, mediaClass: 'image' }],
    _moderation: { viewerVisibility: 'own_content', admission: { state: 'failed' } } }];
}
const persist = () => sessionStorage.setItem('lookinto-server', JSON.stringify(state)); persist();
window.fixtureChannelMode = '';
window.fixtureChannel = { source, target, id, rows: () => window.fixtureStore.entries(999, 'channel-media-retry:') };
axios.defaults.adapter = async config => {
  const body = config.data instanceof FormData ? Object.fromEntries(config.data) : typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const log = () => window.fixtureCalls.push({ method: config.method, url: config.url,
    body: config.data instanceof FormData ? { actionKey: body.actionKey, ordinal: body.ordinal, target: body.target } : body, params: config.params });
  const answer = (data, status = 200) => ({ status, data: structuredClone(data), config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture failure', 'ERR_BAD_RESPONSE', config, null, { status, data: { code }, config, headers: {} }));
  const mode = window.fixtureChannelMode;
  if (config.url === '/verses/chat/messages' && config.method === 'get') {
    log();
    const fresh = config.headers?.get?.('Cache-Control') === 'no-store';
    if (fresh && mode === 'denied') return fail(403, 'forbidden');
    const rows = structuredClone(state.channels), routing = { room_id: 501, channel_id: 601 };
    if (fresh && mode === 'changed') rows[0]._moderation.admission.state = 'released';
    if (fresh && mode === 'peer') rows[0].sender_subaccount_id = 9002;
    if (fresh && mode === 'wrongRoute') routing.channel_id = 602;
    if (fresh && mode === 'retired') window.fixtureResetAccount();
    return answer({ messages: fresh && mode === 'missing' ? [] : rows, routing, hasMore: false, nextCursor: null });
  }
  if (config.url.endsWith('/operation')) { log();
    if (state.recoveryHeld) return answer({ ok: true, item: state.recoveryHeld });
    return fail(mode === 'unknown' ? 503 : 404, mode === 'unknown' ? 'unavailable' : 'held_operation_not_found'); }
  if (config.url.endsWith('/channel-hub/attachments/stage')) {
    log();
    if (mode === 'refused') return fail(400, 'file_too_large_to_check');
    const finish = () => {
      const receipt = { version: 1, stageId: id(3), actionKey: body.actionKey, target, ordinal: Number(body.ordinal),
        attachment: { name: file.name, mimeType: file.type, sizeBytes: file.size, mediaClass: 'image' }, status: 'verified', expiresAt: '2030-01-01T00:00:00Z', replayed: false };
      state.stages[body.actionKey] = receipt; persist(); return answer(receipt);
    };
    if (window.fixtureHoldStage) return new Promise(resolve => { window.fixtureFinishStage = () => resolve(finish()); });
    return finish();
  }
  if (config.url.endsWith('/channel-hub/messages/send')) {
    log();
    if (mode === 'held') {
      state.recoveryHeld = { heldId: id(4), surface: 'verse_chat', kind: 'create', state: 'held', committed: null, text: body.body,
        target: { type: 'verse_channel', id: '601' }, context: { verseId: '82', roomId: '501', channelId: '601', replyToMessageId: id(8) },
        operation: { scope: 'channel_hub:82', id: body.actionKey }, createdAt: '2026-10-31T10:00:00Z' };
      persist(); return answer({ ...state.recoveryHeld, ok: true, held: true, code: 'content_held' }, 202);
    }
    const finish = () => {
      const replayed = Boolean(state.receipts[body.actionKey]);
      const receipt = state.receipts[body.actionKey] || { version: 1, actionKey: body.actionKey, target, messageId: id(2), status: 'created',
        replayed: false, retryable: false, createdAt: '2026-10-31T10:01:00Z' };
      if (!replayed) {
        state.receipts[body.actionKey] = receipt;
        state.channels.push({ ...state.channels[0], id: id(2), content: body.body, _moderation: { admission: { state: 'checking' } },
          attachments: [{ name: file.name, type: file.type, url: `${location.origin}/tests/fixtures/cs1-shape.svg` }] });
        persist();
      }
      return mode === 'sendLost' ? fail(503, 'unavailable') : answer({ ...receipt, replayed, status: replayed ? 'duplicate' : 'created' });
    };
    if (window.fixtureHoldSend) return new Promise((resolve, reject) => { window.fixtureFinishSend = () => Promise.resolve(finish()).then(resolve, reject); });
    return finish();
  }
  if (config.method === 'delete' && config.url === `/verses/chat/messages/${source}`) {
    log();
    window.fixtureDeleteHadReceipt = Boolean(window.fixtureChannel.rows()[0]?.value.receipt);
    if (mode === 'deleteLost') return fail(503, 'unavailable');
    state.channels = state.channels.filter(row => row.id !== source); persist();
    if (mode === 'delete404') return fail(404, 'not_found');
    return answer({ ok: true, deleted: true, messageId: source });
  }
  return base(config);
};
