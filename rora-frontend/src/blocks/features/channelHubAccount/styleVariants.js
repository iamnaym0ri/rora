// Channel Hub account card styles. Each style is a visual treatment of
// the same underlying contract (displayName, pfp, identifier, optional
// banner/bio/links/badges). The card component reads this map to derive
// layout primitives (avatar size, banner presence, link orientation).
// CSS in `verse-channel-hub-account.css` is scoped via the matching
// `data-account-style` attribute on the sheet root.

export const ACCOUNT_STYLE_VARIANTS = {
  discord_compact: {
    label: "Discord compact",
    avatarSize: 64,
    hasBanner: false,
    linksOrientation: "horizontal",
    headerLayout: "row",
    description: "Tight identity card — avatar left, name + identifier right. Used by Friend Group.",
  },
  creator_card: {
    label: "Creator card",
    avatarSize: 80,
    hasBanner: true,
    linksOrientation: "horizontal",
    headerLayout: "stack",
    description: "Richer card with a banner overlap. Used by Public Community and Creator/Fan Hub.",
  },
  anonymous_compact: {
    label: "Anonymous compact",
    avatarSize: 64,
    hasBanner: false,
    linksOrientation: "horizontal",
    headerLayout: "row",
    description: "Compact card with opaque identifier; no DM/mention deep-links. Reserved for future anonymous Verses.",
  },
  private_club_card: {
    label: "Private club card",
    avatarSize: 72,
    hasBanner: false,
    linksOrientation: "vertical",
    headerLayout: "center",
    description: "Refined dark surface with a centered header and italic bio. Used by Private Club.",
  },
  workspace_compact: {
    label: "Workspace compact",
    avatarSize: 56,
    hasBanner: false,
    linksOrientation: "horizontal-icons",
    headerLayout: "row",
    description: "Dense card with role-prominent header. Used by Study / Project Group.",
  },
};

export function getStyleVariant(style) {
  return ACCOUNT_STYLE_VARIANTS[style] || ACCOUNT_STYLE_VARIANTS.discord_compact;
}
