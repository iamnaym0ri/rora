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

export const RENDERER_COMPONENTS = {
  GenericPacketCard,
  GenericMediaCard,
  AestheticPostCard,
  AestheticMediaCard,
  TechPostCard,
  VerseSkinnedFallbackCard,
  SavedVerseItemCard,
};

const LOOK_INTO_RENDERERS = {
  aesthetics: "AestheticSummaryWidget",
  tech: "TechSummaryWidget",
  "*": "VerseSummaryWidget",
};

const RECOMMENDATION_RENDERERS = {
  aesthetics: "AestheticRecommendationWidget",
  tech: "TechRecommendationWidget",
  "*": "VerseRecommendationWidget",
};

const COCKPIT_SLOT_RENDERERS = {
  aesthetics: "AestheticCockpitSlotWidget",
  tech: "TechCockpitSlotWidget",
  "*": "CockpitSlotWidget",
};

const COCKPIT_DETAIL_RENDERERS = {
  aesthetics: "AestheticDetailPanel",
  tech: "TechDetailPanel",
  "*": "CockpitDetailPanel",
};

const HERO_RENDERERS = {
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
