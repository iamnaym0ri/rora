const object = value => value && typeof value === 'object' && !Array.isArray(value);
export function trackerRevision(snapshot) {
  const value = snapshot?.revision;
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

// Keep the server's snapshot and metadata together. A fallback is useful data,
// but is never evidence that a requested refresh succeeded.
export function readTrackerResponse(data, previous = null) {
  const incoming = data?.tracker;
  if (!object(incoming?.snapshot) || !Object.keys(incoming.snapshot).length) {
    return { tracker: previous, stale: true, source: data?.source ?? null,
      error: 'Your tracker snapshot is not available yet.', fresh: false };
  }
  const before = trackerRevision(previous?.snapshot);
  const after = trackerRevision(incoming.snapshot);
  const older = before != null && (after == null || after < before);
  const stale = data?.stale === true || incoming.snapshot.stale === true
    || String(data?.source || '').endsWith('_failed_fallback') || older;
  return { tracker: older ? previous : incoming, stale, source: data?.source ?? null,
    error: stale ? 'The latest signals could not be refreshed. Showing saved signals.' : '', fresh: !stale };
}
