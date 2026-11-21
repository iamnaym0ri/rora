// What a reply to a shared Verse post shows, in the reply box and in the quote
// above the reply (release 2.2.19q, list 01 item 7), instead of the message's
// own words ("Shared a post with you."):
//   Showcase: the post's picture as a small rounded thumbnail, then its title;
//   Reader: the title of the work;
//   Aesthetic: the picture on the left, then the caption on one line.
// Built from the message's own shared-content card; nothing is fetched. A post
// the viewer may not see (unavailable, invite-only, join to view) shows nothing
// of it: the reply keeps its ordinary snippet.

const isVideo = (item) => /^video/i.test(String(item?.type || item?.kind || "")) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(String(item?.url || ""));

function firstPicture(media) {
  const list = Array.isArray(media) ? media : [];
  const cover = list.find((item) => item?.isCover && item?.url && !isVideo(item));
  const picture = cover || list.find((item) => item?.url && !isVideo(item));
  return picture ? String(picture.url) : null;
}

const oneLine = (value) => String(value || "").replace(/\s+/g, " ").trim();

// `at` ({ threadId, messageId }: the shared message) lets the preview check
// that the post is still there before showing any of it (sharedPostAvailability).
export function sharedPostReplyPreview(meta, at = null) {
  const preview = previewOf(meta);
  if (!preview || !at?.threadId || !at?.messageId) return preview;
  return { ...preview, target: { threadId: String(at.threadId), messageId: String(at.messageId), contentId: String(meta.sharedContent.contentId ?? "") } };
}

function previewOf(meta) {
  const shared = meta?.sharedContent;
  if (!shared || typeof shared !== "object" || shared.contentType !== "verse_post") return null;
  if (shared.unavailable || ["unavailable", "locked"].includes(shared.access)) return null;
  if (shared.access === "joinable" && shared.readable !== true) return null;
  const recipe = String(shared.recipeKey || "").toLowerCase();
  const verseType = String(shared.verseType || shared.verseKey || "").toLowerCase();
  const title = oneLine(shared.recipeContent?.title || shared.recipeContent?.name);
  const caption = oneLine(shared.text || shared.caption);
  const picture = firstPicture(shared.media);
  if (recipe === "reader" || verseType === "reader") {
    return title || caption ? { kind: "reader", thumb: null, text: title || caption } : null;
  }
  if (recipe.startsWith("showcase") || verseType === "showcase") {
    return title || caption || picture ? { kind: "showcase", thumb: picture, text: title || caption || "A work" } : null;
  }
  if (recipe.startsWith("aesthetic") || verseType.startsWith("aesthetic")) {
    return caption || picture ? { kind: "aesthetic", thumb: picture, text: caption || title || "A post" } : null;
  }
  return null;
}
