import { describeAttachment, sameAttachmentSource } from './mainAttachmentActions.js';

// Source gate: enable only with the reviewed provider-stage server in the
// combined release. Never infer support or clearance from an ordinary upload.
export const HUB_PROVIDER_GIF_RELEASE = Object.freeze({ enabled: false, contract: 'walkthrough-2026-11-03.1' });
export const isProviderGifAttachment = input => input?.kind === 'provider-gif';

export function providerGifAttachment(input) {
  const providerId = String(input?.providerId || input?.id || '').trim();
  const url = String(input?.url || '').trim();
  const validUrl = value => { try { const parsed = new URL(value); return parsed.protocol === 'https:' && !parsed.username && !parsed.password; } catch { return false; } };
  if (input?.provider !== 'giphy' || !providerId || providerId.length > 255 || !validUrl(url)
    || (input.previewUrl != null && !validUrl(input.previewUrl))) throw Error('Choose a GIF from the picker again.');
  const dimension = value => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
  const gif = Object.freeze({ type: 'gif', provider: 'giphy', providerId, url,
    previewUrl: input.previewUrl || null, width: dimension(input.width), height: dimension(input.height) });
  // This is provider metadata, not a synthetic File. No client bytes or hash
  // can assert clearance; the server resolves and scans its canonical copy.
  return Object.freeze({ kind: 'provider-gif', name: 'GIF', type: 'image/gif', gif });
}

export async function describeHubAttachment(input) {
  if (!isProviderGifAttachment(input)) return describeAttachment(input);
  return { kind: 'provider-gif', gif: { ...providerGifAttachment(input.gif).gif } };
}

export function sameHubAttachmentSource(a, b) {
  if (a?.kind === 'provider-gif' || b?.kind === 'provider-gif') {
    if (a?.kind !== 'provider-gif' || b?.kind !== 'provider-gif') return false;
    try { return JSON.stringify(providerGifAttachment(a.gif).gif) === JSON.stringify(providerGifAttachment(b.gif).gif); } catch { return false; }
  }
  return sameAttachmentSource(a, b);
}
