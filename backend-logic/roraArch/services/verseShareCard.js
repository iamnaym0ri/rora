/**
 * MAIN-B5 round 2 (C5-2.05): a Verse as its share card — the owner's profile
 * Verse post as it renders on the profile, with the member count where the
 * post says "Follows Verse visibility", static stats and the author row this
 * viewer may see (B5-2.05.2, 05.5; anonymous Verses B5-2.09; Rora's own Verses
 * F1). Used by the Verse share overlay, by a Verse shared in a DM (rebuilt for
 * each reader on every read) and, later, by the external link preview.
 *
 * Built from `loadVerseCards`, so whoever cannot see the card gets nothing and
 * whoever the Verse is anonymous to never gets its owner.
 */
import { logger } from "../../shared/logger.js";
import { projectMediaDeep } from "../../mediaArch/mediaProjection.js";
import { buildCanonicalUrl } from "../../shareArch/shareService.js";
import { SHARE_TYPES, buildSlug } from "../../shareArch/shareTypes.js";
import { getAllVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { resolveHeroFromParts, resolvePaletteFromParts } from "../../verseArch/shared/verseHeroImage.js";
import { effectiveBuilderSurface } from "../../verseArch/shared/verseOwnerSurface.js";
import { catalogOnlyListing } from "../../verseArch/shared/legacyVerseCatalog.js";
import { withoutOwnerImages } from "./profileVerseLibraryService.js";
import { loadVerseCards, projectCardEngagement, verseCardCounts } from "./verseEngagementService.js";
import { verseOwnDescription } from "../contracts/verseOwnDescription.js";

const positiveId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
const clean = (value) => String(value || "").trim() || null;

/** One card, as a viewer may see it. `verseMeta` is the template's metadata row. */
export function projectVerseShareCard(card, stats = {}, verseMeta = null) {
  const verse = card.verse;
  const surface = effectiveBuilderSurface(verse) || {};
  const config = surface && typeof surface === "object" ? surface : {};
  // The owner's own images reach the owner, members and a public Verse's
  // viewers only, as the media authority serves them (profile cards' rule).
  // 2.2.19k S4: and every signed-in viewer, for whom the media authority now serves a listed Verse's current pictures.
  const ownImagesReadable = card.isOwner || card.activeMember || verse.visibility === "public" || card.signedInViewer === true;
  const parts = ownImagesReadable
    ? { builderConfig: config, heroUi: verse.heroUi }
    : withoutOwnerImages({ builderConfig: config, heroUi: verse.heroUi });
  const hero = resolveHeroFromParts({ ...parts, verseMeta });
  const narrow = catalogOnlyListing(verse) && !card.activeMember && !card.isOwner;
  const engagement = projectCardEngagement(card, stats);
  const name = clean(verse.compiledName || verse.compiled_payload?.name || config.name || (card.isRora ? verseMeta?.displayName : null)) || verse.slug;
  return {
    verseId: card.verseId,
    slug: verse.slug,
    name,
    tagline: narrow ? null : clean(config.tagline || config.showcase?.tagline || (card.isRora ? verseMeta?.browseMetadata?.tagline : null)),
    // MAIN-B5 C5-3.01: the preview info's rule (showcase, then surface), as on every card.
    description: narrow ? null : clean(verseOwnDescription(config) || (card.isRora ? verseMeta?.description : null)),
    templateKey: verse.template_key || null,
    recipeKey: card.recipeKey || null,
    visibility: card.inviteOnly ? "invite_only" : verse.visibility,
    isRoraVerse: card.isRora,
    anonymous: card.anonymous,
    author: card.author,
    // Release 2.2.18 (owner item 3): the profile post's own audience, in the profile library's shape, so the DM card's
    // audience line is the post's. Left out for a reader the Verse is anonymous to (that post is not theirs to see;
    // the card then shows the default line).
    ...(!card.anonymous && card.publication?.status === "published" ? { publication: {
      audience: card.publication.audience || null,
      followsVerseVisibility: card.publication.follows_verse_visibility !== false,
      status: "published",
    } } : {}),
    heroImageUrl: hero.heroImageUrl || null,
    backgroundImageUrl: hero.backgroundImageUrl || null,
    heroImagePosition: (ownImagesReadable && config.showcase?.heroImagePosition) || null,
    backgroundImagePosition: (ownImagesReadable && config.showcase?.backgroundImagePosition) || null,
    accentColor: hero.accentColor || verseMeta?.accentColor || null,
    heroPalette: resolvePaletteFromParts({ builderConfig: config, heroUi: verse.heroUi }),
    // B5-2.05.2: where the profile post says "Follows Verse visibility".
    memberCount: engagement.stats.memberCount,
    stats: {
      likeCount: engagement.stats.likeCount,
      commentCount: engagement.stats.commentCount,
      shareCount: engagement.stats.shareCount,
    },
    viewer: engagement.viewer,
    // MAIN-B5 C5-3.01 (U11): the native title font for the share and DM card.
    ...(engagement.identity ? { identity: engagement.identity } : {}),
    previewPath: verse.slug ? `/main/${encodeURIComponent(verse.slug)}/preview` : null,
    // C5-2.04: the canonical link for Copy link and the external share row. 2.2.19k S1.4: an invite-only Verse offers
    // no share (its token invite is the way in), so its card carries no link; the card itself still renders.
    // 2.2.19k (owner, 19 Nov): only a public Verse shares; an unlisted one offers no share either.
    shareable: card.inviteOnly !== true && (verse.visibility == null || verse.visibility === "public"),
    shareUrl: card.inviteOnly === true || (verse.visibility != null && verse.visibility !== "public") ? null
      : buildCanonicalUrl({ type: SHARE_TYPES.VERSE, id: card.verseId, slug: buildSlug(name || "") }),
  };
}

/** Map(verseId → share card) for the cards this viewer can see. */
export async function verseShareCards(verseIds, viewerId, options = {}) {
  const cards = await loadVerseCards(verseIds, viewerId, options);
  if (!cards.size) return new Map();
  const [counts, metadata] = await Promise.all([
    verseCardCounts(cards, viewerId, options),
    getAllVerseMetadata().catch((err) => {
      logger.warn({ err, context: "verseShareCard.metadata" }, "Verse template metadata unavailable; share cards use stored names");
      return new Map();
    }),
  ]);
  const out = new Map();
  for (const [verseId, card] of cards) {
    // 2.2.19k S7: an invite's link preview shows the Verse's listed pictures, as a signed-in viewer sees them (S4).
    const seen = options.listingPictures === true ? { ...card, signedInViewer: true } : card;
    out.set(verseId, projectVerseShareCard(seen, counts.get(verseId), metadata.get(card.verse.template_key) || null));
  }
  return out;
}

/** GET /rora/main/verses/:verseId/share-card */
export async function getVerseShareCard(req, res) {
  const verseId = positiveId(req.params?.verseId);
  if (!verseId) return res.status(404).json({ code: "verse_not_found", error: "Verse not found" });
  try {
    res.set?.("Cache-Control", "private, no-store");
    const card = (await verseShareCards([verseId], req.session.user.id)).get(verseId);
    if (!card) return res.status(404).json({ code: "verse_not_found", error: "Verse not found" });
    return res.json(projectMediaDeep({ card }));
  } catch (err) {
    logger.error({ err, context: "verseShareCard.get", verseId }, "Verse share card unavailable");
    res.set?.("Retry-After", "3");
    return res.status(503).json({ code: "verse_share_card_unavailable", error: "This Verse could not be loaded right now." });
  }
}

// ─── A Verse shared in a DM, rebuilt for each reader (B5-2.05.5) ────────────

const sharedVerseId = (message) => {
  if (message?._moderation?.viewerVisibility && message._moderation.viewerVisibility !== "full") return null;
  const ref = message?.meta?.sharedContent;
  return ref?.contentType === "verse" ? positiveId(ref.verseId ?? ref.contentId) : null;
};

function sharedVerseMessage(message, sharedContent, body) {
  const forwarded = message.meta?.forwarded === true
    ? { forwarded: true, ...(message.meta.forwardedFrom ? { forwardedFrom: message.meta.forwardedFrom } : {}) } : {};
  return { ...message, body, attachments: [], meta: { ...forwarded, type: "shared_content", sharedContent } };
}

/**
 * The stored message names the Verse by id; its snapshot (name, image) is never
 * returned. Every read sends this reader's card, or "unavailable" when the
 * reader cannot see the card (gone, a draft, a block with its owner).
 */
export async function refreshSharedVerseMessages(messages, viewerId, options = {}) {
  const ids = [...new Set(messages.map(sharedVerseId).filter(Boolean))];
  if (!ids.length) return messages;
  const cards = await verseShareCards(ids, viewerId, options);
  return messages.map((message) => {
    const id = sharedVerseId(message);
    if (!id) return message;
    const card = cards.get(id);
    if (!card) {
      return sharedVerseMessage(message, { contentId: String(id), contentType: "verse", unavailable: true, access: "unavailable" },
        "Shared content is unavailable.");
    }
    return sharedVerseMessage(message, {
      contentId: String(id),
      contentType: "verse",
      source: "profile_verse_library",
      access: "available",
      // Round-1 fields, kept for clients that read them.
      verseId: id,
      verseSlug: card.slug,
      verseName: card.name,
      heroImageUrl: card.heroImageUrl,
      text: card.name,
      card,
    }, `Shared ${card.name} with you.`);
  });
}
