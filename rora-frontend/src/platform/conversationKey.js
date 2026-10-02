// Notification contract v2 §5.1: a conversation's key `g` is the first 16
// bytes, as 32 lowercase hex, of HMAC-SHA256(conversationSecret,
// "rora.push.conversation.v1|" + threadId). The secret comes with each v2
// registration and differs per installation binding, so the key is opaque to
// Apple and Google and dies with the binding. JS uses it to clear a
// conversation's notification after it is read here, and to tell native which
// conversation is on screen. No imports, so node tests can load it.
const LABEL = 'rora.push.conversation.v1|';

function base64UrlBytes(value) {
  if (typeof value !== 'string') return null;
  const body = value.replace(/=+$/, '');
  if (!/^[A-Za-z0-9_-]+$/.test(body)) return null;
  try {
    const base64 = body.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

/** The 32-hex key for a Main thread id, or null when it cannot be computed. */
export async function conversationKey(secret, threadId, subtle = globalThis.crypto?.subtle) {
  const id = String(threadId ?? '');
  const bytes = base64UrlBytes(secret);
  if (!subtle || !bytes || bytes.length !== 32 || !/^\d{1,19}$/.test(id)) return null;
  const key = await subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await subtle.sign('HMAC', key, new TextEncoder().encode(LABEL + id)));
  return Array.from(mac.subarray(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
