// Mic/deafen changes share ownership: a late unmute must not defeat deafen.
const flights = new WeakSet();
export function takeCallMediaLock(room) {
  if (!room || flights.has(room)) return null;
  flights.add(room);
  return () => flights.delete(room);
}
