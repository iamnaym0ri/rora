// Full-app compatibility, separate from a Verse's recipe compatibility.
export const VERSION_POLICY_PATH = '/rora/main/app/version-policy';
export const UPDATE_COPY = 'Update Rora to keep using it.';
const platforms = new Set(['ios', 'android']);
const version = value => typeof value === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:\+\d{1,9})?$/.test(value);

export function storeUpdateUrl(value, platform) {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return null;
    if (platform === 'android' && url.hostname === 'play.google.com' && url.pathname === '/store/apps/details'
      && /^[a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+$/.test(url.searchParams.get('id') || '')) return url.href;
    if (platform === 'ios' && url.hostname === 'apps.apple.com' && /^\/(?:[a-z]{2}\/)?app\/(?:[^/]+\/)?id\d+$/.test(url.pathname)) return url.href;
  } catch { /* Untrusted destination stays unavailable. */ }
  return null;
}

function policyFields(data, platform) {
  if (!platforms.has(platform) || !data || data.platform !== platform || !version(data.minimumVersion)) return null;
  return Object.freeze({ platform, minimumVersion: data.minimumVersion, storeUrl: storeUpdateUrl(data.storeUrl, platform) });
}

export function requiredAppUpdate(error, platform) {
  const response = error?.response;
  return response?.status === 426 && response.data?.code === 'update_required'
    ? policyFields(response.data, platform) : null;
}

export function versionGateExempt(path, method = 'get') {
  return (['get', 'head'].includes(method) && [VERSION_POLICY_PATH, '/rora/main/legal/catalog'].includes(path))
    || (method === 'post' && path === '/rora/main/logout');
}

export function appApiRequest(config, apiBase, pageOrigin) {
  try {
    const api = new URL(apiBase || pageOrigin, pageOrigin);
    const target = new URL(config?.url || '/', config?.baseURL || api);
    return target.origin === api.origin && /^\/(?:rora\/main|verses)(?:\/|$)/.test(target.pathname);
  } catch { return false; }
}

export function createAppVersionPolicy(platform) {
  let state = Object.freeze({ required: null, checking: false, error: null }), flight = null;
  const listeners = new Set();
  const publish = patch => { state = Object.freeze({ ...state, ...patch }); for (const fn of listeners) fn(); };
  const requireUpdate = policy => publish({ required: policy, error: null });
  return {
    platform: platforms.has(platform) ? platform : null,
    getSnapshot: () => state,
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    isRequired: () => Boolean(state.required),
    receive(error) {
      const policy = requiredAppUpdate(error, platform);
      if (!policy) return false;
      requireUpdate(policy); return true;
    },
    // A confirmed requirement is sticky for this installed document. A stale
    // cached probe, offline result or session change cannot dismiss it. An app
    // upgrade starts a new document; no stored account or draft is touched here.
    check(load) {
      if (!platforms.has(platform)) return Promise.resolve(false);
      if (flight) return flight;
      publish({ checking: true, error: null });
      const startedRequired = state.required;
      flight = Promise.resolve().then(() => load(platform)).then(data => {
        if (data?.ok !== true || data.platform !== platform || typeof data.updateRequired !== 'boolean'
          || (data.minimumVersion !== null && !version(data.minimumVersion))) throw Error('Invalid version policy');
        if (data.updateRequired) {
          const policy = policyFields(data, platform);
          if (!policy) throw Error('Invalid required version');
          // A newer authoritative 426 outranks an in-flight probe.
          if (state.required === startedRequired) requireUpdate(policy);
        }
        return true;
      }).catch(() => { publish({ error: 'Could not check for an update. Try again.' }); return false; })
        .finally(() => { flight = null; publish({ checking: false }); });
      return flight;
    },
  };
}
