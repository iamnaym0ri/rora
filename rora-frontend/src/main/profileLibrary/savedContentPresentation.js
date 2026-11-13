function firstNonEmpty(...values) {
  for (const value of values) {
    const normalized = String(value ?? "").trim();
    if (normalized) return normalized;
  }
  return "";
}

function mediaPreviews(snapshot) {
  if (!snapshot) return [];
  if (typeof snapshot === "string") {
    const url = snapshot.trim();
    return url ? [{ url, kind: "image" }] : [];
  }
  if (Array.isArray(snapshot)) return snapshot.flatMap((entry) => mediaPreviews(entry));
  if (typeof snapshot !== "object") return [];

  const url = firstNonEmpty(snapshot.url, snapshot.src, snapshot.previewUrl);
  if (url) return [{ ...snapshot, url, kind: snapshot.kind || snapshot.type || "image" }];

  return [snapshot.preview, snapshot.media, snapshot.visualMedia, snapshot.items]
    .flatMap((entry) => mediaPreviews(entry));
}

export function packetFromSaved(item = {}) {
  const snapshotPacket = item?.mediaSnapshot?.packet;
  if (snapshotPacket && typeof snapshotPacket === "object") {
    return {
      ...snapshotPacket,
      meta: {
        ...(snapshotPacket.meta || {}),
        isSaved: true,
        createdAt: item.savedAt || snapshotPacket.meta?.createdAt,
      },
    };
  }

  const previews = mediaPreviews(item?.mediaSnapshot);
  const preview = previews[0] || null;
  const recipeKey = item?.navTarget?.params?.recipeKey || null;
  const verseKey = item?.navTarget?.params?.slug || item?.sourceVerseKey || "verse";
  return {
    packetId: `saved:${item.id}`,
    verse: {
      verseKey,
      verseName: item.sourceVerseKey || "Verse",
      recipeKey,
      slug: item?.navTarget?.params?.slug || null,
    },
    content: {
      contentId: item.contentId,
      contentType: item.contentType,
      authorUsername: item.authorUsername,
      authorPfp: item.authorPfp,
    },
    packetType: preview ? "media" : "post",
    renderVariant: "standard",
    payload: {
      text: item.titleSnapshot || "Saved Verse content",
      media: previews,
      stats: {},
      actions: [],
    },
    nav: item.navTarget || null,
    meta: { createdAt: item.savedAt, isSaved: true },
  };
}

export function getSavedPacketAction(packet, key) {
  const actions = Array.isArray(packet?.payload?.actions) ? packet.payload.actions : [];
  const normalizedKey = String(key || "").toLowerCase();
  return actions.find((action) => String(action?.key || "").toLowerCase() === normalizedKey) || null;
}

export function getSavedRecipeKey(packet = {}, item = {}) {
  return firstNonEmpty(
    packet?.verse?.recipeKey,
    packet?.nav?.params?.recipeKey,
    item?.navTarget?.params?.recipeKey,
  ).toLowerCase();
}

export function getSavedTitle(packet = {}, item = {}) {
  const native = packet?.payload?.extra?.recipeContent || {};
  return firstNonEmpty(
    native.title,
    packet?.payload?.title,
    item?.titleSnapshot,
    packet?.payload?.text,
    "Saved Verse content",
  );
}

function normalizeMediaItem(raw, index) {
  if (typeof raw === "string") {
    const url = raw.trim();
    return url ? { key: `saved-media-${index}`, url, kind: "image" } : null;
  }
  if (!raw || typeof raw !== "object") return null;
  const url = firstNonEmpty(raw.url, raw.src, raw.previewUrl);
  if (!url) return null;
  const explicitKind = firstNonEmpty(raw.kind, raw.type).toLowerCase();
  const kind = explicitKind === "video" || /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(url)
    ? "video"
    : "image";
  return { ...raw, key: `saved-media-${index}-${url}`, url, kind };
}

export function getSavedMediaItems(packet = {}, item = {}) {
  const presented = packet?.payload?.mediaPresentation?.mediaItems;
  const packetMedia = packet?.payload?.media;
  const rows = Array.isArray(presented) && presented.length > 0
    ? presented
    : Array.isArray(packetMedia) && packetMedia.length > 0
      ? packetMedia
      : mediaPreviews(item?.mediaSnapshot);

  return rows.map(normalizeMediaItem).filter(Boolean);
}

export function getSavedDestination(item = {}, packet = {}) {
  const direct = firstNonEmpty(
    packet?.enterVerseUrl,
    getSavedPacketAction(packet, "enter_verse")?.endpoint,
    item?.navTarget?.enterVerseUrl,
    item?.navTarget?.params?.enterVerseUrl,
  );
  if (direct.startsWith("/")) return direct;

  const nav = item?.navTarget || packet?.nav || {};
  const params = nav.params || {};
  const slug = firstNonEmpty(
    params.slug,
    packet?.verse?.slug,
    nav.verseKey,
    packet?.verse?.verseKey,
    item?.sourceVerseKey,
  );
  if (!slug) return null;

  const surface = firstNonEmpty(params.defaultSurface);
  const postId = params.postId || packet?.content?.contentId || item?.contentId || null;
  const recipeKey = getSavedRecipeKey(packet, item);
  const focusParam = ["reader", "showcase_wall"].includes(recipeKey) ? "work" : "focusPostId";
  const query = postId ? `?${focusParam}=${encodeURIComponent(String(postId))}` : "";
  return `/verse/${encodeURIComponent(slug)}${surface ? `/${encodeURIComponent(surface)}` : ""}${query}`;
}

/**
 * Release 2.2.18 (owner item 5): the counts a saved post shows, as the snapshot taken when it was saved holds them
 * (`mediaSnapshot.packet.payload.stats`). Shown as they are; never a guess.
 */
export function getSavedStats(packet = {}) {
  const stats = packet?.payload?.stats || {};
  const count = (value) => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
  };
  return { likeCount: count(stats.likeCount), commentCount: count(stats.commentCount), shareCount: count(stats.shareCount) };
}

export function getSavedInteractionEndpoints(packet = {}, item = {}) {
  const contentId = packet?.content?.contentId || item?.contentId || null;
  const commentAction = getSavedPacketAction(packet, "comment");
  const postEndpoint = firstNonEmpty(
    commentAction?.endpoint,
    contentId ? `/rora/main/feed/posts/${contentId}/interaction` : "",
  );
  if (!postEndpoint) return { postEndpoint: "", getEndpoint: "" };

  const explicitGet = firstNonEmpty(
    commentAction?.readEndpoint,
    commentAction?.read_endpoint,
    commentAction?.fetchEndpoint,
    commentAction?.getEndpoint,
  );
  if (explicitGet) return { postEndpoint, getEndpoint: explicitGet };
  if (postEndpoint.endsWith("/interactions")) return { postEndpoint, getEndpoint: postEndpoint };
  if (postEndpoint.endsWith("/interaction")) return { postEndpoint, getEndpoint: `${postEndpoint}s` };
  return {
    postEndpoint,
    getEndpoint: contentId ? `/rora/main/feed/posts/${contentId}/interactions` : "",
  };
}

export function normalizeSavedComment(row = {}, index = 0) {
  const rawId = row.id ?? row.commentId ?? `saved-comment-${index}`;
  const userId = Number(row.userId ?? row.user_id ?? row.user?.userId ?? 0);
  return {
    id: String(rawId),
    text: String(row.text || "").trim(),
    createdAt: row.createdAt || row.created_at || new Date().toISOString(),
    userId: Number.isFinite(userId) && userId > 0 ? userId : null,
    username: firstNonEmpty(row.username, row.user?.username, "user").replace(/^@/, ""),
    pfp: firstNonEmpty(row.pfp, row.profilePicture, row.user?.pfp),
  };
}
