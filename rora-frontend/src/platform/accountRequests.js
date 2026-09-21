import axios from '../axios.jsx';
import { isNativeTrial } from './native.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { __resetTrackerStore } from '../verses/trackerStore.js';

if (isNativeTrial()) {
  const requests = new Set();
  nativeSessionBoundary.onReset(() => {
    for (const request of requests) request.abort();
    requests.clear();
    __resetTrackerStore();
    try { sessionStorage.removeItem('main.messages.openThreadId'); } catch { /* storage may be unavailable */ }
  });
  axios.interceptors.request.use(config => {
    const controller = new AbortController();
    const prior = config.signal;
    const abort = () => controller.abort();
    if (prior?.aborted) abort();
    else prior?.addEventListener('abort', abort, { once: true });
    requests.add(controller);
    config.signal = controller.signal;
    config.nativeAccountRequest = { version: nativeSessionBoundary.capture(), cleanup() {
      requests.delete(controller);
      prior?.removeEventListener('abort', abort);
    } };
    return config;
  });
  const finish = config => {
    const scope = config?.nativeAccountRequest;
    scope?.cleanup();
    if (scope && !nativeSessionBoundary.current(scope.version)) {
      throw Object.assign(new Error('Account changed'), { code: 'ERR_CANCELED', __CANCEL__: true });
    }
  };
  axios.interceptors.response.use(response => { finish(response.config); return response; }, error => {
    finish(error.config); return Promise.reject(error);
  });
}
