import { useState } from "react";
import { RefreshCw } from "lucide-react";

/**
 * The warm-session offline notice.
 *
 * Rendered OVER the screen someone was already on when the backend stopped
 * answering. Those bytes were authorized and delivered before the blip, and no
 * new ones can arrive until the connection is back, so blanking the app or
 * sending them to sign-in would only lose their place. This is a strip with a
 * retry, not a takeover: it never claims the session is gone, because nobody
 * knows that yet.
 */
export default function ConnectivityBanner({ onRetry }) {
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    if (retrying) return;
    setRetrying(true);
    try { await onRetry?.(); }
    finally { setRetrying(false); }
  };
  return (
    <div className="rora-connectivity-banner" role="status" aria-live="polite" data-role="connectivity-banner">
      <span className="rora-connectivity-banner-copy">
        <strong>Rora can’t be reached right now.</strong>
        <span>What you see is from your last connection. Nothing was signed out.</span>
      </span>
      <button type="button" className="rora-connectivity-banner-retry" onClick={retry} disabled={retrying}>
        <RefreshCw size={14} aria-hidden="true" className={retrying ? "is-spinning" : undefined} />
        {retrying ? "Retrying…" : "Retry"}
      </button>
    </div>
  );
}
