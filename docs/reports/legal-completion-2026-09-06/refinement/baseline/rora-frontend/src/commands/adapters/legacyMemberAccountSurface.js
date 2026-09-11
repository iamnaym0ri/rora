// Compatibility adapter for compiled manifests that predate the operations
// contract. The old compiler exposed an account-policy object only for the
// runtime whose registered profile handler can consume it. Converting that
// implicit declaration at the boundary preserves live stored Verses without
// teaching the panel component a recipe key. New manifests never use this path.

export function readLegacyMemberAccountSurface(manifest) {
  const policy = manifest?.runtime?.channelHubAccount;
  if (!policy || typeof policy !== "object") return null;
  return {
    state: "available",
    label: "View account",
    intent: "OPEN_CHANNEL_HUB_ACCOUNT",
    reason: null,
  };
}
