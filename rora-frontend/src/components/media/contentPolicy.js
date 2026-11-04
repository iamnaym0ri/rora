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
export function isImageAttachment(item) {
  return /^(image(?:\/|$)|gif$)/i.test(String(item?.type || item?.mimeType || item?.mediaClass || ''))
    || /\.(png|jpe?g|gif|webp|avif|bmp|svg)(?:[?#]|$)/i.test(String(item?.url || ''))
    || /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(String(item?.name || ''));
}
// This policy does not grant byte access. The existing protected transfer still
// authorizes every media read. Re-read immediately before an explicit export.
export async function requestImageSave({ verseId, read, transfer, current }) {
  if (!current()) return { ok: false, reason: 'cancelled' };
  if (verseId !== null) {
    if (!contentPolicyId(verseId)) return { ok: false, reason: 'unavailable' };
    let policy;
    try { policy = readContentPolicy(await read(), verseId); } catch { return { ok: false, reason: 'unavailable' }; }
    if (!current()) return { ok: false, reason: 'cancelled' };
    if (!policy.allowImageSave) return { ok: false, reason: 'restricted' };
  }
  if (!current()) return { ok: false, reason: 'cancelled' };
  return transfer();
}
