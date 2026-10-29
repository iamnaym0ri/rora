// A timezone is not a location permission or an offset. Unknown stays explicit
// so the server can suppress minor push until it has a valid local clock.
export function deviceTimeZone(intl = globalThis.Intl) {
  try {
    const zone = intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof zone !== 'string' || !zone || zone.length > 64) return null;
    new intl.DateTimeFormat('en-US', { timeZone: zone }).format(0);
    return zone;
  } catch { return null; }
}
