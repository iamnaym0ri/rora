import DiscordIcon from "./DiscordIcon.jsx";

function GoogleIcon({ size = 17, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path fill="#4285F4" d="M21.6 12.227c0-.709-.064-1.391-.182-2.045H12v3.873h5.382a4.6 4.6 0 0 1-1.995 3.018v2.514h3.232c1.89-1.741 2.981-4.305 2.981-7.36Z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.964-.895 6.619-2.414l-3.232-2.513c-.895.6-2.041.954-3.387.954-2.605 0-4.809-1.759-5.596-4.123H3.064v2.595A9.997 9.997 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.404 13.904A6.013 6.013 0 0 1 6.091 12c0-.659.114-1.3.313-1.904V7.501h-3.34A9.996 9.996 0 0 0 2 12c0 1.614.386 3.141 1.064 4.499l3.34-2.595Z" />
      <path fill="#EA4335" d="M12 5.973c1.468 0 2.786.504 3.823 1.491l2.868-2.868C16.959 2.982 14.695 2 12 2a9.997 9.997 0 0 0-8.936 5.501l3.34 2.595C7.191 7.732 9.395 5.973 12 5.973Z" />
    </svg>
  );
}

/**
 * The Apple logo mark, drawn in `currentColor` so the button's HIG colour
 * pairing (white button / black mark, black button / white mark) comes from
 * the button and never from a hard-coded fill here.
 */
function AppleIcon({ size = 17, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

export default function OAuthProviderIcon({ provider, size = 17, className = "" }) {
  const key = String(provider || "").toLowerCase();
  if (key === "discord") return <DiscordIcon size={size} className={className} />;
  if (key === "apple") return <AppleIcon size={size} className={className} />;
  return <GoogleIcon size={size} className={className} />;
}
