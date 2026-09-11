/**
 * Save one attachment to the viewer's device.
 *
 * A bare `<a download>` does NOT work here. Message attachments are served
 * from the Supabase storage origin, and the `download` attribute is ignored
 * cross-origin — the browser navigates to the file instead, which for an image
 * means "opened it in a tab" rather than "saved it". So the bytes are fetched
 * into a blob first, which makes the anchor same-origin (`blob:`) and lets the
 * filename stick.
 *
 * The tab fallback matters: a CORS-blocked or offline fetch must still leave
 * the user somewhere they can save by hand, rather than failing silently.
 */

function filenameFor(attachment) {
  const named = String(attachment?.name || "").trim();
  if (named && named !== "attachment") return named;

  const raw = String(attachment?.url || "").split("?")[0];
  const last = raw.split("/").pop() || "";
  try {
    return decodeURIComponent(last) || "attachment";
  } catch {
    return last || "attachment";
  }
}

export function isSaveableAttachment(item) {
  const url = String(item?.url || "").trim();
  if (!url) return false;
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
  const url = String(attachment?.url || "").trim();
  if (!url) return { ok: false, reason: "no_url" };

  const filename = filenameFor(attachment);

  try {
    const response = await fetch(url, { credentials: "omit", mode: "cors" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);

    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    // Revoked on the next frame, not immediately: Safari cancels an in-flight
    // download when the object URL is released in the same tick as the click.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
    return { ok: true, filename };
  } catch (error) {
    window.open(publicMediaDownloadUrl(url), "_blank", "noopener,noreferrer");
    return { ok: false, reason: "fallback_tab", error };
  }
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
