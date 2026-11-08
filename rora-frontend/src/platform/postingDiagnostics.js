// The existing aggregated client-error collector owns sanitization, logging
// and rate limiting. Never send the Error, request, draft or operation identity.
export function createPostingDiagnostics({ http, boundary, releaseId = 'unknown' }) {
  return () => {
    const generation = boundary.capture();
    if (!boundary.account()) return;
    void Promise.resolve().then(() => {
      if (!boundary.current(generation) || !boundary.account()) return;
      return http.post('/rora/main/platform/client-errors', {
        surface: '/verses/:verseId/composer', errorClass: 'PostingUnconfirmed',
        message: 'Publication could not be confirmed.', releaseId,
      }, { timeout: 10_000, roraLocalPostOutcome: true });
    }).catch(() => {}); // A telemetry failure cannot become another error.
  };
}
