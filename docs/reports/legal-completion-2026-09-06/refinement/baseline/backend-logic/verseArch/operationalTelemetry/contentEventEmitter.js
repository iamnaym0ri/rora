// COMMAND PANEL V2 — Phase 5b. The content emission seam.
//
// WHERE THE EMITTERS LIVE, AND WHY IT IS NOT WHERE PHASE 3 PUT ITS OWN.
//
// Phase 3 emits from a response observer plus the command seam and argued
// explicitly against editing every canonical writer. That reasoning was right
// for what Phase 3 observes and does NOT transfer here, for one decisive
// reason: a response observer sees a path, a method and a status code. It never
// sees the row that was written. A moderation finding has to point at something
// that still exists when someone reads the finding, so a content event whose
// subject is "some POST to /reader/works succeeded" is worthless — it names no
// durable item. The only code that knows the id is the writer that produced it.
//
// So this module is called from the canonical writers, and from nowhere else.
// It is deliberately ONE module rather than emission logic copied into each:
// the vocabulary, the coordinate shape and the failure discipline live here, and
// a writer supplies facts.
//
// EMISSION IS BEST-EFFORT AND CAN NEVER FAIL THE OPERATION IT OBSERVES.
// Phase 3 established this and it applies harder here: a telemetry write that
// breaks a member's post is worse than a missing data point. Every function
// below is `void`-safe — it catches everything, returns a result object rather
// than throwing, and is called in the fire-and-forget style the write paths
// already use for `moderateSharedContent`. `emitContentEvent` never rejects.
//
// A REFERENCE, NOT A SNAPSHOT. The metadata carried is an id, a kind, a change
// verb and two bounded facets (`has_media`, `visibility`). No title, no body,
// no filename, no URL. Phase 3 states that this table's metadata never stores
// user content, and storing content here would create a second copy of it with
// 90-day retention that no deletion path reaches — a privacy surface nobody
// asked for, in a table whose size profile has nothing like it.

import { logger as defaultLogger } from "../../shared/logger.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import { operationalTelemetryService as defaultTelemetry } from "./operationalTelemetryService.js";
import {
  CONTENT_CHANGE,
  CONTENT_KIND,
  OPERATIONAL_TARGET_TYPE,
  contentEventNameFor,
  isKnownContentKind,
} from "./operationalTelemetryVocabulary.js";

export { CONTENT_CHANGE, CONTENT_KIND };

// ─── PHASE 5b.1 — WHO WANTS TO KNOW A CONTENT EVENT LANDED ─────────────────
//
// A registry, not an import. The moderation review scheduler needs to hear that
// a Verse produced content, and the naive wiring — the emitter importing the
// scheduler — is a genuine module CYCLE: emitter → scheduler → runner →
// findingWriter → verseModerationService → verseResourceService → emitter.
// ESM tolerates cycles and then bites during initialization order.
//
// So the emitter announces and knows nothing about who listens. The scheduler
// registers itself when an operator starts it; with nothing registered this is
// a `Set` of size zero and one branch.
//
// A LISTENER CAN NEVER BREAK AN EMISSION. Each is called inside its own
// try/catch, after the event is already durable.
const emissionListeners = new Set();

/** Register a listener. Returns an unsubscribe function. */
export function onContentEventEmitted(listener) {
  if (typeof listener !== "function") return () => {};
  emissionListeners.add(listener);
  return () => emissionListeners.delete(listener);
}

/** Test seam: how many listeners are attached right now. */
export function contentEventListenerCount() {
  return emissionListeners.size;
}

function positiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function boundedToken(value, max = 64) {
  const clean = String(value ?? "").trim();
  return clean ? clean.slice(0, max) : null;
}

export function makeContentEventEmitter({
  telemetry = defaultTelemetry,
  resolveRecipeInstance = getActiveRecipeInstanceForVerse,
  logger = defaultLogger,
} = {}) {
  /**
   * Observe one content lifecycle change.
   *
   * Returns `{ emitted, reason? }` and NEVER throws. A caller that awaits it
   * cannot be broken by it; a caller that does not await it is equally safe,
   * because nothing inside rejects.
   */
  async function emitContentEvent({
    verseId,
    contentKind,
    contentId,
    change,
    actorUserId = null,
    actorSubaccountId = null,
    hasMedia = null,
    visibility = null,
    // A writer that already knows the recipe instance passes it, so the common
    // path costs no extra read. A writer that does not passes nothing and this
    // resolves it — the Verse's active instance is a server-side fact and is
    // never taken from a client.
    recipeKey = null,
    recipeInstanceId = null,
  } = {}) {
    try {
      const verse = positiveNumber(verseId);
      const kind = boundedToken(contentKind, 40);
      const id = boundedToken(contentId, 160);
      const eventName = contentEventNameFor(change);

      if (!verse) return { emitted: false, reason: "no_verse_scope" };
      if (!isKnownContentKind(kind)) return { emitted: false, reason: "unknown_content_kind" };
      if (!id) return { emitted: false, reason: "no_content_id" };
      if (!eventName) return { emitted: false, reason: "unknown_change" };

      let scopeKey = boundedToken(recipeKey, 64);
      let scopeInstance = boundedToken(recipeInstanceId, 80);
      if (!scopeKey || !scopeInstance) {
        // Phase 3 requires a recipe instance on every operational event, so a
        // Verse with no active instance emits nothing rather than emitting
        // something unattributable. That is a real exclusion — predefined
        // Verses have no recipe instance at all — and it is stated rather than
        // hidden: the content class covers self-Verses, which is what a
        // Command Panel service is bound to in the first place.
        const instance = await resolveRecipeInstance(verse);
        scopeKey = boundedToken(instance?.recipe_key, 64);
        scopeInstance = boundedToken(instance?.id, 80);
        if (!scopeKey || !scopeInstance) {
          return { emitted: false, reason: "no_active_recipe_instance" };
        }
      }

      const result = await telemetry.emit({
        verseId: verse,
        recipeKey: scopeKey,
        recipeInstanceId: scopeInstance,
        eventName,
        // The target type stays `verse` because Phase 3's target-type CHECK is
        // closed and widening it would be a second reviewed migration. The kind
        // rides in `target_key` — bounded, and the exact column Phase 3's fold
        // index is keyed by — and the identity rides in metadata.
        targetType: OPERATIONAL_TARGET_TYPE.VERSE,
        targetKey: kind,
        outcome: "observed",
        actorUserId: positiveNumber(actorUserId),
        actorSubaccountId: positiveNumber(actorSubaccountId),
        metadata: {
          content_kind: kind,
          content_id: id,
          content_change: String(change),
          ...(hasMedia == null ? {} : { has_media: hasMedia === true }),
          ...(visibility == null ? {} : { visibility: boundedToken(visibility, 40) }),
        },
      });

      if (!result?.recorded) {
        logger.warn({ verseId: verse, contentKind: kind, change, reason: result?.reason },
          "Content event was not recorded");
        return { emitted: false, reason: result?.reason || "not_recorded" };
      }

      // The event is durable at this point. Anything that listens runs after
      // that fact and cannot undo it.
      for (const listener of emissionListeners) {
        try {
          listener({ verseId: verse, contentKind: kind, change });
        } catch (error) {
          logger.warn({ err: error, verseId: verse }, "A content-emission listener threw and was ignored");
        }
      }
      return { emitted: true };
    } catch (error) {
      // The last line of defence. Nothing above is expected to throw, and if
      // something does, the member's post still published.
      logger.error({ err: error, verseId, contentKind, change },
        "Content event emission threw and was swallowed");
      return { emitted: false, reason: "content_emission_threw" };
    }
  }

  /**
   * The fire-and-forget form the canonical writers use.
   *
   * TOTAL BY CONSTRUCTION. Two writers call this WITHOUT awaiting it, from
   * inside a function whose caller is waiting on a post or a message. A
   * synchronous throw here would surface as a failed publish even though the
   * content is already durable, so the call itself is guarded as well as its
   * body: even a replaced or broken `emitContentEvent` cannot escape.
   *
   * It returns undefined, always, and produces no unhandled rejection.
   */
  function observeContentChange(input) {
    try {
      const pending = emitContentEvent(input);
      if (pending && typeof pending.catch === "function") {
        pending.catch((error) => {
          logger.error({ err: error }, "Content event emission rejected and was swallowed");
        });
      }
    } catch (error) {
      logger.error({ err: error }, "Content event emission threw synchronously and was swallowed");
    }
  }

  return Object.freeze({ emitContentEvent, observeContentChange });
}

export const contentEventEmitter = makeContentEventEmitter();
export const emitContentEvent = (input) => contentEventEmitter.emitContentEvent(input);
export const observeContentChange = (input) => contentEventEmitter.observeContentChange(input);
