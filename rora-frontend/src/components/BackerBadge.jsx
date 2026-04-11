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
  size = 17,
  className = "",
  title = "Early backer badge",
  bodyScale = 1,
  checkStrokeWidth = 1.9,
  yOffsetEm = -0.08,
}) {
  const gradientId = useId().replace(/:/g, "");
  const bodyTransform = `translate(12 12) scale(${bodyScale}) translate(-12 -12)`;

  return (
    <svg
      className={`rora-backer-badge ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label={title}
      focusable="false"
      style={{ "--rora-backer-badge-y-offset": `${yOffsetEm}em` }}
    >
      <defs>
        <linearGradient id={gradientId} x1="14%" y1="10%" x2="86%" y2="90%">
          <stop offset="0%" stopColor="#d12a2f" />
          <stop offset="48%" stopColor="#a10f18" />
          <stop offset="100%" stopColor="#6f0810" />
        </linearGradient>
      </defs>
      <g transform={bodyTransform}>
        <path
          fill={`url(#${gradientId})`}
          d="M20 12 19.714 12.76 19.013 13.395 18.267 13.901 17.82 14.411 17.776 15.087 17.945 15.972 17.992 16.917 17.657 17.657 16.917 17.992 15.972 17.945 15.087 17.776 14.411 17.82 13.901 18.267 13.395 19.013 12.76 19.714 12 20 11.24 19.714 10.605 19.013 10.099 18.267 9.589 17.82 8.913 17.776 8.028 17.945 7.083 17.992 6.343 17.657 6.008 16.917 6.055 15.972 6.224 15.087 6.18 14.411 5.733 13.901 4.987 13.395 4.286 12.76 4 12 4.286 11.24 4.987 10.605 5.733 10.099 6.18 9.589 6.224 8.913 6.055 8.028 6.008 7.083 6.343 6.343 7.083 6.008 8.028 6.055 8.913 6.224 9.589 6.18 10.099 5.733 10.605 4.987 11.24 4.286 12 4 12.76 4.286 13.395 4.987 13.901 5.733 14.411 6.18 15.087 6.224 15.972 6.055 16.917 6.008 17.657 6.343 17.992 7.083 17.945 8.028 17.776 8.913 17.82 9.589 18.267 10.099 19.013 10.605 19.714 11.24 Z"
        />
      </g>
      <path
        d="m9.2 12.25 1.65 1.65 4.1-4.1"
        fill="none"
        stroke="#fff"
        strokeWidth={checkStrokeWidth}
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
  badgeSize = 19,
  badgeBodyScale = 1,
  badgeCheckStrokeWidth = 1.9,
  badgeYOffsetEm = -0.08,
}) {
  const resolved = resolveBackerBadgeState(badgeState);
  const cleanUsername = String(username || "").replace(/^@/, "").trim();

  return (
    <span className={`rora-username-with-badge ${className}`.trim()}>
      <span className={textClassName || ""}>
        {prefix}
        {cleanUsername || "user"}
      </span>
      {resolved.shouldShowBackerBadge ? (
        <BackerBadge
          size={badgeSize}
          bodyScale={badgeBodyScale}
          checkStrokeWidth={badgeCheckStrokeWidth}
          yOffsetEm={badgeYOffsetEm}
        />
      ) : null}
    </span>
  );
}
