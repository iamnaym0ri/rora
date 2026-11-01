// Upload progress extends the inactivity deadline, never the absolute bound.
// Aborting says nothing about commit; callers retain their operation and read
// its receipt. This transport policy never retries a request.
export const MULTIPART_IDLE_MS = 120_000;
export const MULTIPART_MAX_MS = 900_000;
export function multipartDeadline(config, { idleMs = MULTIPART_IDLE_MS, maxMs = MULTIPART_MAX_MS,
  schedule = setTimeout, unschedule = clearTimeout } = {}) {
  const upstream = config.signal, controller = new AbortController();
  const progress = config.onUploadProgress;
  let idle, maximum, loaded = -1, closed = false;
  const abort = () => controller.abort();
  const arm = () => { unschedule(idle); idle = schedule(abort, idleMs); };
  upstream?.addEventListener('abort', abort, { once: true });
  if (upstream?.aborted) abort();
  arm(); maximum = schedule(abort, maxMs);
  config.signal = controller.signal;
  config.timeout = maxMs;
  config.onUploadProgress = event => {
    if (!closed && Number.isFinite(event.loaded) && event.loaded > loaded) { loaded = event.loaded; arm(); }
    progress?.(event);
  };
  return () => {
    closed = true; unschedule(idle); unschedule(maximum);
    upstream?.removeEventListener('abort', abort);
  };
}
