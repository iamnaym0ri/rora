// Channel Hub account card — read view. Renders one of five visual
// styles (`data-account-style`) under a single content contract:
// avatar (or initials), display name, identifier, role chip, plus any
// optional fields the variant exposes (banner / bio / links).
//
// All five styles share the same JSX shape; CSS in
// `verse-channel-hub-account.css` rewrites layout (avatar size, banner
// height, link orientation) per style. The component itself stays small
// so future styles (anonymous, future creator variants) can ship by
// adding CSS, not JSX.

import { ensureSafeUrl, initialFromName, normalizeChannelHubLinks } from "./helpers.js";
import { getStyleVariant } from "./styleVariants.js";

function roleLabel(role) {
  if (!role) return "MEMBER";
  return String(role).toUpperCase().slice(0, 6);
}

// blueprint §9.5 — workspace_compact prefers hostname-only link labels
// when the user did not supply one. Falls back to the original label /
// URL when parsing fails so the link is never lost.
function hostnameOrUrl(url) {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return String(url).replace(/^https?:\/\//, "").split("/")[0];
  }
}
function linkLabelFor(style, link) {
  if (link?.label) return link.label;
  if (style === "workspace_compact") return hostnameOrUrl(link?.url) || link?.url || "";
  return link?.url || "";
}

const BADGE_LABELS = {
  owner: "Owner",
  mod: "Mod",
};

function normalizeCardBadges(value) {
  return (Array.isArray(value) ? value : [])
    .map((badge) => String(badge || "").trim().toLowerCase())
    .filter((badge, index, list) => BADGE_LABELS[badge] && list.indexOf(badge) === index);
}

export default function ChannelHubAccountCard({
  profile,
  policy,
  style,
  badges = [],
  state = "ready", // 'ready' | 'loading' | 'error' | 'deactivated'
  errorMessage = "",
  viewerRole = null,   // 'owner' | 'mod' | 'member' | null
  isSelf = false,
}) {
  const variant = getStyleVariant(style || policy?.style);
  const initials = initialFromName(profile?.displayName);

  // blueprint §7.8 — moderation flags on a field render as a placeholder
  // (`under review`) for non-owner non-self viewers. The serializer
  // already redacts content for those viewers; the placeholder is the
  // visual signal that something is hidden. Owners/mods see the content
  // alongside a banner so they can act. Self always sees own content +
  // a Resolve affordance.
  const mod = (profile && typeof profile.moderation === "object" && profile.moderation) || {};
  const viewerIsModerator = viewerRole === "owner" || viewerRole === "mod";
  const isFlagged = (field) => !!mod[field];
  const hasAnyFlag = Object.keys(mod).length > 0;
  const fieldHiddenForViewer = (field) => isFlagged(field) && !isSelf && !viewerIsModerator;
  const placeholder = "(under review)";

  // Optional-field visibility is policy-driven for non-self viewers and
  // unconditionally available for self-view (the sheet decides which
  // mode we render in). The card itself just honors what it's handed.
  const showBanner = !!profile?.banner && variant.hasBanner;
  const showBio    = !!profile?.bio || fieldHiddenForViewer("bio");
  const safePfp = ensureSafeUrl(profile?.pfp);
  const safeBanner = ensureSafeUrl(profile?.banner);
  const safeLinks = normalizeChannelHubLinks(profile?.links);
  const showLinks  = safeLinks.length > 0 || fieldHiddenForViewer("links");
  const safeBadges = normalizeCardBadges(badges);

  if (state === "loading") {
    return (
      <div className="v-ch-account-card v-ch-account-card--loading" aria-busy="true">
        <div className="v-ch-account-card-shimmer" />
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="v-ch-account-card v-ch-account-card--error" role="alert">
        <div className="v-ch-account-card-error-body">
          {errorMessage || "We couldn't load this member's account."}
        </div>
      </div>
    );
  }

  return (
    <div className="v-ch-account-card" data-state={state} data-flagged={hasAnyFlag ? "true" : "false"}>
      {hasAnyFlag && viewerIsModerator && !isSelf ? (
        <div className="v-ch-account-mod-banner" role="status">
          This member's profile has flagged content. Use Member tools to act.
        </div>
      ) : null}
      {hasAnyFlag && isSelf ? (
        <div className="v-ch-account-self-flag" role="status">
          Some of your profile is under review. Open edit mode to resolve flagged fields.
        </div>
      ) : null}

      {showBanner && safeBanner && !fieldHiddenForViewer("banner") ? (
        <div
          className="v-ch-account-banner has-image"
          style={{ backgroundImage: `url("${safeBanner}")` }}
          aria-hidden="true"
        />
      ) : null}
      {fieldHiddenForViewer("banner") && variant.hasBanner ? (
        <div className="v-ch-account-banner v-ch-account-banner--review" aria-label="Banner under review">
          <span>{placeholder}</span>
        </div>
      ) : null}

      <div className="v-ch-account-main">
        <div className="v-ch-account-avatar" data-avatar-size={variant.avatarSize}>
          {fieldHiddenForViewer("pfp")
            ? <span aria-label="Avatar under review">{placeholder.charAt(1).toUpperCase()}</span>
            : (safePfp ? <img src={safePfp} alt="" /> : <span>{initials}</span>)}
        </div>
        <div className="v-ch-account-title">
          <strong className="v-ch-account-name">
            {fieldHiddenForViewer("displayName") ? placeholder : (profile?.displayName || "Member")}
          </strong>
          <span className="v-ch-account-identifier" title={profile?.metadata?.identifier || ""}>
            {profile?.metadata?.identifier || ""}
          </span>
        </div>
        <span className="v-member-role-chip" data-role={profile?.role || "member"}>
          {roleLabel(profile?.role)}
        </span>
      </div>

      {state === "deactivated" ? (
        <div className="v-ch-account-deactivated">Left this verse</div>
      ) : null}

      {showBio ? (
        <p className="v-ch-account-bio" data-flagged={isFlagged("bio") ? "true" : "false"}>
          {fieldHiddenForViewer("bio") ? placeholder : profile.bio}
        </p>
      ) : null}

      {showLinks ? (
        <div className={`v-ch-account-links links-${variant.linksOrientation}`} data-flagged={isFlagged("links") ? "true" : "false"}>
          {fieldHiddenForViewer("links")
            ? <span className="v-ch-account-links-review">{placeholder}</span>
            : safeLinks.map((link, index) => (
                <a key={`${link.url}-${index}`} href={link.url} target="_blank" rel="noreferrer">
                  {linkLabelFor(style || policy?.style, link)}
                </a>
              ))}
        </div>
      ) : null}

      {safeBadges.length > 0 ? (
        <div className="v-ch-account-badges">
          {safeBadges.map((badge) => (
            <span key={badge} className="v-ch-account-badge" data-badge={badge}>{BADGE_LABELS[badge]}</span>
          ))}
        </div>
      ) : null}

      <ExtraFields policy={policy} profile={profile} isSelf={isSelf} />
    </div>
  );
}

// parking3 §15.7 — variant-declared metadata renderer. Walks the policy's
// `extraFields[]` and renders each entry by `type`. Hidden when no value
// is present so empty variants don't leave a phantom row. Non-self
// viewers see only `public: true` fields; the backend already applies
// the same filter, so this is defense-in-depth.
function ExtraFields({ policy, profile, isSelf }) {
  const fields = Array.isArray(policy?.extraFields) ? policy.extraFields : [];
  if (!fields.length) return null;
  const metadata = (profile && typeof profile.metadata === "object" && profile.metadata) || {};
  const rows = fields
    .filter((field) => field && (isSelf || field.public))
    .map((field) => ({
      ...field,
      value: metadata[field.key],
    }))
    .filter((row) => row.value !== undefined && row.value !== null && row.value !== "");
  if (!rows.length) return null;
  return (
    <div className="v-ch-account-extras" data-role="channel-hub-extra-fields">
      {rows.map((row) => (
        <div key={row.key} className="v-ch-account-extras-row" data-extra-key={row.key} data-extra-type={row.type}>
          <span className="v-ch-account-extras-label">{row.label}</span>
          {row.type === "url" ? (
            <a className="v-ch-account-extras-value" href={ensureSafeUrl(row.value)} target="_blank" rel="noreferrer">
              {String(row.value)}
            </a>
          ) : row.type === "chip" ? (
            <span className="v-ch-account-extras-chip">{String(row.value)}</span>
          ) : (
            <span className="v-ch-account-extras-value">{String(row.value)}</span>
          )}
        </div>
      ))}
    </div>
  );
}
