export function mobileTrialConfig(env = process.env) {
  if (env.RORA_MOBILE_TRIAL_ENABLED !== '1') return null;
  if (!['development', 'staging'].includes(env.RORA_DEPLOYMENT_TIER)) throw new Error('Mobile trial requires an explicit non-production deployment tier');
  const api = new URL(env.RORA_MOBILE_TRIAL_API_ORIGIN);
  if (api.protocol !== 'https:' || api.username || api.password || api.pathname !== '/' || api.search || api.hash
    || ['api.rorasocial.com', 'rorasocial.com', 'www.rorasocial.com'].includes(api.hostname)) throw new Error('Mobile trial requires a non-production HTTPS API origin');
  const callback = env.RORA_MOBILE_TRIAL_CALLBACK;
  // A custom-scheme development callback is NOT a verified universal link.
  if (callback !== 'roratrial://oauth/return') throw new Error('Unsupported mobile trial callback');
  if (!env.REDIS_URL) throw new Error('Mobile trial requires existing Redis; no memory fallback');
  return { apiOrigin: api.origin, callback };
}
