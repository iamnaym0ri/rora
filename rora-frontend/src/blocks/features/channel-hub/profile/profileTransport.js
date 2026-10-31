import { unusableFileError } from '../../../../platform/mediaRefusal.js';
// Channel Hub Profile Overlay — transport.
//
// ONE projection request per explicit open. No polling, no heartbeat, no
// background refresh, no local/session storage, and no second "editable
// profile" fetch — entering edit mode costs zero requests because the
// projection already carries `editableFields`.
//
// The transport never interprets authority. It returns the raw envelope and a
// typed failure; the safe adapter decides what may be rendered.

import { textScreeningOutcome } from '../../../../platform/textScreeningOutcome.js';

export const PROFILE_FAILURE = Object.freeze({
  TEXT_SCREENING: "text_screening",
  UNAUTHORIZED: "unauthorized",
  DENIED: "denied",
  NOT_FOUND: "not_found",
  RATE_LIMITED: "rate_limited",
  UNAVAILABLE: "unavailable",
  OFFLINE: "offline",
  ABORTED: "aborted",
  MALFORMED: "malformed",
  CONFLICT: "conflict",
  INVALID: "invalid",
  FAILED: "failed",
  // H03 — a Verse whose recipe has no account surface at all. The read is
  // refused by policy, not by an outage, and it will be refused identically
  // every time. Folding it into UNAVAILABLE told the viewer to come back later
  // for something that is never coming back.
  RECIPE_UNSUPPORTED: "recipe_unsupported",
});

function failureForStatus(status, code = null) {
  if (status === 401) return PROFILE_FAILURE.UNAUTHORIZED;
  if (status === 403) return PROFILE_FAILURE.DENIED;
  if (status === 404) return PROFILE_FAILURE.NOT_FOUND;
  if (status === 409) {
    // The one 409 the profile read can produce that is a permanent property of
    // the Verse rather than a transient state of the service.
    return code === "CHANNEL_HUB_RECIPE_REQUIRED"
      ? PROFILE_FAILURE.RECIPE_UNSUPPORTED
      : PROFILE_FAILURE.UNAVAILABLE;
  }
  if (status === 429) return PROFILE_FAILURE.RATE_LIMITED;
  if (status === 503) return PROFILE_FAILURE.UNAVAILABLE;
  return PROFILE_FAILURE.FAILED;
}

/**
 * @param {object} http  an axios-shaped client (injected so contract tests can
 *                       drive the controller with no network at all).
 */
export function createProfileTransport(http) {
  return Object.freeze({
    /**
     * @returns {Promise<{ok:true, payload:object} | {ok:false, failure:string, status:number|null}>}
     */
    async readProfile({ verseId, subaccountId, signal }) {
      try {
        const response = await http.get(
          `/verses/${encodeURIComponent(verseId)}/channel-hub/profile/${encodeURIComponent(subaccountId)}`,
          { signal },
        );
        const payload = response?.data?.profile;
        if (!payload || typeof payload !== "object") {
          return { ok: false, failure: PROFILE_FAILURE.MALFORMED, status: response?.status ?? null };
        }
        return { ok: true, payload };
      } catch (error) {
        if (error?.name === "CanceledError" || error?.name === "AbortError" || error?.code === "ERR_CANCELED") {
          return { ok: false, failure: PROFILE_FAILURE.ABORTED, status: null };
        }
        const status = error?.response?.status ?? null;
        if (status == null) {
          return { ok: false, failure: PROFILE_FAILURE.OFFLINE, status: null };
        }
        return {
          ok: false,
          failure: failureForStatus(status, error?.response?.data?.code || null),
          status,
        };
      }
    },

    /**
     * ONE authoritative write per confirmed attempt.
     *
     * `me` is literal — the server derives the target from the authenticated
     * actor, so this transport has no way to address another member even if it
     * wanted to.
     *
     * @returns {Promise<{ok:true, payload:object}
     *   | {ok:false, failure:string, status:number|null, validation?:object, currentRevision?:number}>}
     */
    async saveProfile({ verseId, patch, expectedRevision, idempotencyKey }) {
      try {
        const response = await http.patch(
          `/verses/${encodeURIComponent(verseId)}/channel-hub/profile/me`,
          { patch, expectedRevision, idempotencyKey },
        );
        const payload = response?.data;
        if (response?.status !== 200 || payload?.ok !== true || payload.held || payload.code
          || !Number.isSafeInteger(payload.revision) || payload.revision < 0) {
          return { ok: false, failure: PROFILE_FAILURE.MALFORMED, status: response?.status ?? null };
        }
        return { ok: true, payload };
      } catch (error) {
        const status = error?.response?.status ?? null;
        const body = error?.response?.data || null;

        if (body?.committed === true || body?.state === 'released' || body?.reason === 'operation_committed') {
          return { ok: false, failure: PROFILE_FAILURE.MALFORMED, status };
        }

        const screening = textScreeningOutcome(error);
        if (screening) return { ok: false, failure: PROFILE_FAILURE.TEXT_SCREENING, status, screening };

        if (status == null) {
          return { ok: false, failure: PROFILE_FAILURE.OFFLINE, status: null };
        }
        if (status === 409) {
          return {
            ok: false,
            failure: PROFILE_FAILURE.CONFLICT,
            status,
            currentRevision: Number.isSafeInteger(body?.currentRevision) ? body.currentRevision : null,
          };
        }
        if (status === 400) {
          // A structured, public-safe field error the client can attach to the
          // right input. Never rendered as anything but text.
          return {
            ok: false,
            failure: PROFILE_FAILURE.INVALID,
            status,
            validation: body?.validation && typeof body.validation === "object"
              ? {
                field: typeof body.validation.field === "string" ? body.validation.field : null,
                message: typeof body.validation.message === "string"
                  ? body.validation.message
                  : "Your profile wasn't saved.",
              }
              : null,
          };
        }
        return { ok: false, failure: failureForStatus(status), status };
      }
    },

    /**
     * Profile picture intake through the recipe adapter over Resource Core.
     * The stable descriptor is saved; `src` is display-only and is stripped
     * from the mutation payload by the draft adapter.
     */
    async uploadPicture({ verseId, slot, file, idempotencyKey, signal }) {
      const form = new FormData();
      form.append("file", file);
      form.append("slot", slot);
      form.append("idempotencyKey", idempotencyKey);
      try {
        const response = await http.post(
          `/verses/${encodeURIComponent(verseId)}/channel-hub/profile/media`,
          form,
          { signal },
        );
        const descriptor = response?.data?.descriptor;
        if (!descriptor || typeof descriptor.resourceId !== "string"
          || typeof descriptor.renditionKey !== "string" || typeof descriptor.src !== "string") {
          return { ok: false, failure: PROFILE_FAILURE.MALFORMED };
        }
        return {
          ok: true,
          descriptor: {
            resourceId: descriptor.resourceId,
            renditionKey: descriptor.renditionKey,
            src: descriptor.src,
          },
        };
      } catch (error) {
        if (error?.name === "CanceledError" || error?.name === "AbortError") {
          return { ok: false, failure: PROFILE_FAILURE.ABORTED };
        }
        const status = error?.response?.status ?? null;
        if (unusableFileError(error)) return { ok: false, failure: PROFILE_FAILURE.INVALID, status, code: error.response.data.code };
        if (status == null) return { ok: false, failure: PROFILE_FAILURE.OFFLINE };
        return { ok: false, failure: failureForStatus(status), status };
      }
    },

    /** Best-effort disposal for an uploaded descriptor abandoned before save. */
    async discardPicture({ verseId, resourceId, signal }) {
      try {
        await http.delete(
          `/verses/${encodeURIComponent(verseId)}/channel-hub/profile/media/${encodeURIComponent(resourceId)}`,
          { signal },
        );
        return { ok: true };
      } catch (error) {
        if (error?.name === "CanceledError" || error?.name === "AbortError") {
          return { ok: false, failure: PROFILE_FAILURE.ABORTED };
        }
        const status = error?.response?.status ?? null;
        if (status == null) return { ok: false, failure: PROFILE_FAILURE.OFFLINE };
        return { ok: false, failure: failureForStatus(status), status };
      }
    },
  });
}
