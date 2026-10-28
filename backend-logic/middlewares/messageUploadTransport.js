import { Transform } from 'node:stream';
import multer from 'multer';
import { uploadChat, uploadReliableAttachment, CHAT_ATTACHMENT_LIMITS, mapUploadError, attachUploadContext } from './multer.js';
import { MESSAGE_ATTACHMENT_MAX_BYTES } from '../shared/uploadByteLimits.js';
import { surfaceAllows } from '../shared/mediaClasses.js';

export const MESSAGE_MULTIPART_ALLOWANCE_BYTES = 1_048_576;
export const MESSAGE_UPLOAD_TIMEOUT_MS = 240_000;
const HUB_CURRENT_FILE_BYTES = 10 * 1024 * 1024;
const uploadLease = Symbol('messageUploadLease');

// Capacity covers parsing AND the downstream handler, which retains file
// buffers while preparing/storing them. It is per process, not a cluster quota
// or a bound on all native allocations. Existing route rate limits still run.
export function createMessageUploadTransport({ maxActiveRequests = 2, requestTimeoutMs = MESSAGE_UPLOAD_TIMEOUT_MS } = {}) {
  if (!Number.isSafeInteger(maxActiveRequests) || maxActiveRequests < 1
      || !Number.isSafeInteger(requestTimeoutMs) || requestTimeoutMs < 1) {
    throw new TypeError('Invalid message upload transport limits');
  }
  const activeActors = new Set();
  let active = 0;

  function wrap(parser, maxBodyBytes) {
    return function boundedMessageUpload(req, res, next) {
      // JSON/text-only sends keep their existing body parser and availability.
      if (!/^multipart\//i.test(String(req.headers['content-type'] || ''))) return parser(req, res, next);
      const actor = Number(req.user?.id || req.session?.user?.id);
      const reject = (status, body, retryAfter) => {
        req.pause();
        res.shouldKeepAlive = false;
        res.setHeader('Connection', 'close');
        if (retryAfter) res.setHeader('Retry-After', String(retryAfter));
        // Deliver the typed response before closing an unread request. Never
        // drain an unbounded or stalled body just to return its rejection.
        res.once('finish', () => { if (!req.complete) req.destroy(); });
        return res.status(status).json(body);
      };
      if (!Number.isSafeInteger(actor) || actor <= 0) return reject(401, { code: 'UNAUTHENTICATED', message: 'Unauthorized' });
      const declared = req.headers['content-length'];
      if (declared != null && (!/^\d+$/.test(String(declared)) || !Number.isSafeInteger(Number(declared)))) {
        return reject(400, { code: 'upload_error', message: 'Invalid upload payload.' });
      }
      const tooLarge = { code: 'file_too_large', message: 'Upload request exceeds size limit.', reason: 'request_body_too_large' };
      if (declared != null && Number(declared) > maxBodyBytes) return reject(400, tooLarge);
      if (active >= maxActiveRequests || activeActors.has(actor)) {
        return reject(503, { code: 'media_upload_transient', message: 'The upload could not be completed right now. Please retry.', reason: 'upload_capacity' }, 3);
      }
      active++;
      activeActors.add(actor);
      let released = false;
      let handling = false;
      const release = () => {
        if (released) return;
        released = true;
        active--;
        activeActors.delete(actor);
        res.off('finish', releaseIfIdle);
        res.off('close', releaseIfIdle);
      };
      const releaseIfIdle = () => { if (!handling) release(); };
      req[uploadLease] = { release, start: () => { handling = true; } };
      res.once('finish', releaseIfIdle);
      res.once('close', releaseIfIdle);

      let finished = false;
      let bodyEnded = false;
      let parsed = false;
      let bytes = 0;
      let timer;
      const input = new Transform({
        transform(chunk, encoding, callback) {
          bytes += chunk.length;
          if (bytes > maxBodyBytes) {
            fail(400, tooLarge);
            callback();
          } else callback(null, chunk);
        },
      });
      // Multer only consumes a request stream plus headers/get here. Keep the
      // real Express request/connection intact for authentication and services.
      input.headers = req.headers;
      input.get = name => req.get(name);
      input.on('error', () => {}); // parser cleanup can destroy this stream

      function cleanup() {
        clearTimeout(timer);
        req.off('aborted', aborted);
        req.off('error', aborted);
        input.off('finish', ended);
        res.off('close', disconnected);
      }
      function fail(status, body, retryAfter) {
        if (finished) return;
        finished = true;
        cleanup();
        req.unpipe(input);
        input.destroy();
        // No parsed body/files escape on a failure; no downstream write ran.
        delete input.file;
        delete input.files;
        delete input.body;
        if (res.destroyed) release();
        else reject(status, body, retryAfter);
      }
      function aborted() {
        fail(400, { code: 'upload_error', message: 'Invalid upload payload.' });
      }
      function disconnected() {
        if (finished) return;
        finished = true;
        cleanup();
        req.unpipe(input);
        input.destroy();
      }
      function ready() {
        // Multer can finish at the closing multipart boundary. Do not start a
        // mutation until the HTTP body, including any epilogue, has been counted.
        if (finished || !parsed || !bodyEnded) return;
        finished = true;
        cleanup();
        req.body = input.body;
        if (input.file) req.file = input.file;
        if (input.files) req.files = input.files;
        next();
      }
      function ended() {
        bodyEnded = true;
        clearTimeout(timer);
        ready();
      }
      input.once('finish', ended);
      req.once('aborted', aborted);
      req.once('error', aborted);
      res.once('close', disconnected);
      timer = setTimeout(() => fail(503, {
        code: 'media_upload_transient', message: 'The upload could not be completed right now. Please retry.', reason: 'upload_request_timeout',
      }, 3), requestTimeoutMs);
      timer.unref?.();
      parser(input, res, error => {
        if (finished) return;
        if (error) {
          const mapped = mapUploadError(error);
          return fail(mapped?.status || 400, mapped?.body || { code: 'upload_error', message: 'Invalid upload payload.' });
        }
        parsed = true;
        ready();
      });
      if (!finished) req.pipe(input);
    };
  }

  return Object.freeze({
    // A disconnected client does not cancel an already-running service. Keep
    // its capacity until that promise settles, even if the response closed.
    run(handler) {
      return async (req, res, next) => {
        const lease = req[uploadLease];
        lease?.start();
        try { return await handler(req, res, next); }
        finally { lease?.release(); delete req[uploadLease]; }
      };
    },
    // Current endpoints keep their counts, types, names and per-file limits.
    chat: wrap(uploadChat.array('attachments', CHAT_ATTACHMENT_LIMITS.files), CHAT_ATTACHMENT_LIMITS.files * CHAT_ATTACHMENT_LIMITS.fileSize + MESSAGE_MULTIPART_ALLOWANCE_BYTES),
    channelHub: wrap(uploadReliableAttachment.single('attachment'), HUB_CURRENT_FILE_BYTES + MESSAGE_MULTIPART_ALLOWANCE_BYTES),
    // Future authenticated staging routes choose the surface in source code.
    // This parser alone grants no target/storage authority or send entitlement.
    stage(surface) {
      if (!['chat', 'channelHub'].includes(surface)) throw new TypeError('Invalid message attachment surface');
      const parser = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: MESSAGE_ATTACHMENT_MAX_BYTES, files: 1, fields: 5, parts: 7, fieldNestingDepth: 0 },
        fileFilter: (req, file, callback) => { attachUploadContext(req, file); callback(surfaceAllows(surface, file.mimetype) ? null : Object.assign(new Error('Unsupported attachment type.'), { code: 'unsupported_media_type' }), true); },
      }).single('attachment');
      return wrap(parser, MESSAGE_ATTACHMENT_MAX_BYTES + MESSAGE_MULTIPART_ALLOWANCE_BYTES);
    },
  });
}

export const messageUploadTransport = createMessageUploadTransport();
