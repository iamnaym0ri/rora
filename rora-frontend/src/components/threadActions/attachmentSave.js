import { isNativeTrial } from '../../platform/native.js';
import { apiOrigin } from '../../platform/nativeMedia.js';
import { exportNativeAttachment } from '../../platform/deviceTransfers.js';
import { protectedAttachmentUrl, transferAttachment } from '../../platform/attachmentTransfer.js';

export function isSaveableAttachment(item) {
  const url = String(item?.url || "").trim();
  if (!url) return false;
  if (isNativeTrial() && !protectedAttachmentUrl(url, apiOrigin())) return false;
  // A GIF picked from the provider is a hotlink to someone else's CDN, not a
  // file this account owns. Offering "save" for it would be offering to
  // download a third party's asset under our name.
  if (String(item?.type || "").toLowerCase() === "gif") return false;
  return /^https?:|^blob:|^data:/i.test(url);
}

export function publicMediaDownloadUrl(rawUrl) {
  const raw = String(rawUrl || "").trim();
  if (!raw || typeof window === "undefined") return raw;

  try {
    const parsed = new URL(raw, window.location.origin);
    if (!parsed.pathname.startsWith("/media/v1/o/")) return raw;

    const allowedOrigins = new Set([window.location.origin]);
    for (const configured of [
      import.meta.env?.VITE_BACKEND_URL,
      import.meta.env?.VITE_API_BASE_URL,
      import.meta.env?.VITE_API_URL,
    ]) {
      try {
        if (configured) allowedOrigins.add(new URL(configured).origin);
      } catch {
        // Ignore malformed optional build-time origins.
      }
    }
    if (!allowedOrigins.has(parsed.origin)) return raw;

    parsed.searchParams.set("dl", "1");
    return parsed.href;
  } catch {
    return raw;
  }
}

export async function saveAttachmentToDevice(attachment) {
  const raw = String(attachment?.url || '').trim();
  if (!raw) return { ok: false, reason: 'no_url' };
  if (isNativeTrial()) return exportNativeAttachment(attachment);
  const protectedUrl = protectedAttachmentUrl(raw, apiOrigin());
  // Preserve ordinary web downloads of local previews and external attachments,
  // but only Rora byte routes receive credentials. Never fall back to sending a
  // private API URL into an unauthenticated native browser.
  let source;
  try { source = new URL(raw); } catch { return { ok: false, reason: 'unsupported' }; }
  if (!protectedUrl && (!['https:', 'http:', 'blob:', 'data:'].includes(source.protocol)
    || source.username || source.password || (['http:', 'https:'].includes(source.protocol) && source.origin === apiOrigin()))) return { ok: false, reason: 'unsupported' };
  const chunks = [];
  try {
    const result = await transferAttachment({ url: protectedUrl || raw, credentials: protectedUrl ? 'include' : 'omit', name: attachment.name, maxBytes: 32 * 1024 * 1024,
      sink: {
        async begin() {}, async append(bytes) { chunks.push(bytes.slice()); },
        async finish({ mime }) { return { blob: new Blob(chunks, { type: mime }) }; },
        async remove() { chunks.length = 0; },
      },
    });
    const objectUrl = URL.createObjectURL(result.blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl; anchor.download = result.filename; anchor.rel = 'noopener';
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    return { ok: true, outcome: 'download_requested', filename: result.filename };
  } catch (error) { return { ok: false, reason: 'unavailable', error }; }
}

/** Copy plain text to the clipboard, with a selection-based fallback. */
export async function copyTextToClipboard(text) {
  const value = String(text || "");
  if (!value) return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    // `navigator.clipboard` is unavailable outside a secure context, which is
    // exactly where local dev runs.
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    area.remove();
    return ok;
  }
}
