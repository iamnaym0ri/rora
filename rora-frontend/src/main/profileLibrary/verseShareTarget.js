const ownerName = owner => owner.name || owner.displayName || owner.username || "username";
const avatar = owner => owner.profilePicture || owner.pfp || "";

export function buildVerseShareTarget(verse, owner, { onShare, timeline, publication } = {}) {
  // Keep the existing link contract until the server publishes the round-2 route.
  const previewPath = buildVersePreviewPath(verse.slug);
  const canonicalUrl = typeof window === 'undefined' ? previewPath : `${window.location.origin}${previewPath}`;
  return {
    type: "verse",
    id: String(verse.verseId),
    title: `${verse.name} on Rora`,
    shareHeading: "Share this Verse",
    description: verse.tagline || verse.description || `Explore ${verse.name}, a world created on Rora.`,
    thumbnailUrl: verse.heroImageUrl || verse.backgroundImageUrl || "",
    canonicalUrl,
    versePost: { verse, owner, timeline, publication },
    preview: {
      kind: "post",
      text: verse.tagline || verse.description || verse.name,
      mediaUrls: [verse.heroImageUrl || verse.backgroundImageUrl].filter(Boolean),
      actor: {
        username: owner.username,
        displayName: ownerName(owner),
        profilePicture: avatar(owner),
      },
      counts: verse.stats || {},
    },
    internalShare: {
      contentId: String(verse.verseId),
      contentType: "verse",
      contentPreview: verse.name,
      navTarget: {
        route: "verse_preview",
        verseId: verse.verseId,
        slug: verse.slug,
        surface: "preview",
        params: { verseId: verse.verseId, slug: verse.slug, recipeKey: verse.recipeKey || null },
      },
    },
    onInternalShareSuccess: onShare,
    onExternalShareSuccess: onShare,
  };
}

import { buildVersePreviewPath } from '../utils/versePreviewRoute.js';
