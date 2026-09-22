/**
 * What counts as a publication (Track A / A2c, R4).
 *
 * ROW CREATION IS NOT PUBLICATION. Two facts force that distinction:
 *
 * 1. A2a's Reader scaffolding inserts EMPTY PRIVATE `rora_posts` rows as topic
 *    containers. They carry `metadata.reader.kind = "work"` exactly as a real
 *    work does, and `normalizeReaderMetadata` stamps `publishedAt` on them
 *    too, so neither field can tell them apart. A2a now marks them positively
 *    (`metadata.readerScaffold = true`) and they are excluded here. Containers
 *    created before that marker existed are invisible to this signal, which is
 *    why publication coverage carries a start date instead of a low number.
 * 2. A member can write privately and publish later. `created_at` records when
 *    the row appeared, not when anyone else could see it.
 *
 * So an item publishes when it is VISIBLE TO SOMEBODY ELSE: any visibility
 * other than `private`. A Channel Hub message has no visibility of its own —
 * sending it is publishing it.
 *
 * Nothing here writes. It decides, and returns a record for the model.
 */
import { shortRecipeKey } from "./healthMetricContract.js";

/** Visibility values that mean "someone other than the author can see it". */
const PUBLIC_VISIBILITIES = new Set(["public", "followers", "members", "unlisted"]);

export const CONTENT_KIND = Object.freeze({
  READER_WORK: "reader_work",
  SHOWCASE_WORK: "showcase_work",
  CHANNEL_MESSAGE: "channel_message",
});

/** The A2a marker. A scaffold container is never a publication. */
export function isReaderScaffold(metadata) {
  return metadata?.readerScaffold === true || metadata?.reader?.scaffold === true;
}

export function isVisibleToOthers(visibility) {
  const value = String(visibility || "").trim().toLowerCase();
  if (!value) return false;
  return PUBLIC_VISIBILITIES.has(value);
}

/**
 * Classify a `rora_posts` row. Returns the content kind, or null when this row
 * is not a publication at all (a scaffold, a private draft, or a post that
 * belongs to neither recipe).
 */
export function classifyPostPublication({ metadata, visibility }) {
  if (isReaderScaffold(metadata)) return null;
  if (!isVisibleToOthers(visibility)) return null;
  if (metadata?.reader?.kind === "work") return CONTENT_KIND.READER_WORK;
  if (metadata?.showcase?.kind === "work") return CONTENT_KIND.SHOWCASE_WORK;
  return null;
}

/**
 * The record to store for a post that just became visible, or null.
 * `recipeKey` is reduced to the short spelling the telemetry events use, so
 * publications and events describe a recipe the same way.
 */
export function publicationRecordForPost({
  verseId, postId, userId, metadata, visibility, recipeKey, recipeInstanceId, publishedAt,
}) {
  const contentKind = classifyPostPublication({ metadata, visibility });
  if (!contentKind || !verseId || !postId || !userId) return null;
  const key = shortRecipeKey(recipeKey)
    || (contentKind === CONTENT_KIND.READER_WORK ? "reader" : "showcase_wall");
  return {
    verseId: Number(verseId),
    recipeKey: key,
    recipeInstanceId: recipeInstanceId || null,
    contentKind,
    contentId: String(postId),
    userId: Number(userId),
    publishedAt: publishedAt || new Date().toISOString(),
  };
}

/** A message is published the moment it is sent; it has no private state. */
export function publicationRecordForMessage({
  verseId, messageId, userId, recipeInstanceId, publishedAt,
}) {
  if (!verseId || !messageId || !userId) return null;
  return {
    verseId: Number(verseId),
    recipeKey: "channel_hub",
    recipeInstanceId: recipeInstanceId || null,
    contentKind: CONTENT_KIND.CHANNEL_MESSAGE,
    contentId: String(messageId),
    userId: Number(userId),
    publishedAt: publishedAt || new Date().toISOString(),
  };
}
