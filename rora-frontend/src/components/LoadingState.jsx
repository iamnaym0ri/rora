import { useId } from "react";
import { isOpening, useOpeningHold } from "../platform/appOpening.js";
import "./LoadingState.css";

/**
 * The Rora star as it appears on the Verse Hub button (src/assets/star.png),
 * drawn as a vector so the app's start screen stays sharp at any size. Its
 * outline and its four-stop gradient were fitted to that image and checked
 * against it pixel for pixel. The app's index.html paints the same mark before
 * the bundle runs (scripts/mobile/startScreen.mjs), and Android's launch screen
 * shows an image rendered from that (scripts/mobile/splashMark.mjs); change
 * them together.
 */
function RoraStarMark({ className }) {
  const gradientId = `rora-star-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg className={className} viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="-100" y1="0" x2="100" y2="0">
          <stop offset="0" stopColor="#191819" />
          <stop offset=".3333" stopColor="#E11364" />
          <stop offset=".6667" stopColor="#9E309F" />
          <stop offset="1" stopColor="#0E0C0C" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${gradientId})`}
        fillRule="evenodd"
        d="M100 0 32.01-32.01 0-100-32.01-32.01-100 0-32.01 32.01 0 100 32.01 32.01ZM44.84 0 14.27-14.27 0-44.84-14.27-14.27-44.84 0-14.27 14.27 0 44.84 14.27 14.27Z"
      />
    </svg>
  );
}

function StartScreen({ label, className }) {
  useOpeningHold();
  const classes = ["rora-loading-state", "rora-splash", className].filter(Boolean).join(" ");
  return (
    <div className={classes} role="status" aria-live="polite" aria-label={label}>
      <RoraStarMark className="rora-splash__mark" />
      <span className="rora-splash__wordmark" aria-hidden="true">Rora</span>
    </div>
  );
}

export default function LoadingState({
  label = "Loading",
  fullScreen = false,
  compact = false,
  className = "",
}) {
  // While the installed app is opening, a full-screen wait is its start
  // screen: the Rora star centred on black with the wordmark in Pacifico
  // beneath it, continuing the one its index.html paints before the bundle
  // runs (owner request, 8B device test). Once the app is open, every wait is
  // the spinner below (platform/appOpening.js). The website keeps its
  // spinner, exactly as before.
  if (fullScreen && isOpening()) return <StartScreen label={label} className={className} />;

  const classes = [
    "rora-loading-state",
    fullScreen ? "rora-loading-state--full" : "",
    compact ? "rora-loading-state--compact" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} role="status" aria-live="polite" aria-label={label}>
      <span className="rora-loading-state__spinner" aria-hidden="true" />
      <span className="rora-loading-state__label">{label}</span>
    </div>
  );
}
