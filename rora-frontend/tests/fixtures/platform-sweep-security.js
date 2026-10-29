// Local-only regression surface. No app entry imports it; never use real accounts.
if (!import.meta.env.DEV || !['localhost', '127.0.0.1'].includes(location.hostname)) {
  throw new Error('Local development fixture only');
}
const { default: http } = await import('../../src/axios.jsx');
const { createReaderWork } = await import('../../src/blocks/features/reader/readerCreateRequest.js');
http.defaults.baseURL = `${location.origin}/__sweep_api__`;
window.sweepTransport = {
  version: http.VERSION,
  read: () => http.get('/read', { params: { q: 'fixture phrase' } }).then(r => r.data),
  json: path => http.post(path, { text: '[sweep-test] fixture' }, { headers: { 'Idempotency-Key': 'fixture-json-operation' } }).then(r => r.data),
  reader: () => createReaderWork(http, { idempotencyKey: 'fixture-reader-operation', caption: '[sweep-test] fixture' }).then(r => r.data),
  timeout: () => http.get('/slow', { timeout: 50 }).then(() => 'unexpected').catch(e => e.code),
  cancel: async () => {
    const controller = new AbortController();
    const pending = http.get('/cancel', { signal: controller.signal }).catch(e => e.code);
    setTimeout(() => controller.abort(), 30);
    return pending;
  },
};
document.getElementById('status').textContent = 'Isolated transport fixture ready';
