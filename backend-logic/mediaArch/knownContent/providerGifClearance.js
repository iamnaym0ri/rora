// W-10: bind verified provider identity and an actual L1 clearance to a stage.
// This records evidence only. Admission/release must independently consume it;
// neither provider metadata on a request nor this module skips any screening.
import { mediaError } from '../../shared/mediaErrors.js';

const MATCHER_SET = /^v1:[a-z0-9_.@-]+(,[a-z0-9_.@-]+)*$/;

// REFINEMENT List 01 S1: the matcher set the L1 clearance was recorded under (admissionStage `matchers`, with
// PhotoDNA's generation), so record_provider_gif_clearance_v1 finds that clearance. Ids alone are the fallback
// for a stage that reports no set (tests, a matcher without a generation), which is the same string there.
export function providerGifMatchers(known) {
  if (known?.scanned === true && typeof known.matchers === 'string') {
    if (known.matchers.length <= 200 && MATCHER_SET.test(known.matchers)) return known.matchers;
    throw mediaError('media_upload_transient', { reason: 'provider_clearance_unavailable' });
  }
  const providers = known?.providers;
  if (known?.scanned !== true || !Array.isArray(providers) || !providers.length
      || providers.some(p => typeof p !== 'string' || !/^[a-z0-9_.@-]{1,80}$/.test(p))) {
    throw mediaError('media_upload_transient', { reason: 'provider_clearance_unavailable' });
  }
  return `v1:${[...new Set(providers)].sort().join(',')}`;
}

export async function recordProviderGifClearance({ source, known, staged, ownerId }, { db }) {
  if (!source) return;
  const matchers = providerGifMatchers(known);
  try {
    const { data, error } = await db.rpc('record_provider_gif_clearance_v1', {
      p_stage: staged.stageId, p_owner: Number(ownerId), p_provider: source.provider,
      p_provider_id: source.providerId, p_source_sha256: source.sourceSha256,
      p_sha256: staged.sha256, p_matchers: matchers,
    });
    if (error || data !== true) throw Error('provider_clearance_unavailable');
  } catch {
    // No provider URL, byte contents, credential or database detail leaves this seam.
    throw mediaError('media_upload_transient', { reason: 'provider_clearance_unavailable' });
  }
}
