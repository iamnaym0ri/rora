import { useId } from "react";
import "./BackerBadge.css";

function firstDefinedValue(source, keys) {
  if (!source || typeof source !== "object") return undefined;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      return source[key];
    }
  }
  return undefined;
}

export function resolveBackerBadgeState(...sources) {
  const state = {
    isBacker: false,
    backerBadgeTier: null,
    showBackerBadge: true,
    shouldShowBackerBadge: false,
  };

  let hasExplicitShouldShow = false;
  let hasExplicitShow = false;
  let hasExplicitEntitlement = false;

  for (const source of sources) {
    const candidate =
      source && typeof source === "object" && source.user && typeof source.user === "object"
        ? source.user
        : source;
    if (!candidate || typeof candidate !== "object") continue;

    const isBackerValue = firstDefinedValue(candidate, ["isBacker", "is_backer"]);
    if (isBackerValue !== undefined) {
      state.isBacker = isBackerValue === true;
      hasExplicitEntitlement = true;
    }

    const tierValue = firstDefinedValue(candidate, ["backerBadgeTier", "backer_badge_tier"]);
    if (tierValue != null && String(tierValue).trim()) {
      state.backerBadgeTier = String(tierValue).trim();
    }

    const showValue = firstDefinedValue(candidate, ["showBackerBadge", "show_backer_badge"]);
    if (showValue !== undefined) {
      state.showBackerBadge = showValue !== false;
      hasExplicitShow = true;
    }

    const shouldShowValue = firstDefinedValue(candidate, ["shouldShowBackerBadge", "should_show_backer_badge"]);
    if (shouldShowValue !== undefined) {
      state.shouldShowBackerBadge = shouldShowValue === true;
      hasExplicitShouldShow = true;
    }
  }

  if (!hasExplicitShow && !hasExplicitEntitlement) {
    return state;
  }

  if (!hasExplicitShouldShow) {
    state.shouldShowBackerBadge = state.isBacker && state.showBackerBadge;
  }

  return state;
}

export function BackerBadge({
  size = 16,
  className = "",
  title = "Early backer badge",
}) {
  const gradientId = useId().replace(/:/g, "");

  return (
    <svg
      className={`rora-backer-badge ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={title}
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="10%" y1="10%" x2="88%" y2="92%">
          <stop offset="0%" stopColor="#ff4b87" />
          <stop offset="46%" stopColor="#e11364" />
          <stop offset="100%" stopColor="#9e309f" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${gradientId})`}
        d="M32 4.5c4.6 0 7.4 4.9 11.4 6 4 1.2 8.9-1.2 12.2 1.2 3.3 2.4 3.2 8 5.6 11.3 2.4 3.3 8.1 4 9.2 8 1.2 3.9-2.7 8-2.7 12.5s3.9 8.6 2.7 12.5c-1.1 4-6.8 4.7-9.2 8-2.4 3.3-2.3 8.9-5.6 11.3-3.3 2.4-8.2 0-12.2 1.2-4 1.1-6.8 6-11.4 6s-7.4-4.9-11.4-6c-4-1.2-8.9 1.2-12.2-1.2-3.3-2.4-3.2-8-5.6-11.3-2.4-3.3-8.1-4-9.2-8-1.2-3.9 2.7-8 2.7-12.5S3.7 35.9 4.8 32c1.1-4 6.8-4.7 9.2-8 2.4-3.3 2.3-8.9 5.6-11.3 3.3-2.4 8.2 0 12.2-1.2 4-1.1 6.8-6 11.4-6Z"
      />
      <path
        d="M21.5 33.7 28.8 41 43.8 25.9"
        fill="none"
        stroke="#fff"
        strokeWidth="6.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function UsernameWithBadge({
  username,
  badgeState = null,
  className = "",
  textClassName = "",
  prefix = "@",
  badgeSize = 16,
}) {
  const resolved = resolveBackerBadgeState(badgeState);
  const cleanUsername = String(username || "").replace(/^@/, "").trim();

  return (
    <span className={`rora-username-with-badge ${className}`.trim()}>
      <span className={textClassName || ""}>
        {prefix}
        {cleanUsername || "user"}
      </span>
      {resolved.shouldShowBackerBadge ? <BackerBadge size={badgeSize} /> : null}
    </span>
  );
}
