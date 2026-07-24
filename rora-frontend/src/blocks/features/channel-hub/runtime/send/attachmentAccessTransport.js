// Channel Hub Switchboard — authorized attachment access transport (R4B §9.4).
//
// A read-only GET against the sanctioned R4A2 access route. It returns a
// short-lived capability (url + expiry) for a SINGLE deliberate activation and
// retains nothing. Errors are content-free: an unauthorized/expired/missing
// access must not reveal why a foreign target failed. This module never signs a
// URL, never persists one, and adds no storage client.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class AttachmentAccessError extends Error {
  constructor(category, { status = 0, retryable = false } = {}) {
    super(category);
    this.name = "AttachmentAccessError";
    this.code = "channel_hub_attachment_access_error";
    this.category = category;
    this.status = status;
    this.retryable = retryable;
  }
}

function classify(error) {
  const status = Number(error?.response?.status || 0);
  const cancelled = error?.code === "ERR_CANCELED" || error?.name === "CanceledError";
  if (cancelled) return new AttachmentAccessError("cancelled", { retryable: false });
  if (!status) return new AttachmentAccessError("network_unavailable", { retryable: true });
  if (status === 429) return new AttachmentAccessError("rate_limited", { status, retryable: true });
  if (status >= 500) return new AttachmentAccessError("temporary_unavailable", { status, retryable: true });
  if (status === 401) return new AttachmentAccessError("unauthenticated", { status });
  // 403/404 and anything else collapse to one indistinguishable "unavailable"
  // so a foreign/expired/missing target cannot be told apart.
  return new AttachmentAccessError("unavailable", { status });
}

function positiveId(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function parseAccess(payload) {
  const access = payload?.access;
  const url = typeof access?.url === "string" ? access.url : null;
  if (payload?.version !== 1 || !url || !/^https?:\/\//i.test(url)) {
    throw new AttachmentAccessError("receipt_invalid", { retryable: true });
  }
  const expiresAt = typeof access?.expiresAt === "string" && Number.isFinite(Date.parse(access.expiresAt))
    ? access.expiresAt
    : null;
  // Return ONLY what a single open/download needs. Nothing here is retained by
  // the transport; the caller must open immediately and drop the reference.
  return { url, expiresAt };
}

export function createAttachmentAccessTransport({ client } = {}) {
  if (!client || typeof client.get !== "function") {
    throw new TypeError("Attachment access transport requires an HTTP client");
  }
  return Object.freeze({
    async requestAccess({ verseId, messageId, attachmentId } = {}, { signal } = {}) {
      if (!positiveId(Number(verseId)) || !UUID_RE.test(String(messageId || "")) || !UUID_RE.test(String(attachmentId || ""))) {
        throw new AttachmentAccessError("invalid_request");
      }
      try {
        const response = await client.get(
          `/verses/${Number(verseId)}/channel-hub/messages/${messageId}/attachments/${attachmentId}/access`,
          { signal },
        );
        return parseAccess(response?.data);
      } catch (error) {
        if (error instanceof AttachmentAccessError) throw error;
        throw classify(error);
      }
    },
  });
}

export const __test = Object.freeze({ classify, parseAccess, UUID_RE });
