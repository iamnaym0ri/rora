import { appApiRequest } from './appVersionPolicy.js';

export const HEARTBEAT_PATH = '/rora/main/usage/heartbeat';
export const TIME_LIMIT_CODE = 'parent_time_limit_reached';
export const HEARTBEAT_MS = 60_000;
/** List 04 follow-up 2 (server, 23 Nov): a beat for an account nothing is recorded for (no linked parent) writes
 * nothing but costs the server its sign-in reads, so while the last answer said `recorded: false` with no limit
 * the app beats every 10 minutes, not every minute. Start, resume and an account change still beat at once; an
 * answer that records or gives a limit (or a time-limit refusal) goes back to every minute. */
export const UNRECORDED_HEARTBEAT_MS = 10 * 60_000;
const validInstant = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const validLimit = value => value && typeof value === 'object'
  && (value.dailyLimitMinutes === null || (Number.isInteger(value.dailyLimitMinutes) && value.dailyLimitMinutes >= 15 && value.dailyLimitMinutes <= 1440 && value.dailyLimitMinutes % 15 === 0))
  && Number.isSafeInteger(value.usedTodaySeconds) && value.usedTodaySeconds >= 0
  && typeof value.reached === 'boolean' && validInstant(value.resetsAt)
  && value.reached === (value.dailyLimitMinutes !== null && value.usedTodaySeconds >= value.dailyLimitMinutes * 60);

export function heartbeatResult(data) {
  if (data?.ok !== true || typeof data.recorded !== 'boolean') return null;
  if (!data.recorded) return data.limit === null ? { required: null } : null;
  if (!validLimit(data.limit)) return null;
  return { required: data.limit.reached ? { resetsAt: data.limit.resetsAt } : null };
}

export function timeLimitExit(path) {
  // UI destinations only; the server owns API exemptions and every write.
  return ['/settings', '/terms', '/privacy', '/contact', '/child-safety', '/community-guidelines',
    '/takedown-request', '/delete-account', '/legal/history', '/legal/upcoming', '/login', '/forgot-password'].includes(path);
}

/** One account/document, no persistent timer or usage total. The server credits
 * elapsed time; a failed sample is never queued, replayed or treated as zero. */
export function createParentTime({ api, boundary, pageOrigin, uuid = () => crypto.randomUUID(),
  zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone, now = Date.now,
  schedule = (fn, ms) => setInterval(fn, ms), unschedule = clearInterval }) {
  let state = Object.freeze({ required: null, checking: false, error: '' });
  const listeners = new Set();
  let stopped = true, foreground = false, sessionId = null, generation, account, timer, flight = null;
  let requestSequence = 0, observedSequence = 0, lastSample = -Infinity, unrecorded = false;
  let samples = [];
  let requestInterceptor, responseInterceptor, unsubscribe;
  const publish = patch => { state = Object.freeze({ ...state, ...patch }); listeners.forEach(fn => fn()); };
  const owns = (epoch, id) => !stopped && boundary.current(epoch) && String(boundary.account()) === String(id) && Boolean(id);
  const current = () => owns(generation, account);
  const observe = (sequence, patch) => {
    if (sequence < observedSequence) return;
    observedSequence = sequence; publish(patch);
  };
  const receive = error => {
    const tag = error?.config?.roraParentTime;
    if (!tag || !owns(tag.generation, tag.account) || error.response?.status !== 423 || error.response.data?.code !== TIME_LIMIT_CODE) return;
    // Even a missing reset timestamp cannot turn an authoritative refusal into access.
    unrecorded = false;
    observe(tag.sequence, { required: { resetsAt: validInstant(error.response.data.resetsAt) ? error.response.data.resetsAt : null }, error: '' });
  };
  const sample = async ({ final = false } = {}) => {
    if (!current() || (!foreground && !final) || !sessionId || flight || now() - lastSample < 1000) return false;
    samples = samples.filter(at => now() - at < 60_000);
    if (samples.length >= 10) return false;
    const epoch = generation, id = account, sampleSession = sessionId;
    const controller = new AbortController();
    const ownFlight = { controller };
    flight = ownFlight; lastSample = now(); samples.push(lastSample);
    publish({ checking: true, error: '' });
    let timeZone;
    try { timeZone = zone(); } catch { /* Omitting it asks the server for its disclosed UTC fallback. */ }
    try {
      const response = await api.post(HEARTBEAT_PATH, { sessionId: sampleSession, ...(typeof timeZone === 'string' && timeZone ? { timeZone } : {}) },
        { signal: controller.signal, roraConnectionCheck: true });
      if (!owns(epoch, id) || flight !== ownFlight) return false;
      const answer = heartbeatResult(response.data);
      if (!answer) throw Error('Invalid usage answer');
      unrecorded = response.data.recorded === false && response.data.limit === null;
      observe(response.config.roraParentTime.sequence, { ...answer, error: '' });
      return true;
    } catch {
      if (owns(epoch, id) && flight === ownFlight) publish({ error: "Couldn't check the time limit. Try again." });
      return false;
    } finally {
      if (flight === ownFlight) {
        flight = null;
        if (owns(epoch, id)) {
          publish({ checking: false });
          // Resume may have started another foreground session during this
          // sample. Start that new session; never replay the old sample.
          if (foreground && sessionId !== sampleSession) void sample();
        }
      }
    }
  };
  const clearSession = () => {
    unschedule(timer); timer = null;
    flight?.controller.abort(); flight = null; sessionId = null; lastSample = -Infinity;
  };
  // A minute's tick; while nothing is recorded only every tenth one beats (half a tick of slack for timer drift).
  const tick = () => {
    if (unrecorded && now() - lastSample < UNRECORDED_HEARTBEAT_MS - HEARTBEAT_MS / 2) return;
    void sample();
  };
  const begin = () => {
    if (!current() || !foreground) return;
    try { sessionId = uuid(); } catch { return; }
    unrecorded = false;
    void sample();
    timer = schedule(tick, HEARTBEAT_MS);
  };
  return {
    getSnapshot: () => state,
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    start(visible = true) {
      if (!stopped) return;
      stopped = false; foreground = visible; generation = boundary.capture(); account = boundary.account();
      requestInterceptor = api.interceptors.request.use(config => {
        if (current() && appApiRequest(config, api.defaults.baseURL, pageOrigin)) {
          config.roraParentTime = { generation, account, sequence: ++requestSequence };
        } else delete config.roraParentTime;
        return config;
      });
      responseInterceptor = api.interceptors.response.use(response => response, error => { receive(error); return Promise.reject(error); });
      unsubscribe = boundary.onReset(() => {
        clearSession(); samples = []; generation = boundary.capture(); account = boundary.account(); observedSequence = ++requestSequence;
        publish({ required: null, checking: false, error: '' }); begin();
      });
      begin();
    },
    setForeground(value) {
      if (stopped || foreground === Boolean(value)) return;
      foreground = Boolean(value);
      unschedule(timer); timer = null;
      if (foreground) { sessionId = null; begin(); }
      else { void sample({ final: true }); }
    },
    check() {
      // A click cannot turn checks into a burst (endpoint limit: 10/min).
      return now() - lastSample < 10_000 ? Promise.resolve(false) : sample();
    },
    stop() {
      stopped = true; clearSession(); unsubscribe?.();
      api.interceptors.request.eject(requestInterceptor); api.interceptors.response.eject(responseInterceptor);
    },
  };
}
