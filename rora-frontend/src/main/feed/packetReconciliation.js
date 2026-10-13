// Mutation starts, acknowledgments, and reads each retire older reads for the
// same action. An unrelated like/save/comment operation does not own its fields.
export function createPacketActionVersions() {
  const versions = new Map();
  const key = (packet, action) => JSON.stringify([String(packet.packetId), action]);
  return {
    advance(packet, action) {
      const id = key(packet, action), version = (versions.get(id) || 0) + 1;
      versions.set(id, version);
      return version;
    },
    current(packet, action, version) { return versions.get(key(packet, action)) === version; },
  };
}

const validCount = value => typeof value === 'number' && Number.isInteger(value) && value >= 0;

// null means the projection cannot settle this action. Never infer false/zero
// from a missing field, or clear a different action's uncertainty as a side effect.
export function reconcilePacketAction(packet, fresh, action) {
  if (String(packet?.packetId) !== String(fresh?.packetId)) return null;
  if (action === 'save') {
    if (typeof fresh.meta?.isSaved !== 'boolean') return null;
    const saved = fresh.meta.isSaved;
    return { ...packet, meta: { ...packet.meta, isSaved: saved, saveUncertain: false }, payload: {
      ...packet.payload,
      actions: packet.payload?.actions?.map(row => row.key === 'save' ? { ...row, active: saved, label: saved ? 'Unsave' : 'Save' } : row),
    } };
  }
  if (action === 'like') {
    const liked = fresh.payload?.actions?.find(row => row.key === 'like')?.active;
    const likeCount = fresh.payload?.stats?.likeCount;
    if (typeof liked !== 'boolean' || !validCount(likeCount)) return null;
    return { ...packet, meta: { ...packet.meta, likeUncertain: false }, payload: {
      ...packet.payload, stats: { ...packet.payload?.stats, likeCount },
      actions: packet.payload?.actions?.map(row => row.key === 'like' ? { ...row, active: liked } : row),
    } };
  }
  if (action === 'comments') {
    const commentCount = fresh.payload?.stats?.commentCount;
    if (!validCount(commentCount)) return null;
    return { ...packet, payload: { ...packet.payload, stats: { ...packet.payload?.stats, commentCount } } };
  }
  return null;
}
