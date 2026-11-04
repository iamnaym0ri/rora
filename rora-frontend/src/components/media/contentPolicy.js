export const IMAGE_SAVE_RESTRICTED = 'The owner has restricted downloading';
export function contentPolicyId(value) {
  return /^(?:[1-9]\d*)$/.test(String(value)) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
}
export function readContentPolicy(data, verseId) {
  if (!contentPolicyId(verseId) || data?.verseId !== Number(verseId)
    || typeof data.allowImageSave !== 'boolean' || !Number.isSafeInteger(data.revision) || data.revision < 0
    || typeof data.capabilities?.canManageContentPolicy !== 'boolean') throw Error('Image settings are unavailable.');
  return data;
}
// The public Showcase wall already enforces anonymous work/Verse authority.
// Its projection has no management revision and must never be treated as Main.
export function readPublicImagePolicy(data) {
  if (typeof data?.capabilities?.allowImageSave !== 'boolean'
    || data.capabilities.canManageContentPolicy !== false) throw Error('Image settings are unavailable.');
  return { allowImageSave: data.capabilities.allowImageSave };
}
export function isImageAttachment(item) {
  return /^(image(?:\/|$)|gif$)/i.test(String(item?.type || item?.mimeType || item?.mediaClass || ''))
    || /\.(png|jpe?g|gif|webp|avif|bmp|svg)(?:[?#]|$)/i.test(String(item?.url || ''))
    || /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(String(item?.name || ''));
}
// This policy does not grant byte access. The existing protected transfer still
// authorizes every media read. Re-read immediately before an explicit export.
export async function requestImageSave({ verseId, publicShowcaseSlug = null, read, transfer, current }) {
  if (!current()) return { ok: false, reason: 'cancelled' };
  if (publicShowcaseSlug !== null || verseId !== null) {
    const publicWall = typeof publicShowcaseSlug === 'string' && publicShowcaseSlug.trim().length > 0;
    if (publicShowcaseSlug !== null ? !publicWall : !contentPolicyId(verseId)) return { ok: false, reason: 'unavailable' };
    let policy;
    try { const data = await read(); policy = publicWall ? readPublicImagePolicy(data) : readContentPolicy(data, verseId); } catch { return { ok: false, reason: 'unavailable' }; }
    if (!current()) return { ok: false, reason: 'cancelled' };
    if (!policy.allowImageSave) return { ok: false, reason: 'restricted' };
  }
  if (!current()) return { ok: false, reason: 'cancelled' };
  return transfer();
}
