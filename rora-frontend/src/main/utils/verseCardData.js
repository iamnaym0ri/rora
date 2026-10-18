// What a Verse card says about a Verse — the derivations, with no JSX.
//
// Split out of the card component so both the card and the fused widget read
// the same answers, and so editing either component does not cost a full
// reload. Nothing here touches the network or the DOM.

import { DEFAULT_PFP_URL, normalizeAvatarSource } from "./profileDefaults.js";

/**
 * 1000 → 1K, 1_200_000 → 1.2M.
 *
 * The Aesthetics Verse holds 2,916 posts and a founder Verse can hold far more;
 * a card 320px wide cannot print that beside a member count and stay readable.
 * Returns null for anything that is not a number, so a caller can tell "no
 * measurement" from "zero" instead of printing "NaN".
 */
export function compactCount(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(n));
}

/**
 * The Verse's name, as the Verse itself says it.
 *
 * The payload's `identity.name` is the compiled instance name — "Quiet
 * Machines", not "Reader" — and it is what the Verse calls itself everywhere
 * else. The cockpit row's names are the fallback for a Verse whose payload has
 * not arrived yet (a first paint, or a poll that failed), never the preference.
 */
export function verseNameOf(slot, payload) {
  return (
    String(payload?.identity?.name || "").trim() ||
    String(slot?.instanceName || "").trim() ||
    String(slot?.verseName || "").trim() ||
    "Verse"
  );
}

const RECIPE_NATIVE_TITLE_CLASS = Object.freeze({
  channel_hub: "verse-font-channel-hub",
  hearth: "verse-font-hearth",
  open_hours: "verse-font-open-hours",
  reader: "verse-font-reader",
  showcase_wall: "verse-font-showcase",
  collection_atlas: "verse-font-collection-atlas",
  discovery_loop: "verse-font-discovery-loop",
});

function normalizedVerseFontClass(value) {
  const className = String(value || "").trim();
  return /^verse-font-[a-z0-9-]+$/.test(className) ? className : "";
}

/**
 * A Verse title's native type treatment in Main.
 *
 * `identity.nativeFontFamily` is the exact compiled display token for this
 * Verse instance. The recipe class preserves the rest of the native treatment
 * (Reader/Hearth italics, for example) and is also the rolling-deploy fallback
 * before the additive payload field arrives. Template metadata is authoritative
 * only when it names a real Verse font; a generic `verse-font-default` must not
 * mask a self-recipe just because all self-verses share one legacy template.
 */
export function verseTitlePresentation({ slot = null, payload = null, meta = null } = {}) {
  const declaredClass = normalizedVerseFontClass(
    payload?.identity?.fontClass || slot?.fontClass || meta?.fontClass,
  );
  const recipeClass = RECIPE_NATIVE_TITLE_CLASS[String(payload?.recipeKey || "").trim().toLowerCase()] || "";
  const className = declaredClass && declaredClass !== "verse-font-default"
    ? declaredClass
    : recipeClass || declaredClass || "verse-font-default";
  const nativeFontFamily = String(payload?.identity?.nativeFontFamily || "").trim();

  return {
    className,
    style: nativeFontFamily && (!declaredClass || declaredClass === 'verse-font-default') ? { fontFamily: nativeFontFamily } : undefined,
  };
}

/**
 * Who the viewer is inside this Verse.
 *
 * The subaccount first, then the main account. That order is not a fallback
 * chain so much as the actual answer: a self-verse rarely asks a member to fill
 * in a profile (measured: 50 of 106 live self-verse subaccounts carry no
 * avatar), and where it has not asked, who you are there IS your main account.
 */
export function verseCardIdentity({ slot, payload, user, inheritedAvatar = "" }) {
  const sub = payload?.viewer?.subaccount || null;
  const profile = slot?.profileData && typeof slot.profileData === "object" ? slot.profileData : {};

  const displayName =
    sub?.displayName ||
    profile.displayName || profile.display_name || profile.name ||
    user?.name || user?.username || "You";

  const username = String(
    sub?.username ||
    profile.username || profile.handle ||
    user?.username || ""
  ).replace(/^@/, "");

  const avatarUrl = normalizeAvatarSource(
    sub?.avatarUrl ||
    profile.pfp || profile.profilePicture || profile.profile_picture || profile.avatar ||
    inheritedAvatar ||
    user?.pfp || user?.profile_picture || user?.profilePicture || user?.avatar ||
    ""
  );

  return { displayName, username, avatarUrl: avatarUrl || DEFAULT_PFP_URL };
}

/**
 * The member count and the content count, compacted and labelled.
 *
 * Both come off `payload.headline`, which the service fills with the recipe's
 * own word for its content — Works for an archive, Channels for a room network,
 * Posts for a feed. A count the service could not measure is ABSENT here rather
 * than zero, which is the one thing two cards are allowed to differ on.
 */
export function verseCardStats(payload) {
  const headline = payload?.headline || {};
  const out = [];
  if (headline.members != null) {
    out.push({ key: "members", label: "Members", value: compactCount(headline.members) });
  }
  if (headline.content?.value != null) {
    out.push({
      key: headline.content.key || "content",
      label: headline.content.label || "Items",
      value: compactCount(headline.content.value),
    });
  }
  return out.filter((row) => row.value != null);
}

/**
 * The fact list the fused widget shows: the headline pair, plus whatever else
 * the recipe declared, with nothing said twice.
 *
 * `facts` is per-recipe and its keys vary — a Reader declares `works` and
 * `topics` and no member count at all, so the widget was showing "Works 3"
 * under a card that had just said "Members 2 · Works 3". The headline pair is
 * guaranteed on every payload, so leading with it and then appending the
 * recipe's extras gives one list that is a superset of both and repeats
 * neither.
 */
export function verseFactRows(payload) {
  const rows = [];
  const seen = new Set();
  const push = (key, label, value) => {
    if (value == null || seen.has(key)) return;
    seen.add(key);
    rows.push({ key, label, value });
  };

  const headline = payload?.headline || {};
  push("members", "Members", headline.members);
  if (headline.content) push(headline.content.key, headline.content.label, headline.content.value);
  for (const fact of payload?.facts || []) push(fact.key, fact.label, fact.value);
  return rows;
}
