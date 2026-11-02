// A transport abort is not proof of absence. Bound the caller independently
// of the adapter and retain the flight until the adapter actually settles.
export const STAGE_DEADLINES = Object.freeze({ read: 30_000, upload: 240_000, idle: 120_000 });
export const stageFailure = (canRetry = false) => Object.assign(
  Error(canRetry ? 'The file was not uploaded. Retry the upload or remove the file. Your draft is kept.'
    : 'The file upload is not confirmed. Check again or remove the file. Your draft is kept.'),
  { stageRecovery: true, stageRetryAllowed: canRetry });

export function boundedStageTask(start, { timeout = STAGE_DEADLINES.read, idle, signal, onUploadProgress } = {}) {
  const controller = new AbortController();
  let timer, idleTimer, loaded = 0, rejectDeadline, finished = false;
  const stop = () => {
    if (finished) return;
    controller.abort();
    rejectDeadline(Object.assign(stageFailure(), { code: 'STAGE_INTERRUPTED' }));
  };
  const armIdle = () => { clearTimeout(idleTimer); if (idle) idleTimer = setTimeout(stop, idle); };
  const deadline = new Promise((_, reject) => { rejectDeadline = reject; });
  signal?.addEventListener('abort', stop, { once: true });
  timer = setTimeout(stop, timeout); armIdle();
  const progress = event => {
    if (finished) return;
    if (Number.isFinite(event.loaded) && event.loaded > loaded) { loaded = event.loaded; armIdle(); }
    onUploadProgress?.(event);
  };
  const task = signal?.aborted ? (stop(), Promise.reject(stageFailure()))
    : Promise.resolve().then(() => {
      if (controller.signal.aborted) throw stageFailure();
      return start({ signal: controller.signal, timeout, onUploadProgress: progress });
    });
  return Promise.race([task, deadline]).finally(() => {
    finished = true; clearTimeout(timer); clearTimeout(idleTimer);
    signal?.removeEventListener('abort', stop);
  });
}

const wrappers = new WeakMap(), wrapped = new WeakSet();
const stagePath = path => /\/uploads\/[0-9a-f-]+\/\d+(?:\/status)?$/i.test(path)
  || /\/reader\/work-files\/[0-9a-f-]+$/i.test(path);

export function stageTransport(http, limits = STAGE_DEADLINES) {
  if (wrapped.has(http)) return http;
  if (wrappers.has(http)) return wrappers.get(http);
  const flights = new Map();
  const request = (method, url, body, config = {}) => {
    if (!stagePath(url)) return method === 'post' ? http.post(url, body, config) : http[method](url, config);
    const upload = method === 'post' && body instanceof FormData;
    let started = false;
    const run = () => boundedStageTask(async bounded => {
      const options = { ...config, ...bounded, roraStageDeadline: upload };
      started = true;
      try { return await (method === 'post' ? http.post(url, body, options) : http[method](url, options)); }
      finally { if (upload) flights.delete(url); }
    }, { timeout: upload ? limits.upload : limits.read, idle: upload ? limits.idle : undefined,
      signal: config.signal, onUploadProgress: config.onUploadProgress });
    if (!upload) return run();
    if (flights.has(url)) return Promise.reject(stageFailure());
    flights.set(url, true);
    return run().catch(async error => {
      if (!started) flights.delete(url);
      // Keep definite server refusals intact; the surface owns their wording.
      if (error?.response && error.response.status < 500) throw error;
      let result;
      try {
        const options = { params: config.params, headers: { 'Cache-Control': 'no-store' } };
        result = /\/reader\/work-files\//.test(url)
          ? await request('get', url, undefined, options)
          : await request('post', `${url}/status`, { source: JSON.parse(body.get('source')) }, options);
      } catch { throw stageFailure(); }
      // Each caller still validates contract, source, slot, expiry and owner.
      if (['stored', 'staged', 'consumed', 'published'].includes(result.data?.state)) return result;
      const typed = !config.roraStageContract || result.data?.contract === config.roraStageContract;
      const owned = !/\/reader\/work-files\//.test(url) || result.data?.ok === true && url.endsWith('/'+result.data.operationId);
      throw Object.assign(stageFailure(typed && owned && result.data?.state === 'absent' && !flights.has(url)),
        error.response ? { response: error.response } : {});
    });
  };
  const transport = {
    get: (url, config) => request('get', url, undefined, config),
    post: (url, body, config) => request('post', url, body, config),
    delete: (url, config) => request('delete', url, undefined, config),
    stageInFlight: url => flights.has(url),
  };
  wrapped.add(transport); wrappers.set(http, transport);
  return transport;
}
