// Channel Hub account overlay helpers. These were extracted from
// actionSheetBlock.jsx as part of the production-grade overlay split so
// every overlay surface (rail click, author chip click, mention click,
// Verse strip chip click) renders the same shape regardless of entry.

export function cleanProfileString(value, fallback = "") {
  const raw = typeof value === "string" ? value.trim() : "";
  return raw || fallback;
}

const ALLOWED_URL_PROTOCOLS = new Set(["http:", "https:"]);

function hasUnsafeUrlChar(value) {
  for (const ch of String(value || "")) {
    const code = ch.charCodeAt(0);
    if (code <= 32 || code === 127 || ch === "\"" || ch === "'" || ch === "\\") return true;
  }
  return false;
}

export function normalizeChannelHubAccountUrl(value, { allowRelative = true } = {}) {
  if (!value || typeof value !== "string") return "";
  const raw = value.trim();
  if (!raw || hasUnsafeUrlChar(raw)) return "";
  if (allowRelative && raw.startsWith("/") && !raw.startsWith("//")) return raw;
  if (raw.startsWith("//")) return "";
  try {
    const parsed = new URL(raw);
    if (!ALLOWED_URL_PROTOCOLS.has(parsed.protocol)) return "";
    if (parsed.username || parsed.password) return "";
    return raw;
  } catch {
    return "";
  }
}

export function normalizeChannelHubLinks(value) {
  return (Array.isArray(value) ? value : [])
    .map((entry) => {
      if (typeof entry === "string") {
        const url = normalizeChannelHubAccountUrl(entry);
        return url ? { label: "", url } : null;
      }
      if (!entry || typeof entry !== "object") return null;
      const url = normalizeChannelHubAccountUrl(entry.url);
      if (!url) return null;
      const label = typeof entry.label === "string" ? entry.label.trim() : "";
      return { label, url };
    })
    .filter(Boolean)
    .slice(0, 6);
}

const KNOWN_ACCOUNT_BADGES = new Set(["owner", "mod"]);

export function normalizeChannelHubBadges(value) {
  return (Array.isArray(value) ? value : [])
    .map((badge) => String(badge || "").trim().toLowerCase())
    .filter((badge, index, list) => KNOWN_ACCOUNT_BADGES.has(badge) && list.indexOf(badge) === index);
}

export function readChannelHubProfile(member, userSubAccount, verseId) {
  const selfProfile = userSubAccount?.profiledata || {};
  const isSelfMember = (
    (member?.subaccount_id != null && userSubAccount?.id != null && Number(member.subaccount_id) === Number(userSubAccount.id)) ||
    (member?.id != null && userSubAccount?.user_id != null && Number(member.id) === Number(userSubAccount.user_id))
  );
  const memberMeta = member?.metadata && typeof member.metadata === "object" ? member.metadata : {};
  const selfMeta = selfProfile?.metadata && typeof selfProfile.metadata === "object" ? selfProfile.metadata : {};
  const primaryMeta = isSelfMember ? selfMeta : memberMeta;
  const fallbackMeta = isSelfMember ? memberMeta : selfMeta;
  const subaccountId = member?.subaccount_id ?? (isSelfMember ? userSubAccount?.id : null) ?? null;
  const userId = member?.id ?? userSubAccount?.user_id ?? null;
  const identifier = cleanProfileString(
    primaryMeta.identifier || fallbackMeta.identifier,
    `ch-${verseId || "verse"}-${userId || subaccountId || "member"}`,
  );

  return {
    userId,
    subaccountId,
    isSelf: isSelfMember,
    role: member?.role || userSubAccount?.membership?.role || "member",
    displayName: cleanProfileString(
      isSelfMember
        ? (selfProfile.displayName || selfProfile.name || member?.display_name || member?.displayName || member?.name)
        : (member?.display_name || member?.displayName || member?.name || selfProfile.displayName || selfProfile.name),
      "Member",
    ),
    pfp: cleanProfileString(isSelfMember ? (selfProfile.pfp || member?.avatar_url || member?.pfp) : (member?.avatar_url || member?.pfp || selfProfile.pfp), ""),
    banner: cleanProfileString(isSelfMember ? (selfProfile.banner || member?.banner_url || member?.banner) : (member?.banner_url || member?.banner || selfProfile.banner), ""),
    bio: isSelfMember
      ? (typeof selfProfile.bio === "string" ? selfProfile.bio : (typeof member?.bio === "string" ? member.bio : ""))
      : (typeof member?.bio === "string" ? member.bio : (typeof selfProfile.bio === "string" ? selfProfile.bio : "")),
    links: normalizeChannelHubLinks(isSelfMember ? (selfProfile.links || member?.links) : (member?.links || selfProfile.links)),
    badges: normalizeChannelHubBadges(member?.badges),
    joinedAt: member?.joined_at || member?.joinedAt || member?.membership?.joined_at || null,
    metadata: {
      ...(fallbackMeta || {}),
      ...(primaryMeta || {}),
      accountKind: primaryMeta.accountKind || fallbackMeta.accountKind || "channel_hub_member",
      recipe: primaryMeta.recipe || fallbackMeta.recipe || "channel_hub",
      identifier,
    },
  };
}

export function initialFromName(name) {
  return String(name || "?").trim().slice(0, 1).toUpperCase() || "?";
}

// Convert the saved-card image (a Supabase storage URL) into an absolute
// path the <img> tag can render. Identity transform when the value is
// already an http(s) URL or empty.
export function ensureSafeUrl(value) {
  return normalizeChannelHubAccountUrl(value, { allowRelative: true });
}
