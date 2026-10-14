import { classifyServiceError } from './serviceError.js';

// Shared by gates, inline callers and the one application notice. These are
// presentation states, never authentication or permission decisions.
export const SERVICE_COPY = Object.freeze({
  service: {
    title: 'Rora is temporarily unavailable',
    body: 'We’re having trouble on our side. Please try again shortly.',
  },
  offline: {
    title: 'You’re offline',
    body: 'Check your Wi-Fi or mobile data, then try again.',
  },
  uncertain: {
    title: 'Can’t reach Rora',
    body: 'The connection timed out. Check your connection or try again shortly.',
  },
});

export function servicePresentation(details) {
  if (!details?.infrastructure) return null;
  const kind = details.status >= 500 ? 'service'
    : details.code === 'device_offline' ? 'offline' : 'uncertain';
  return { kind, ...SERVICE_COPY[kind] };
}

export function serviceFailureText(error, fallback) {
  const knownTransport = error?.response || error?.isAxiosError
    || ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(error?.code);
  const details = error?.roraServiceError || (knownTransport ? classifyServiceError(error) : null);
  return servicePresentation(details)?.title || fallback;
}
