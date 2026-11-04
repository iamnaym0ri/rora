/* eslint-disable no-control-regex -- Reject unsafe download names and URLs. */
export const MAX_EXPORT_BYTES = 128 * 1024 * 1024;
export const TRANSFER_CHUNK_BYTES = 64 * 1024;
const TYPES = new Map(Object.entries({
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/webm': 'webm',
  'application/pdf': 'pdf', 'text/plain': 'txt', 'text/csv': 'csv', 'text/markdown': 'md', 'application/json': 'json',
  'application/zip': 'zip', 'application/x-zip-compressed': 'zip',
  'application/msword': 'doc', 'application/vnd.ms-excel': 'xls', 'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
}));
export function safeAttachmentName(value, mime) {
  const ext = TYPES.get(mime);
  if (!ext) throw new Error('This file type cannot be exported from Rora.');
  let base = String(value || 'attachment').normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069/\\:*?"<>|]/g, '_');
  base = base.replace(/\.[a-z0-9]{1,12}$/i, '').replace(/^\.+|[. ]+$/g, '').slice(0, 100).trim();
  return `${base || 'attachment'}.${ext}`;
}
export function protectedAttachmentUrl(source, origin) {
  try {
    if (!origin || /[\u0000-\u0020\\]/.test(source) || /%(?:2e|2f|5c|00)/i.test(source)) return null;
    const url = new URL(source, origin);
    if (url.protocol !== 'https:' || url.origin !== new URL(origin).origin || url.username || url.password || url.hash) return null;
    const allowed = /^\/media\/(?:owned\/[a-f0-9-]{36}|v1\/o\/[A-Za-z0-9_.-]+)$/i.test(url.pathname)
      || /^\/verses\/\d+\/resources\/[^/]+\/(?:content|renditions\/[^/]+)$/.test(url.pathname)
      || /^\/verses\/[1-9]\d*\/showcase\/works\/[1-9]\d*\/image$/.test(url.pathname)
      || /^\/verses\/showcase\/public\/[A-Za-z0-9_-]+\/works\/[1-9]\d*\/image$/.test(url.pathname)
      || /^\/verses\/\d+\/channel-hub\/messages\/[^/]+\/attachments\/[^/]+\/content$/.test(url.pathname);
    // Only server-generated version/download parameters, never auth tokens.
    if (!allowed || [...url.searchParams.keys()].some(key => !['v', 'dl'].includes(key))) return null;
    return url.href;
  } catch { return null; }
}
export function throwIfAborted(signal) {
  if (signal?.aborted) throw new DOMException('Transfer cancelled', 'AbortError');
}

/** Credentialed fetch -> bounded chunks -> caller-owned sink. Never a video blob. */
export async function transferAttachment({ url, name, signal, sink, onProgress = () => {}, fetchImpl = fetch, maxBytes = MAX_EXPORT_BYTES, credentials = 'include' }) {
  let reader;
  let response;
  let completed = false;
  try {
    throwIfAborted(signal);
    response = await fetchImpl(url, { credentials, mode: 'cors', cache: 'no-store', redirect: 'error', signal });
    if (response.status !== 200) throw new Error([401, 403, 404, 410].includes(response.status) ? 'This attachment is no longer available to this account.' : 'Download interrupted. Try again.');
    const mime = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const filename = safeAttachmentName(name, mime);
    const length = response.headers.get('content-length');
    const total = length === null ? null : Number(length);
    if (total !== null && (!Number.isSafeInteger(total) || total <= 0 || total > maxBytes)) throw new Error('This attachment is too large or has an invalid size.');
    if (!response.body?.getReader) throw new Error('Streaming downloads are unavailable. Update the app and try again.');
    reader = response.body.getReader();
    let bytes = 0;
    let sniffed = false;
    const prefix = [];
    await sink.begin({ filename, mime });
    for (;;) {
      throwIfAborted(signal);
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes || (total !== null && bytes > total)) throw new Error('Attachment size changed. Try again.');
      // Accumulate only the first 512 bytes, including across tiny network chunks.
      if (!sniffed) {
        prefix.push(...value.subarray(0, 512 - prefix.length));
        if (prefix.length >= 512 || bytes === total) sniffed = true;
        const text = new TextDecoder().decode(new Uint8Array(prefix)).trimStart();
        if (/^(?:<!doctype\s+html|<html|<script|<\?xml)/i.test(text)) throw new Error('The server returned a page instead of an attachment.');
      }
      for (let start = 0; start < value.length; start += TRANSFER_CHUNK_BYTES) {
        throwIfAborted(signal);
        await sink.append(value.subarray(start, start + TRANSFER_CHUNK_BYTES));
      }
      onProgress({ bytes, total });
    }
    throwIfAborted(signal);
    if (!bytes || (total !== null && bytes !== total)) throw new Error('Download was incomplete. Try again.');
    const result = await sink.finish({ filename, mime, bytes });
    throwIfAborted(signal);
    completed = true;
    return { ...result, filename, mime, bytes };
  } finally {
    if (reader) await reader.cancel().catch(() => {});
    else await response?.body?.cancel().catch(() => {});
    if (!completed) await sink.remove();
  }
}
