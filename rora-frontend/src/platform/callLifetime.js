// Tracks may arrive after an OS permission prompt has outlived the call.
export function releaseCallRoom(room, latePublication) {
  try { latePublication?.track?.stop(); } catch { /* finish releasing the room */ }
  for (const publication of room?.localParticipant?.trackPublications?.values?.() || []) {
    try { publication?.track?.stop(); } catch { /* release the remaining tracks */ }
  }
  try { Promise.resolve(room?.disconnect(true)).catch(() => {}); } catch { /* already disconnected */ }
}
export function createCallLifetime() {
  let active = null, generation = 0;
  return {
    adopt(room) { if (active) releaseCallRoom(active); active = room; generation++; return generation; },
    valid(room, ticket, latePublication) {
      if (active === room && generation === ticket) return true;
      releaseCallRoom(room, latePublication);
      return false;
    },
    capture: () => generation,
    release() { const room = active; active = null; generation++; releaseCallRoom(room); },
  };
}
