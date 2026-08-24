/**
 * Joined-Verse Feed recipe contract.
 *
 * Main may aggregate post-backed content from any joined Verse, but it must not
 * pretend that every recipe is a scrolling content feed. The profiles below
 * describe the native Main-side presentation for known post-backed recipes and
 * explicitly opt room/presence/ritual recipes out of the feed.
 *
 * Unknown recipes remain eligible with the generic post renderer. That keeps
 * future post-backed recipes visible while their dedicated renderer is being
 * added, without restoring the old predefined-Verse-only assumption.
 */

import { projectReaderMetadata } from "../../verseArch/recipes/readerMetadata.js";
import { projectShowcaseMetadata } from "../../verseArch/recipes/showcaseMetadata.js";
import { projectCollectionAtlasMetadata } from "../../verseArch/recipes/collectionAtlasMetadata.js";
import { projectDiscoveryLoopMetadata } from "../../verseArch/recipes/discoveryLoopMetadata.js";

const PROFILE_BY_RECIPE = Object.freeze({
  reader: Object.freeze({
    recipeKey: "reader",
    contentKind: "reader_work",
    rendererId: "ReaderWorkCard",
    bundleLabel: "Reader works",
    itemLabel: "work",
    layout: "column",
    feedEligible: true,
  }),
  showcase_wall: Object.freeze({
    recipeKey: "showcase_wall",
    contentKind: "showcase_work",
    rendererId: "ShowcaseWorkCard",
    bundleLabel: "Showcase works",
    itemLabel: "work",
    layout: "gallery",
    feedEligible: true,
  }),
  collection_atlas: Object.freeze({
    recipeKey: "collection_atlas",
    contentKind: "collection_atlas_entry",
    rendererId: "CollectionAtlasEntryCard",
    bundleLabel: "Atlas entries",
    itemLabel: "entry",
    layout: "atlas",
    feedEligible: true,
  }),
  discovery_loop: Object.freeze({
    recipeKey: "discovery_loop",
    contentKind: "discovery_loop_signal",
    rendererId: "DiscoveryLoopSignalCard",
    bundleLabel: "Discovery signals",
    itemLabel: "signal",
    layout: "mosaic",
    feedEligible: true,
  }),
  channel_hub: Object.freeze({
    recipeKey: "channel_hub",
    feedEligible: false,
    exclusionReason: "communication_surface",
  }),
  hearth: Object.freeze({
    recipeKey: "hearth",
    feedEligible: false,
    exclusionReason: "presence_surface",
  }),
  open_hours: Object.freeze({
    recipeKey: "open_hours",
    feedEligible: false,
    exclusionReason: "ritual_surface",
  }),
});

const AESTHETIC_PROFILE = Object.freeze({
  recipeKey: "aesthetics",
  contentKind: "aesthetic_post",
  rendererId: "AestheticMediaCard",
  bundleLabel: "Aesthetic posts",
  itemLabel: "post",
  layout: "masonry",
  feedEligible: true,
});

const GENERIC_PROFILE = Object.freeze({
  recipeKey: null,
  contentKind: "verse_post",
  rendererId: "GenericPacketCard",
  bundleLabel: "Verse posts",
  itemLabel: "post",
  layout: "grid",
  feedEligible: true,
});

function lower(value) {
  return String(value == null ? "" : value).trim().toLowerCase();
}

function parseMetadata(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value !== "string" || !value.trim()) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function resolveJoinedVerseFeedProfile({ recipeKey = null, verseKey = null, isPredefined = false } = {}) {
  const recipe = lower(recipeKey);
  if (recipe && PROFILE_BY_RECIPE[recipe]) return PROFILE_BY_RECIPE[recipe];

  const legacyKey = lower(verseKey);
  if (legacyKey === "aesthetic" || legacyKey === "aesthetics") return AESTHETIC_PROFILE;

  // A predefined Verse with no recipe remains a supported legacy source. A
  // self-Verse with an unknown recipe is also kept visible through the generic
  // renderer so adding a recipe never requires changing this query first.
  return {
    ...GENERIC_PROFILE,
    recipeKey: recipe || (isPredefined ? legacyKey || null : null),
  };
}

export function projectJoinedVerseRecipeContent(recipeKey, metadata) {
  const recipe = lower(recipeKey);
  const safeMetadata = parseMetadata(metadata);
  if (recipe === "reader") return projectReaderMetadata(safeMetadata);
  if (recipe === "showcase_wall") return projectShowcaseMetadata(safeMetadata);
  if (recipe === "collection_atlas") return projectCollectionAtlasMetadata(safeMetadata);
  if (recipe === "discovery_loop") return projectDiscoveryLoopMetadata(safeMetadata);
  return null;
}

export function projectFeedV2Semantics(post = {}) {
  return {
    contentFamily: post.content_family ?? post.contentFamily ?? null,
    layoutFamily: post.layout_family ?? post.layoutFamily ?? null,
    focusMode: post.focus_mode ?? post.focusMode ?? null,
    compositionMode: post.composition_mode ?? post.compositionMode ?? null,
  };
}

export function listJoinedVerseFeedProfiles() {
  return Object.values(PROFILE_BY_RECIPE).map((profile) => ({ ...profile }));
}

