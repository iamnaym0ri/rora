import { verseShareUrl } from "../../platform/shareLinks.js";

const ownerName = owner => owner.name || owner.displayName || owner.username || "username";
const avatar = owner => owner.profilePicture || owner.pfp || "";

export function buildVerseShareTarget(verse, owner, { onShare, timeline, publication } = {}) {
  const canonicalUrl = verseShareUrl({ slug: verse.slug || verse.verseKey, verseId: verse.verseId });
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
