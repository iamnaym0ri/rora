// Translation Layer V1 — in-process invocation of existing Express handlers.
//
// Why this exists.
//
// The blueprint says the resolver "calls the existing creation path". Two of
// the authorities it must call are not callable functions — they are Express
// handlers that take `(req, res)` and write their result to the wire:
//
//   verseService.createVerseInstance   — Verse creation, moderation, compile,
//                                        layout gate, binding, canonicalization
//   verseService.createAestheticPost   — Reader-aware Work publication
//
// (By contrast `updateReaderCuratorProfile`, `mutateReaderWork` and the whole
// Design Studio service ARE plain functions, and the resolver calls those
// directly. This bridge is used only where no callable seam exists.)
//
// What this is NOT: it is not a bypass. Every gate inside those handlers still
// runs — the authenticated user, slug uniqueness, identity-text moderation,
// compile and payload validation, the Reader layout authority, the default
// Design Studio binding, canonicalization. We supply a request and capture a
// response; we do not skip a line of the handler.
//
// What it deliberately DOES skip is transport middleware: rate limiters and
// multipart parsing. That is correct and intentional. Those protect the HTTP
// edge, and the translation route carries its own rate limit at that edge. It
// also matters concretely: `/verses/aesthetic/posts/create` is limited to five
// requests per minute, and a plan may legitimately publish six works — going
// over the wire would fail the sixth for a reason that has nothing to do with
// authority.
//
// The handlers are invoked with a REAL authenticated user id taken from the
// live request. There is no service actor, and this bridge cannot manufacture
// one: it has no way to produce a user, only to carry one it was given.

import { buildVerseRuntimeContext } from "../../shared/verseRuntimeContext.js";

/**
 * A minimal Express-compatible response that records rather than transmits.
 * It implements exactly the surface the target handlers use: `status`, `json`,
 * `set`, `send`, and `locals` (which `getTraceId` writes a trace id into).
 */
function createCapturingResponse() {
  const captured = { status: 200, body: undefined, headers: {}, sent: false };
  const response = {
    locals: {},
    status(code) {
      captured.status = Number(code) || 500;
      return response;
    },
    set(field, value) {
      if (field && typeof field === "object") Object.assign(captured.headers, field);
      else captured.headers[String(field)] = value;
      return response;
    },
    setHeader(field, value) {
      captured.headers[String(field)] = value;
      return response;
    },
    json(payload) {
      captured.body = payload;
      captured.sent = true;
      return response;
    },
    send(payload) {
      captured.body = payload;
      captured.sent = true;
      return response;
    },
    end() {
      captured.sent = true;
      return response;
    },
  };
  return { response, captured };
}

/**
 * Invoke an Express handler in-process.
 *
 * @param {(req: object, res: object) => Promise<unknown>} handler
 * @param {object}  input
 * @param {object}  input.user            The authenticated user from the live request.
 * @param {object}  [input.body]
 * @param {object}  [input.params]
 * @param {object}  [input.query]
 * @param {Array}   [input.files]         Multer's output shape; `[]` means "no uploads".
 * @param {boolean} [input.verseRuntimeContext]  Attach `req.verseCtx`, as
 *                  `attachVerseRuntimeContext` would for routes that need it.
 *
 * @returns {Promise<{ status: number, body: any, sent: boolean }>}
 */
export async function callHandler(handler, {
  user,
  body = {},
  params = {},
  query = {},
  files = null,
  verseRuntimeContext = false,
} = {}) {
  if (!user || !user.id) {
    throw new Error("requestBridge: an authenticated user is required.");
  }

  const request = {
    user,
    // Several handlers read the session as an alternative actor source. Mirror
    // the same user rather than leaving a hole a future edit could read as
    // "unauthenticated".
    session: { user },
    body,
    params,
    query,
    headers: {},
    method: "POST",
    get(name) {
      return this.headers[String(name).toLowerCase()];
    },
  };
  if (files !== null) request.files = files;
  if (verseRuntimeContext) request.verseCtx = buildVerseRuntimeContext(request);

  const { response, captured } = createCapturingResponse();
  await handler(request, response);

  if (!captured.sent) {
    throw new Error("requestBridge: handler returned without producing a response.");
  }
  return { status: captured.status, body: captured.body, sent: true };
}
