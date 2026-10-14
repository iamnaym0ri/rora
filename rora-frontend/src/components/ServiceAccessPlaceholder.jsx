// A closed availability notice must not expose protected content before the
// existing account/legal gate has an authoritative answer. Keep a read retry
// available on that gate's otherwise empty surface, without a second dialog.
export default function ServiceAccessPlaceholder({ onRetry, busy = false, rateLimited = false, message = null }) {
  return <main className="rora-service-access" data-service-access="true">
    <h1>Rora</h1>
    <p>{rateLimited ? 'Please wait a moment before trying again.' : message || 'Try again to continue where you left off.'}</p>
    <button type="button" disabled={busy} onClick={onRetry}>Try again</button>
  </main>;
}
