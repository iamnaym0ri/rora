/**
 * Recording the health signals (Track A / A2c, R4).
 *
 * NEVER FAILS ITS CALLER. Observing a join or a publication is not part of
 * either act: if this module throws, a member still joined and a work is still
 * published. Every entry point swallows its errors into a log line, exactly as
 * the content-event emitter above it does.
 *
 * The cost of that promise is that a signal can be missed — a database blip,
 * a deploy, a code path nobody hooked. That is why the metrics read coverage
 * alongside the count and never claim completeness they cannot prove.
 */
import { logger } from "../../shared/logger.js";
import { healthSignalModel } from "./healthSignalModel.js";
import { publicationRecordForMessage, publicationRecordForPost } from "./publicationSignal.js";

/** First join, write-once. Called from the one JS join choke point. */
export async function noteFirstJoin({ verseId, userId, joinedAt = null }, deps = healthSignalModel) {
  try {
    if (!Number(verseId) || !Number(userId)) return false;
    await deps.recordFirstJoin({
      verseId,
      userId,
      firstJoinedAt: joinedAt || new Date().toISOString(),
    });
    return true;
  } catch (error) {
    if (!deps.isSignalStoreMissing(error)) {
      logger.warn({ err: error, verseId, where: "health.noteFirstJoin" },
        "Could not record a first-join signal");
    }
    return false;
  }
}

/** A `rora_posts` row that just became visible to somebody else. */
export async function notePostPublication(input, deps = healthSignalModel) {
  const record = publicationRecordForPost(input);
  if (!record) return false;
  return storePublication(record, deps, "health.notePostPublication");
}

/** A Channel Hub message. Sending is publishing. */
export async function noteMessagePublication(input, deps = healthSignalModel) {
  const record = publicationRecordForMessage(input);
  if (!record) return false;
  return storePublication(record, deps, "health.noteMessagePublication");
}

async function storePublication(record, deps, where) {
  try {
    await deps.recordPublication(record);
    return true;
  } catch (error) {
    if (!deps.isSignalStoreMissing(error)) {
      logger.warn({ err: error, verseId: record.verseId, contentKind: record.contentKind, where },
        "Could not record a publication signal");
    }
    return false;
  }
}

export const healthSignalRecorder = Object.freeze({
  noteFirstJoin,
  notePostPublication,
  noteMessagePublication,
});
