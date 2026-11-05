export const DEFAULT_CALL_VOLUME = .75;
export const clampCallVolume = value => typeof value === 'number' && Number.isFinite(value)
  ? Math.min(1, Math.max(0, value)) : DEFAULT_CALL_VOLUME;
export const callAudioKey = person => String(person?.identity || person?.sid || '');
export function remoteCallVolume({ output = DEFAULT_CALL_VOLUME, people = new Map(), muted = new Set(), deafened = false } = {}, key) {
  if (deafened || muted.has(key)) return 0;
  return clampCallVolume(output) * clampCallVolume(people.get(key));
}
