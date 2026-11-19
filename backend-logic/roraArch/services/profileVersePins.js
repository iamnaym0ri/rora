// 2.2.19k S2 (owner brief P1–P4): pinned profile Verse posts.
//
// The database is the authority (migration 61): `pin_profile_verse_v1` holds the
// limit of PROFILE_VERSE_PIN_LIMIT under a per-owner lock and allows only the
// owner's own published post; triggers drop a pin when the post or the Verse
// leaves the profile. This module is the API's side of that contract: it reads
// an owner's pins and maps a pin or unpin answer to the client contract.
//
// Dependency-injected (`client` is the PostgREST client, `hidesDraft` the
// outreach draft guard), so the pgproof drives this exact code against a real
// PostgreSQL through tests/helpers/pgRestSubset.mjs.

import { PROFILE_VERSE_PIN_LIMIT } from "../contracts/profileVerseLibrary.js";

export const PIN_REFUSALS = Object.freeze({
  NOT_PUBLISHED: Object.freeze({
    status: 404,
    error: "This Verse is not published on your profile.",
    userMessage: "Only Verse posts on your profile can be pinned.",
  }),
  NOT_OWNER: Object.freeze({
    status: 403,
    error: "Only the owner can pin this Verse post.",
    userMessage: "You can only pin your own Verse posts.",
  }),
  PIN_LIMIT_REACHED: Object.freeze({
    status: 409,
    error: "Pin limit reached.",
    userMessage: `You can pin up to ${PROFILE_VERSE_PIN_LIMIT} Verse posts. Unpin one first.`,
  }),
});

function positiveInt(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function isoOrNull(value) {
  if (value == null) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

export function makeProfileVersePins({ client, hidesDraft = async () => false, logger = null }) {
  /**
   * The owner's pins, newest Verse first, as `{ verseId, pinnedAt }`. Who may
   * SEE each one is not decided here: the library reads the pinned rows under
   * the viewer's own filters. Fails soft to no pins (logged): a profile without
   * its pins is still a correct profile, and a missing pin never widens what a
   * viewer sees.
   */
  async function readPins(ownerUserId) {
    const ownerId = positiveInt(ownerUserId);
    if (!ownerId) return [];
    try {
      const { data, error } = await client.rpc("profile_verse_pins_v1", { p_owner: ownerId });
      if (error) throw error;
      return (Array.isArray(data) ? data : [])
        .map((row) => ({ verseId: positiveInt(row?.verse_id), pinnedAt: isoOrNull(row?.pinned_at) }))
        .filter((pin) => pin.verseId)
        .sort((a, b) => b.verseId - a.verseId);
    } catch (err) {
      logger?.warn?.({ err, context: "profileVersePins.read", ownerUserId: ownerId }, "Profile Verse pins unavailable");
      return [];
    }
  }

  /**
   * Pin (`pin: true`) or unpin one of the owner's Verse posts. Answers
   * `{ ok:true, pinned, changed, pins }` (pins: verse ids as strings, newest
   * Verse first) or `{ ok:false, code }` with a PIN_REFUSALS code. Unpin only
   * ever removes the caller's own pin, so it is idempotent and refuses nothing.
   * A database failure throws.
   */
  async function changePin({ ownerUserId, verseId, pin }) {
    const ownerId = positiveInt(ownerUserId);
    const numericVerseId = positiveInt(verseId);
    if (!ownerId || !numericVerseId) return { ok: false, code: "NOT_PUBLISHED" };
    // An outreach draft never appears in a profile library, so it cannot hold a pin.
    if (pin && await hidesDraft({ verseId: numericVerseId, ownerId })) return { ok: false, code: "NOT_PUBLISHED" };
    const { data, error } = await client.rpc(pin ? "pin_profile_verse_v1" : "unpin_profile_verse_v1", {
      p_owner: ownerId,
      p_verse: numericVerseId,
    });
    if (error) throw Object.assign(new Error(error.message || "Pin change failed"), { code: error.code });
    if (!data || typeof data !== "object") throw new Error("Pin answer missing");
    if (data.ok !== true) {
      if (!PIN_REFUSALS[data.code]) throw new Error(`Unexpected pin refusal ${String(data.code)}`);
      return { ok: false, code: data.code };
    }
    return {
      ok: true,
      pinned: data.pinned === true,
      changed: data.changed === true,
      pins: (Array.isArray(data.pins) ? data.pins : []).map(positiveInt).filter(Boolean).map(String),
    };
  }

  /** Express handler for PUT (`pin: true`) or DELETE (`pin: false`) /profile/verses/:verseId/pin. */
  function routeHandler(pin) {
    const context = pin ? "profileVersePins.pin" : "profileVersePins.unpin";
    return async function profileVersePinRoute(req, res) {
      const ownerUserId = positiveInt(req.session?.user?.id);
      const verseId = positiveInt(req.params?.verseId);
      try {
        const outcome = await changePin({ ownerUserId, verseId, pin });
        if (!outcome.ok) {
          const refusal = PIN_REFUSALS[outcome.code];
          return res.status(refusal.status).json({ ok: false, code: outcome.code, error: refusal.error, userMessage: refusal.userMessage });
        }
        if (outcome.changed) {
          logger?.info?.({ context, verseId, ownerUserId, pins: outcome.pins.length },
            pin ? "Profile Verse post pinned" : "Profile Verse post unpinned");
        }
        return res.json({ ok: true, pinned: outcome.pinned, pins: outcome.pins });
      } catch (err) {
        logger?.error?.({ err, context, verseId }, "Profile Verse pin change failed");
        return res.status(500).json({
          ok: false,
          code: "PIN_FAILED",
          error: pin ? "Failed to pin this Verse post" : "Failed to unpin this Verse post",
        });
      }
    };
  }

  return { readPins, changePin, routeHandler };
}
