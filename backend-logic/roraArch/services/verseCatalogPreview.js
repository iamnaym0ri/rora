/**
 * MAIN-B5 C5-3.04.2 (android contract request #513): the preview a signed-in
 * viewer gets of a Verse whose FULL preview they may not open (Rora's Tech,
 * Anime and Car, other first-generation Verses, invite-only Verses).
 *
 * Owner rule (round 3): every Verse can be previewed; its button then says
 * what the viewer may do (Join greyed "in development", Request to join,
 * greyed "locked"). Before this, the preview answered 404 for all of them,
 * so Tech/Anime/Car showed "Verse not found" and no invite-only Verse could
 * ever show "Request to join".
 *
 * It discloses NOTHING new: it is exactly the Verse's card as this viewer may
 * already see it (C5-2.05 share card: active, not a draft, not contained, no
 * block with the owner, anonymity, owner-image and catalog-only rules), plus
 * the viewer's join state (C5-3.04). No content, members, rooms or activity.
 * Signed-out viewers get nothing (U9: no signed-out content view).
 */
import { verseShareCards } from "./verseShareCard.js";
import { joinStateFor } from "./verseJoinRequestService.js";

export const CATALOG_PREVIEW_ACCESS = "catalog";

export async function catalogVersePreview(verse, viewerId, { cards = verseShareCards, standing = joinStateFor } = {}) {
  const viewer = Number(viewerId);
  const verseId = Number(verse?.verse_id);
  if (!(Number.isSafeInteger(viewer) && viewer > 0) || !(Number.isSafeInteger(verseId) && verseId > 0)) return null;
  // Only a live Verse has a card; anything archived, discarded or dormant
  // stays "not found" without a single read.
  if (verse.status !== "active") return null;
  const card = (await cards([verseId], viewer)).get(verseId);
  if (!card) return null;
  const join = await standing(verse, viewer);
  // One display name everywhere (C5-3.01): the card identity's, never the slug.
  const name = card.identity?.name || card.name;
  return {
    access: CATALOG_PREVIEW_ACCESS,
    verse: {
      verse_id: verseId,
      slug: card.slug,
      name,
      template_key: verse.template_key || null,
      visibility: card.visibility,
      status: verse.status || null,
      is_predefined: verse.is_predefined === true,
    },
    identity: card.identity || null,
    showcase: {
      title: name,
      tagline: card.tagline || null,
      description: card.description || null,
      heroImageUrl: card.heroImageUrl || null,
      backgroundImageUrl: card.backgroundImageUrl || null,
      heroImagePosition: card.heroImagePosition || null,
      backgroundImagePosition: card.backgroundImagePosition || null,
      stats: [],
    },
    author: card.author || null,
    viewer: {
      authenticated: true,
      isMember: join.joinState === "member",
      isOwner: false,
      cta: join.joinState === "member" ? "enter" : "invite_required",
      joinState: join.joinState,
      inDevelopment: join.inDevelopment === true,
    },
  };
}
