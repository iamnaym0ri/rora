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

export default function OAuthProviderIcon({ provider, size = 17, className = "" }) {
  if (String(provider || "").toLowerCase() === "discord") {
    return <DiscordIcon size={size} className={className} />;
  }
  return <GoogleIcon size={size} className={className} />;
}
