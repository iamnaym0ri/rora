// COMMAND PANEL V2 — Phase 5a. The one frontend transport onto the outlet read.
//
//   GET /verses/:id/services
//
// It follows the discipline Phase 4 established for telemetry: take an injected
// transport, validate the request, map a transport failure to a typed read
// error, and return the backend's object WITHOUT cloning, defaulting,
// flattening or replacing any value envelope. A surface that shows a service
// result renders the three-state envelope it was given; nothing here decides
// what "unavailable" should look like as a number.
//
// THE PROPERTY THIS FILE EXISTS TO PRESERVE. Every label a surface needs — the
// service's own label and summary, the label and kind of each result it
// produced, the label of each data class it taps — arrives as DATA in the
// response, carried from that service's own declaration. Nothing here, and
// nothing downstream of here, may name a service. Phase 2 proved the panel need
// not know a recipe; a service identifier must not become the same defect in
// different clothes, and `serviceBindingContract.mjs` greps for exactly that.

const READ_ERROR_MESSAGES = Object.freeze({
  permission_denied: "You do not have permission to see this Verse's attached services.",
  invalid_request: "That is not a Verse this surface can read.",
  invalid_response: "The service read returned an invalid response.",
  read_failed: "Attached services could not be read right now.",
});

export class VerseServiceReadError extends Error {
  constructor(reason = "read_failed", message = null, { status = null, traceId = null } = {}) {
    super(message || READ_ERROR_MESSAGES[reason] || READ_ERROR_MESSAGES.read_failed);
    this.name = "VerseServiceReadError";
    this.reason = reason;
    this.status = status;
    this.traceId = traceId;
  }
}

function serviceReadReason(error) {
  const status = Number(error?.response?.status || 0);
  if (status === 401 || status === 403) return "permission_denied";
  if (status === 400 || status === 404) return "invalid_request";
  return "read_failed";
}

/**
 * Read the Verse's attached services.
 *
 * Returns the backend `services` object unchanged. It carries its own
 * three-state `state`/`reason` at the top level, so a caller can distinguish
 * "the outlet storage is not reachable" from "nothing is attached" without this
 * module having decided for it.
 */
export async function readVerseServices({ transport, verseId } = {}) {
  if (!transport?.get || !verseId) throw new VerseServiceReadError("invalid_request");

  try {
    const response = await transport.get(
      `/verses/${encodeURIComponent(String(verseId))}/services`,
    );
    const services = response?.data?.services;
    if (
      !services
      || typeof services !== "object"
      || !Array.isArray(services.attached)
      || !Array.isArray(services.available)
    ) {
      throw new VerseServiceReadError("invalid_response", null, {
        status: response?.status || null,
        traceId: response?.data?.traceId || null,
      });
    }
    return services;
  } catch (error) {
    if (error instanceof VerseServiceReadError) throw error;
    throw new VerseServiceReadError(serviceReadReason(error), null, {
      status: error?.response?.status || null,
      traceId: error?.response?.data?.traceId || null,
    });
  }
}

// ─── COMMAND PANEL V2 — Phase 6. The write side. ─────────────────────────────
//
// 5d §H10 left the question open: attaching, pausing and detaching are POSTs
// behind `verse.services.manage`, the Insights section makes no write by
// contract, and 5d listed available services read-only, saying Phase 6 should
// decide whether they become commands.
//
// THE DECISION AND ITS REASONING. They become CONTROLS INSIDE the section, not
// command ROWS in the panel. Phase 0 §C1 already settled the general form of
// this question when it declined to mark `members:moderate` and
// `moderation:queue` as destructive rows: a row that OPENS a surface where
// destruction happens should not confirm, because at row-press time the
// operator has not chosen a target — "the destructive act inside is confirmed
// at the same boundary, which is the better place, because that is where the
// operator knows the target." A "Detach service" row would have to ask before
// the owner has said WHICH service. The control belongs where the service is
// named, and it crosses the same `confirmDestructive` boundary from there.
//
// Every action returns the backend's binding object or throws a typed error, so
// the caller reports an outcome rather than reloading and hoping.

const LIFECYCLE_ERROR_MESSAGES = Object.freeze({
  permission_denied: "You do not have permission to change this Verse's services.",
  invalid_request: "That service change could not be made.",
  conflict: "That service is not in a state where this change is possible.",
  unavailable: "The service outlet is not reachable right now.",
  write_failed: "The service change could not be completed.",
});

export const SERVICE_LIFECYCLE_ACTIONS = Object.freeze(["attach", "pause", "resume", "detach"]);

export class VerseServiceWriteError extends Error {
  constructor(reason = "write_failed", message = null, { status = null, traceId = null } = {}) {
    super(message || LIFECYCLE_ERROR_MESSAGES[reason] || LIFECYCLE_ERROR_MESSAGES.write_failed);
    this.name = "VerseServiceWriteError";
    this.reason = reason;
    this.status = status;
    this.traceId = traceId;
  }
}

function serviceWriteReason(error) {
  const status = Number(error?.response?.status || 0);
  if (status === 401 || status === 403) return "permission_denied";
  if (status === 400 || status === 404) return "invalid_request";
  if (status === 409) return "conflict";
  if (status === 503) return "unavailable";
  return "write_failed";
}

/**
 * Attach, pause, resume or detach a service on this Verse.
 *
 * `action` is validated against a fixed list here so a caller cannot construct
 * an arbitrary path segment, and `serviceKey` is only ever forwarded — this
 * module still never names a service.
 */
export async function changeVerseServiceBinding({ transport, verseId, serviceKey, action, reason = null } = {}) {
  if (!transport?.post || !verseId || !serviceKey || !SERVICE_LIFECYCLE_ACTIONS.includes(action)) {
    throw new VerseServiceWriteError("invalid_request");
  }
  try {
    const response = await transport.post(
      `/verses/${encodeURIComponent(String(verseId))}/services/${encodeURIComponent(String(serviceKey))}/${action}`,
      reason ? { reason } : {},
    );
    const binding = response?.data?.binding;
    if (!binding || typeof binding !== "object") {
      throw new VerseServiceWriteError("write_failed", null, {
        status: response?.status || null,
        traceId: response?.data?.traceId || null,
      });
    }
    return binding;
  } catch (error) {
    if (error instanceof VerseServiceWriteError) throw error;
    // The outlet answers a refusal with a NAMED reason (`serviceOutletRoutes`
    // maps every `OUTLET_REFUSAL` to a status). Carrying it through means the
    // surface can say "that binding is already detached" instead of "failed".
    const backendReason = error?.response?.data?.reason;
    throw new VerseServiceWriteError(serviceWriteReason(error), error?.response?.data?.code === "SERVICE_NOT_OFFERED"
      ? "This add-on isn’t available in this Verse."
      : backendReason ? String(backendReason).replaceAll("_", " ") : null, {
      status: error?.response?.status || null,
      traceId: error?.response?.data?.traceId || null,
    });
  }
}
