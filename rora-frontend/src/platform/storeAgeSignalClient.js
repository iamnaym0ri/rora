const SOURCES = { android: 'google_play_age_signals', ios: 'apple_declared_age_range' };
const STATUSES = new Set(['shared', 'declined', 'verification_required', 'unavailable', 'error']);
const TIERS = { TIER_A: 'self_declared', TIER_B: 'guardian_declared', TIER_C: 'verified', TIER_D: 'verified' };
const oneOf = (value, choices) => value == null || choices.includes(value);
const bound = value => value == null || (Number.isInteger(value) && value >= 0 && value <= 130);

// Accept only the published wire fields, never provider debug data. An invalid
// bridge answer is an error, never an age or consent inferred by the client.
export function normalizeStoreAgeSignal(signal, platform, now = () => new Date()) {
  if (!SOURCES[platform]) return null;
  const failure = { platform, source: SOURCES[platform], status: 'error', observedAt: now().toISOString() };
  if (!signal || signal.platform !== platform || signal.source !== SOURCES[platform]
      || !STATUSES.has(signal.status) || !/^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/.test(signal.observedAt || '')
      || !Number.isFinite(Date.parse(signal.observedAt))
      || !bound(signal.lowerBound) || !bound(signal.upperBound)
      || (signal.lowerBound != null && signal.upperBound != null && signal.lowerBound > signal.upperBound)
      || (signal.status !== 'shared' && (signal.lowerBound != null || signal.upperBound != null))
      || !oneOf(signal.provenance, ['self_declared', 'guardian_declared', 'verified', 'unknown'])
      || !oneOf(signal.consentStatus, ['not_required', 'granted', 'pending', 'revoked', 'unknown'])) return failure;
  const result = { platform, source: SOURCES[platform], status: signal.status, observedAt: signal.observedAt };
  for (const field of ['lowerBound', 'upperBound', 'provenance', 'consentStatus']) {
    if (signal[field] != null) result[field] = signal[field];
  }
  if (typeof signal.appVersion === 'string' && signal.appVersion.length <= 40) result.appVersion = signal.appVersion;
  if (platform === 'android') {
    if (!oneOf(signal.ageRangeSource, Object.keys(TIERS))
        || (signal.ageRangeSource != null && signal.provenance != null && TIERS[signal.ageRangeSource] !== signal.provenance)
        || !oneOf(signal.significantChangeStatus, ['approved', 'pending', 'declined'])
        || (signal.significantChangeApprovalDate != null && !/^\d{4}-\d{2}-\d{2}$/.test(signal.significantChangeApprovalDate))
        || (signal.installId != null && (typeof signal.installId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(signal.installId)))) return failure;
    for (const field of ['ageRangeSource', 'significantChangeStatus', 'significantChangeApprovalDate', 'installId']) {
      if (signal[field] != null) result[field] = signal[field];
    }
  }
  return result;
}

// One accepted report per authenticated document/session. The native access UI
// can background the Activity; a foreground event must not open a second prompt.
// Failed delivery keeps exactly the same signal for the next foreground attempt.
// Nothing is persisted and an account boundary retires both read and POST.
export function createAgeSignalReporter({ boundary, read, post, refresh }) {
  let flight = null, pending = null, completed = null, delivered = null;
  const release = boundary.onReset(() => {
    flight?.abort.abort(); flight = null; pending = null; completed = null; delivered = null;
  });
  return {
    retainSignup(account, signal) {
      // A known 201 created THIS account; only its pending store report can be
      // retained. Never carry a signup signal across another account boundary.
      if (account == null || String(boundary.account()) !== String(account) || !signal) return false;
      const normalized = normalizeStoreAgeSignal(signal, signal.platform);
      if (!normalized || normalized.status !== signal.status || normalized.observedAt !== signal.observedAt) return false;
      flight?.abort.abort(); flight = null;
      pending = normalized; completed = null; delivered = null;
      return true;
    },
    sync() {
      const generation = boundary.capture();
      if (boundary.account() == null) return Promise.resolve('signed_out');
      if (completed === generation) return Promise.resolve('reported');
      if (flight?.generation === generation) return flight.promise;
      const run = { generation, abort: new AbortController() };
      const valid = () => flight === run && boundary.current(generation);
      flight = run;
      run.promise = Promise.resolve().then(async () => {
        const signal = pending || await read();
        if (!valid()) return 'stale';
        if (!signal) { completed = generation; return 'unsupported'; }
        pending = signal;
        try { if (delivered !== generation) await post(signal, run.abort.signal); }
        catch (error) {
          if (!valid()) return 'stale';
          if (error?.response?.data?.code !== 'eligibility_review_required') return 'retryable';
          // Let /me apply the existing restricted-account flow, retaining drafts.
        }
        if (!valid()) return 'stale';
        delivered = generation;
        const refreshed = await refresh();
        if (!valid()) return 'stale';
        // Auth returns null when /me could not be refreshed. Retry that read
        // without resending a report whose delivery has already succeeded.
        if (refreshed === null) return 'retryable';
        pending = null; completed = generation;
        return 'reported';
      }).catch(() => valid() ? 'retryable' : 'stale').finally(() => { if (flight === run) flight = null; });
      return run.promise;
    },
    dispose() { flight?.abort.abort(); flight = null; pending = null; release(); },
  };
}
