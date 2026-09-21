export function trialConfig(env, { allowPlaceholders = false } = {}) {
  const origin = (value, name) => {
    let url;
    try { url = new URL(value); } catch { throw new Error(`${name} must be an explicit HTTPS origin`); }
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw new Error(`${name} must be an HTTPS origin without credentials, path or query`);
    }
    if (['rorasocial.com', 'www.rorasocial.com', 'api.rorasocial.com'].includes(url.hostname)) {
      throw new Error(`${name}: production is outside this trial`);
    }
    if (url.hostname === 'localhost' || /^(127\.|0\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname)) {
      throw new Error(`${name}: use a device-reachable hostname with trusted TLS`);
    }
    return url;
  };
  const api = origin(env.VITE_BACKEND_URL || (allowPlaceholders ? 'https://api.mobile-trial.invalid' : ''), 'VITE_BACKEND_URL');
  const site = origin(env.VITE_MOBILE_SITE_ORIGIN || (allowPlaceholders ? 'https://mobile-trial.invalid' : ''), 'VITE_MOBILE_SITE_ORIGIN');
  const configured = !api.hostname.endsWith('.invalid') && !site.hostname.endsWith('.invalid');
  if (!configured && !allowPlaceholders) throw new Error('Select an approved staging environment before building a connected trial');
  return { apiOrigin: api.origin, siteOrigin: site.origin, configured };
}
