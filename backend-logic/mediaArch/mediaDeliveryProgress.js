import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mediaRpc } from './mediaInvalidation.js';
import { logger } from '../shared/logger.js';
import { runWithRequestContext } from '../shared/requestContext.js';

const HEADER = 'X-Rora-Media-Delivery';
function ticketKey() {
  // Match the existing reference signer, with a different derivation domain.
  const secret = process.env.RORA_MEDIA_REFERENCE_SECRET || process.env.SESSION_SECRET;
  if (!secret) throw new Error('Media progress signing configuration missing');
  return createHash('sha256').update('rora-media-progress-v1\0' + secret).digest();
}
export function makeDeliveryTicket(generation, now = Date.now()) {
  const nonce = randomBytes(12), cipher = createCipheriv('aes-256-gcm', ticketKey(), nonce);
  const data = Buffer.concat([cipher.update(JSON.stringify({ g: String(generation), exp: now + 900_000 })), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64url');
}
export function readDeliveryTicket(ticket, now = Date.now()) {
  if (!/^[A-Za-z0-9_-]{50,250}$/.test(ticket || '')) throw new Error('Invalid progress receipt');
  const data = Buffer.from(ticket, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', ticketKey(), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  const parsed = JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString());
  if (!/^\d{1,19}$/.test(parsed.g) || !Number.isFinite(parsed.exp) || parsed.exp < now || parsed.exp > now + 900_000) throw new Error('Expired progress receipt');
  return parsed.g;
}

// Preserve existing response bodies. The exposed header is an encrypted,
// short-lived progress receipt containing no user, object or private URL.
//
// A receipt names the media change THIS request caused, nothing else. The
// database client tags every PostgREST call made while serving the request
// with an opaque request id (shared/requestContext.js); the invalidation
// trigger records the generation its own transactions produced against that
// id; the response asks for exactly that generation. The previous version
// compared the GLOBAL generation before and after any mutation, so a thread
// read or a presence heartbeat that overlapped somebody else's media change got
// a receipt and polled for a whole two-pass drain (Phase 8B round 2: 19 polls
// in a quiet minute on Android, 16 over ~80 s on the iPhone).
const MUTATIONS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
export function createMediaDeliveryProgress({ rpc = mediaRpc, newRequestId = () => randomBytes(18).toString('base64url') } = {}) {
  return (req, res, next) => {
    if(req.path==='/rora/main/logout')return next();
    if (!MUTATIONS.has(req.method) || !/^\/(rora|verses|p)(\/|$)/.test(req.path)) return next();
    try {
      ticketKey();
    } catch {
      return res.status(503).set('Cache-Control', 'no-store').json({ code: 'media_delivery_unavailable', message: 'Changes are temporarily unavailable. Please try again.' });
    }
    const context = { requestId: newRequestId(), wrote: false };
    const send = res.json.bind(res);
    let sending = false;
    res.json = body => {
      if (sending) return res;
      sending = true;
      // No database write, no media change of this request's to wait for.
      if (!context.wrote) return send(body);
      void (async () => {
        try {
          const generation = await rpc('media_request_generation_v1', { p_request_id: context.requestId });
          if (generation !== null && generation !== undefined) res.set(HEADER, makeDeliveryTicket(generation));
        } catch {
          res.set(HEADER, 'unconfirmed');
          logger.error({ code: 'media_delivery_progress_unconfirmed' }, 'Mutation returned without confirmed delivery progress');
        }
        send(body);
      })();
      return res;
    };
    return runWithRequestContext(context, next);
  };
}
export function createDeliveryStatusHandler({ rpc = mediaRpc } = {}) {
  return async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    let generation;
    try { generation = readDeliveryTicket(req.params.ticket); }
    catch { return res.status(404).json({ code: 'media_progress_receipt_unavailable' }); }
    try {
      const progress = await rpc('media_delivery_progress_v1', { p_generation: generation });
      if (!progress) throw new Error('Missing progress');
      return res.json(progress);
    } catch { return res.status(503).json({ complete: false, state: 'unconfirmed' }); }
  };
}
