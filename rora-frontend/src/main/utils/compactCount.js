// Release 2.2.19k (owner, 19 Nov, B9): one compact number for every Showcase and Reader stat.
// 0 to 999 are shown as they are. From 1,000 the count takes one decimal and drops a trailing ".0":
// 1k, 1.2k, 10k, 10.2k, 103k, then 1M, 1.2M … 103M, then 1B and 1T the same way.
// It truncates, never rounds up: 1,999 is "1.9k", and 999,999 stays "999.9k" instead of becoming "1000k".
// A count is never shown larger than it is.
const UNITS = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'k']];

export function compactCount(value) {
  const count = typeof value === 'string' ? Number(value.trim()) : Number(value);
  if (value === null || value === '' || !Number.isFinite(count) || count <= 0) return '0';
  const whole = Math.floor(count);
  for (const [size, suffix] of UNITS) {
    if (whole < size) continue;
    const tenths = Math.floor(whole / (size / 10));
    const integer = Math.floor(tenths / 10);
    const decimal = tenths % 10;
    return `${integer}${decimal ? `.${decimal}` : ''}${suffix}`;
  }
  return String(whole);
}

// "1.2k stars", "1 star": the accessible name of a stat, with the same compact number the eye sees.
export function countPhrase(value, singular, plural = `${singular}s`) {
  const shown = compactCount(value);
  return `${shown} ${shown === '1' ? singular : plural}`;
}
