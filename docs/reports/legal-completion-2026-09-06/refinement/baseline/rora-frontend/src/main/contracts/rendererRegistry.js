import { PACKET_TYPES, RENDER_VARIANTS } from "./contentPacket.js";
import {
  AestheticCockpitSlotWidget,
  AestheticDetailPanel,
  AestheticHeroCard,
  AestheticMediaCard,
  AestheticPostCard,
  AestheticRecommendationWidget,
  AestheticSummaryWidget,
  CockpitDetailPanel,
  CockpitSlotWidget,
  GenericMediaCard,
  GenericPacketCard,
  SavedVerseItemCard,
  TechDetailPanel,
  TechHeroCard,
  TechCockpitSlotWidget,
  TechPostCard,
  TechRecommendationWidget,
  TechSummaryWidget,
  VerseHeroCard,
  VerseRecommendationWidget,
  VerseSkinnedFallbackCard,
  VerseSummaryWidget,
} from "../components/renderers/RendererFamilies.jsx";
import {
  CollectionAtlasEntryCard,
  DiscoveryLoopSignalCard,
  ReaderWorkCard,
  ShowcaseWorkCard,
} from "../components/renderers/RecipePacketCards.jsx";

const REGISTRY = [];

export function registerRenderer(entry) {
  REGISTRY.push(entry);
}

export function resolveRenderer(verseKey, packetType, renderVariant) {
  const key = String(verseKey || "").trim().toLowerCase();

  let match = REGISTRY.find(
    (r) => r.verseKey === key && r.packetType === packetType && r.renderVariant === renderVariant
  );
  if (match) return match.rendererId;

  match = REGISTRY.find((r) => r.verseKey === key && r.packetType === packetType);
  if (match) return match.rendererId;

  match = REGISTRY.find(
    (r) => r.verseKey === "*" && r.packetType === packetType && r.renderVariant === renderVariant
  );
  if (match) return match.rendererId;

  match = REGISTRY.find((r) => r.verseKey === "*" && r.packetType === packetType);
  if (match) return match.rendererId;

  return "GenericPacketCard";
}

registerRenderer({
  rendererId: "GenericPacketCard",
  verseKey: "*",
  packetType: PACKET_TYPES.POST,
  renderVariant: RENDER_VARIANTS.STANDARD,
});

registerRenderer({
  rendererId: "GenericMediaCard",
  verseKey: "*",
  packetType: PACKET_TYPES.MEDIA,
  renderVariant: RENDER_VARIANTS.STANDARD,
});

registerRenderer({
  rendererId: "AestheticPostCard",
  verseKey: "aesthetics",
  packetType: PACKET_TYPES.POST,
  renderVariant: RENDER_VARIANTS.STANDARD,
});

registerRenderer({
  rendererId: "AestheticMediaCard",
  verseKey: "aesthetics",
  packetType: PACKET_TYPES.MEDIA,
  renderVariant: RENDER_VARIANTS.STANDARD,
});

registerRenderer({
  rendererId: "TechPostCard",
  verseKey: "tech",
  packetType: PACKET_TYPES.POST,
  renderVariant: RENDER_VARIANTS.STANDARD,
});

for (const [verseKey, rendererId] of [
  ["reader", "ReaderWorkCard"],
  ["showcase_wall", "ShowcaseWorkCard"],
  ["collection_atlas", "CollectionAtlasEntryCard"],
  ["discovery_loop", "DiscoveryLoopSignalCard"],
]) {
  for (const packetType of [PACKET_TYPES.POST, PACKET_TYPES.MEDIA]) {
    registerRenderer({
      rendererId,
      verseKey,
      packetType,
      renderVariant: RENDER_VARIANTS.STANDARD,
    });
  }
}

export const RENDERER_COMPONENTS = {
  GenericPacketCard,
  GenericMediaCard,
  AestheticPostCard,
  AestheticMediaCard,
  TechPostCard,
  ReaderWorkCard,
  ShowcaseWorkCard,
  CollectionAtlasEntryCard,
  DiscoveryLoopSignalCard,
  VerseSkinnedFallbackCard,
  SavedVerseItemCard,
};

const LOOK_INTO_RENDERERS = {
  // Implemented summary families: aesthetics, tech.
  // TODO(anime): add Anime Verse summary widget when the verse leaves scaffold status.
  // TODO(car): add Car Verse summary widget when the verse leaves scaffold status.
  aesthetics: "AestheticSummaryWidget",
  tech: "TechSummaryWidget",
  "*": "VerseSummaryWidget",
};

const RECOMMENDATION_RENDERERS = {
  // Implemented recommendation families: aesthetics, tech.
  // TODO(anime): add Anime Verse recommendation widget when generic fallback is no longer sufficient.
  // TODO(car): add Car Verse recommendation widget when generic fallback is no longer sufficient.
  aesthetics: "AestheticRecommendationWidget",
  tech: "TechRecommendationWidget",
  "*": "VerseRecommendationWidget",
};

const COCKPIT_SLOT_RENDERERS = {
  // Implemented cockpit slot families: aesthetics, tech.
  // TODO(anime): add Anime Verse cockpit slot renderer.
  // TODO(car): add Car Verse cockpit slot renderer.
  aesthetics: "AestheticCockpitSlotWidget",
  tech: "TechCockpitSlotWidget",
  "*": "CockpitSlotWidget",
};

const COCKPIT_DETAIL_RENDERERS = {
  // Implemented detail-panel families: aesthetics, tech.
  // TODO(anime): add Anime Verse cockpit detail renderer.
  // TODO(car): add Car Verse cockpit detail renderer.
  aesthetics: "AestheticDetailPanel",
  tech: "TechDetailPanel",
  "*": "CockpitDetailPanel",
};

const HERO_RENDERERS = {
  // Implemented hero families: aesthetics, tech.
  // TODO(anime): add Anime Verse hero renderer.
  // TODO(car): add Car Verse hero renderer.
  aesthetics: "AestheticHeroCard",
  tech: "TechHeroCard",
  "*": "VerseHeroCard",
};

const FAMILY_COMPONENTS = {
  VerseSummaryWidget,
  AestheticSummaryWidget,
  TechSummaryWidget,
  VerseRecommendationWidget,
  AestheticRecommendationWidget,
  TechRecommendationWidget,
  CockpitSlotWidget,
  AestheticCockpitSlotWidget,
  TechCockpitSlotWidget,
  CockpitDetailPanel,
  AestheticDetailPanel,
  TechDetailPanel,
  VerseHeroCard,
  AestheticHeroCard,
  TechHeroCard,
};

function resolveFamilyRenderer(map, verseKey) {
  const key = String(verseKey || "").trim().toLowerCase();
  // Safe fallback is intentional for scaffold verses until their dedicated families exist.
  return map[key] || map["*"];
}

export function resolveLookIntoRenderer(verseKey) {
  return FAMILY_COMPONENTS[resolveFamilyRenderer(LOOK_INTO_RENDERERS, verseKey)];
}

export function resolveRecommendationRenderer(verseKey) {
  return FAMILY_COMPONENTS[resolveFamilyRenderer(RECOMMENDATION_RENDERERS, verseKey)];
}

export function resolveCockpitSlotRenderer(verseKey) {
  return FAMILY_COMPONENTS[resolveFamilyRenderer(COCKPIT_SLOT_RENDERERS, verseKey)];
}

export function resolveCockpitDetailRenderer(verseKey) {
  return FAMILY_COMPONENTS[resolveFamilyRenderer(COCKPIT_DETAIL_RENDERERS, verseKey)];
}

export function resolveHeroRenderer(verseKey) {
  return FAMILY_COMPONENTS[resolveFamilyRenderer(HERO_RENDERERS, verseKey)];
}
