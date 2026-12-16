// Prefix purging covers query variants and previous signing keys. Cloudflare
// also supports single-file purging; arbitrary Vary values do not by themselves
// prove custom cache keys. An accepted purge is not evidence of byte denial.
// https://developers.cloudflare.com/cache/how-to/purge-cache/purge_by_prefix/
import { logger } from '../shared/logger.js';
import { mediaUrlForReference, mediaPublicOrigin } from './mediaReference.js';
const MAX_PREFIXES_PER_CALL = 30; // Conservative batch; documented maximum is 100.
export const PURGE_OUTCOME = Object.freeze({
  ACCEPTED: 'accepted', SKIPPED_UNCONFIGURED: 'skipped_unconfigured',
  SKIPPED_EMPTY: 'skipped_empty', FAILED: 'failed',
});
export function mediaPurgePrefix(reference) {
  const value = reference && mediaUrlForReference(reference);
  if (!value) return null;
  const url = new URL(value);
  return url.host + url.pathname;
}
export function isCdnPurgeConfigured(env = process.env) {
  return Boolean(String(env.CLOUDFLARE_PURGE_TOKEN || '').trim()
    && /^[a-f0-9]{32}$/.test(String(env.CLOUDFLARE_ZONE_ID || '').trim()));
}
let announcedUnconfigured = false;
export function resetCdnPurgeWarnings() { announcedUnconfigured = false; }
// Only server-configured, reviewed namespace/transform prefixes are accepted.
// No request parameter can select the host or path that gets purged.
export function mediaNamespacePrefixes(env = process.env) {
  const origin = mediaPublicOrigin();
  if (!origin) return [];
  const prefixes = [new URL(origin).host + '/media/'];
  for (const value of String(env.RORA_MEDIA_PURGE_EXTRA_PREFIXES || '').split(',').filter(Boolean)) {
    const raw = value.trim();
    if (!/^[a-z0-9.-]+\/(?!\/)[^?#\s]*$/.test(raw)) throw new Error('invalid_media_purge_scope');
    prefixes.push(raw);
  }
  return [...new Set(prefixes)];
}
// #3012: why a purge failed, as a bounded vocabulary only: the HTTP status, at most five of Cloudflare's numeric error
// codes (its error_chain included) and one transport word. Nothing else of the answer or the exception leaves here.
const TIMEOUT_CODES = new Set(['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT']);
const DNS_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'EAI_FAIL', 'EAI_NODATA', 'EAI_NONAME']);
const MAX_PROVIDER_CODES = 5;
function transportWord(error) {
  const code = error?.cause?.code || error?.code;
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || TIMEOUT_CODES.has(code)) return 'timeout';
  if (DNS_CODES.has(code)) return 'dns';
  return error instanceof SyntaxError ? 'bad_json' : 'network';
}
function providerErrorCodes(body) {
  const errors = Array.isArray(body?.errors) ? body.errors.slice(0, MAX_PROVIDER_CODES) : [];
  const codes = errors.flatMap((e) => [e?.code, ...(Array.isArray(e?.error_chain) ? e.error_chain.slice(0, MAX_PROVIDER_CODES).map((c) => c?.code) : [])]);
  return [...new Set(codes.filter((c) => Number.isInteger(c) && c > 0 && c < 1e8))].slice(0, MAX_PROVIDER_CODES);
}
export async function purgeMediaReferences(references, {
  env = process.env, fetchImpl = globalThis.fetch, context = 'cdnPurge', entireNamespace = false,
} = {}) {
  let prefixes;
  try {
    prefixes = entireNamespace ? mediaNamespacePrefixes(env)
      : [...new Set((Array.isArray(references) ? references : [references]).map(mediaPurgePrefix).filter(Boolean))];
  } catch { return { outcome: PURGE_OUTCOME.FAILED, code: 'invalid_media_purge_scope' }; }
  if (!prefixes.length) return { outcome: entireNamespace ? PURGE_OUTCOME.SKIPPED_UNCONFIGURED : PURGE_OUTCOME.SKIPPED_EMPTY, prefixCount: 0 };
  if (!isCdnPurgeConfigured(env)) {
    if (!announcedUnconfigured) {
      announcedUnconfigured = true;
      logger.warn({ context }, 'CDN purge is unconfigured; durable removal remains pending');
    }
    return { outcome: PURGE_OUTCOME.SKIPPED_UNCONFIGURED, prefixCount: prefixes.length };
  }
  for (let i = 0; i < prefixes.length; i += MAX_PREFIXES_PER_CALL) {
    const failure = { httpStatus: null, providerCodes: [], transport: null };
    try {
      const response = await fetchImpl(`https://api.cloudflare.com/client/v4/zones/${env.CLOUDFLARE_ZONE_ID.trim()}/purge_cache`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
        headers: { Authorization: `Bearer ${env.CLOUDFLARE_PURGE_TOKEN.trim()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefixes: prefixes.slice(i, i + MAX_PREFIXES_PER_CALL) }),
      });
      failure.httpStatus = Number.isInteger(response.status) ? response.status : null;
      const body = await response.json().catch((error) => { failure.transport = transportWord(error); return {}; });
      if (response.ok && body?.success === true) continue;
      failure.providerCodes = providerErrorCodes(body);
    } catch (error) { failure.transport = transportWord(error); }
    // Provider messages, URLs, response bodies and exception text may echo
    // secrets. Persist/log only this bounded vocabulary and counts.
    logger.error({ context, prefixCount: prefixes.length, code: 'purge_failed', ...failure }, 'CDN purge will retry');
    return { outcome: PURGE_OUTCOME.FAILED, code: 'purge_failed', prefixCount: prefixes.length, ...failure };
  }
  logger.info({ context, prefixCount: prefixes.length }, 'CDN purge request accepted');
  return { outcome: PURGE_OUTCOME.ACCEPTED, prefixCount: prefixes.length };
}
