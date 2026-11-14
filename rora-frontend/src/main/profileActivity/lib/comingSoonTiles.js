// The profile's connections strip: what is coming soon, and what Discord has verified (moved out of
// useConnectorActivity in 2.2.19 so its rules can be tested without React).

const FALLBACK_COMING_SOON = {
  discord: { key: "discord", label: "Discord", description: "Show your Discord identity and verified accounts", status: "available" },
  spotify: { key: "spotify", label: "Spotify", description: "Coming soon", status: "planned" },
  xbox: { key: "xbox", label: "Xbox", description: "Coming soon", status: "planned" },
  playstation: { key: "playstation", label: "PlayStation", description: "Coming soon", status: "planned" },
  youtube: { key: "youtube", label: "YouTube", description: "Coming soon", status: "planned" },
};

// Release 2.2.19 (owner item 18): Steam is no longer offered as coming soon. A Steam account Discord has verified
// still shows ("Verified via Discord"), because it is not a coming-soon placeholder but something the person has.
const COMING_SOON_ORDER = ["discord", "spotify", "xbox", "playstation", "youtube"];
const FORCED_COMING_SOON_KEYS = new Set(["spotify", "xbox"]);
const RETIRED_COMING_SOON = { steam: { key: "steam", label: "Steam", status: "planned" } };

/**
 * The tile strip under the card.
 *
 * A tile is "unlocked" when a linked connector vouches for it — today that
 * means Discord reported a verified, publicly-visible account of that type. An
 * unlocked tile is no longer "Coming soon": Rora has not integrated Steam, but
 * it can honestly say the person has a verified Steam account.
 */
export function buildComingSoonTiles(catalogRows = [], unlockedTileKeys = []) {
  const byKey = new Map((catalogRows || []).map((row) => [row.key, row]));
  const unlocked = new Set(unlockedTileKeys || []);
  const rows = [];

  // The server's catalog may still list Steam (older apps keep their own list): it only ever shows here unlocked.
  const order = [...COMING_SOON_ORDER, ...Object.keys(RETIRED_COMING_SOON).filter((key) => unlocked.has(key))];
  for (const key of order) {
    const source = byKey.get(key) || FALLBACK_COMING_SOON[key] || RETIRED_COMING_SOON[key];
    if (!source) continue;

    const status = String(source.status || "").trim().toLowerCase();
    const forcedComingSoon = FORCED_COMING_SOON_KEYS.has(key) && !unlocked.has(key);
    if (status === "available" && !forcedComingSoon && !unlocked.has(key)) continue;

    rows.push({
      key,
      label: source.label || source.displayName || key,
      unlocked: unlocked.has(key),
      description: unlocked.has(key)
        ? "Verified via Discord"
        : (forcedComingSoon ? "Coming soon" : (source.description || "Coming soon")),
    });
  }

  // Unlocked tiles earn their place ahead of placeholders.
  rows.sort((a, b) => Number(b.unlocked) - Number(a.unlocked));

  if (rows.length > 0) return rows.slice(0, 4);

  return COMING_SOON_ORDER
    .map((key) => FALLBACK_COMING_SOON[key])
    .filter(Boolean)
    .map((row) => ({ ...row, unlocked: false }))
    .slice(0, 4);
}
