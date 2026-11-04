import { COUNT_ACTIONS } from './postCounts.js';
// Mutation starts, acknowledgments, and reads each retire older reads for the
// same action. An unrelated like/save/comment operation does not own its fields.
export function createPacketActionVersions() {
  const versions = new Map();
  const key = (packet, action) => JSON.stringify([String(packet.packetId), action]);
  return {
    snapshot: () => new Map(versions),
    changed(packet, action, snapshot) { return versions.get(key(packet, action)) !== snapshot.get(key(packet, action)); },
    advance(packet, action) {
      const id = key(packet, action), version = (versions.get(id) || 0) + 1;
      versions.set(id, version);
      return version;
    },
    current(packet, action, version) { return versions.get(key(packet, action)) === version; },
  };
}

// A view retry may overlap a successfully acknowledged action. Only the
// fields mutated since this GET began retain their current values.
export function preserveNewerPacketActions(fresh, current, versions, snapshot) {
  if (!current) return fresh;
  let merged = fresh;
  for (const action of ['like', 'save', 'comments']) {
    if (!versions.changed(current, action, snapshot)) continue;
    merged = reconcilePacketAction(merged, current, action) || merged;
    const flag = action === 'like' ? 'likeUncertain' : action === 'save' ? 'saveUncertain' : null;
    if (flag) merged = { ...merged, meta: { ...merged.meta, [flag]: current.meta?.[flag] } };
  }
  for (const field of Object.keys(COUNT_ACTIONS)) {
    if (versions.changed(current, `count:${field}`, snapshot)) {
      merged = { ...merged, payload: { ...merged.payload, stats: { ...merged.payload?.stats, [field]: current.payload?.stats?.[field] } } };
    }
  }
  return merged;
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
