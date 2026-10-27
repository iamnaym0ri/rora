// CP-05: a receipt describes one operation; a missing reply never authorizes
// a second create/upload/delete. These comparisons are used only after a read.
export function resourceChangeMatches(operation, resource, links = []) {
  if (!resource || String(resource.id) !== String(operation.resourceId)) return false;
  if (operation.action === 'edit') return Object.entries(operation.body).every(([key, value]) => resource[key] === value);
  if (operation.action === 'archive') return resource.status === 'archived';
  if (operation.action === 'restore') return resource.status === 'active';
  if (operation.action === 'delete') return resource.status === 'deleted';
  if (operation.action === 'attach') return links.some(link => (link.scopeType ?? link.scope_type) === operation.body.scopeType
    && String(link.scopeId ?? link.scope_id ?? '') === String(operation.body.scopeId ?? ''));
  if (operation.action === 'detach') return !links.some(link => String(link.id) === String(operation.body.linkId));
  return false; // A 404 does not prove deletion, and a matching title is not a create receipt.
}

export function resourceRemovalMessage(removal) {
  if (removal?.state !== 'removed_from_library') return 'Removal could not be confirmed. Check the library before another change.';
  if (removal.storedBytes === 'cleanup_retry_required' || removal.placementLinks === 'cleanup_retry_required') return 'Removed from the library. File or placement cleanup is still pending. This cannot be restored.';
  if (removal.storedBytes === 'retained_current_reference') return 'Removed from the library and its placements. A file still used elsewhere was kept. This cannot be restored.';
  if (removal.storedBytes === 'deleted') return 'Removed from the library and its placements. Its stored file was deleted. This cannot be restored.';
  if (['not_applicable', 'none'].includes(removal.storedBytes)) return 'Removed from the library and its placements. This cannot be restored.';
  return 'Removed from the library. File cleanup could not be confirmed. This cannot be restored.';
}

export function notifyResourceChanged(changedScopes = []) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('rora:resource-changed', { detail: { changedScopes } }));
}
