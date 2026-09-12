export const VERSE_HUB_CHANGED = 'rora:verse-hub-changed';

// All active creation and membership/lifecycle entry points use this client.
// An event is only an invalidation hint: lists always refetch authenticated data.
export function changesVerseHub(config = {}) {
  if (!['post', 'patch', 'delete', 'put'].includes(String(config.method).toLowerCase())) return false;
  const path = String(config.url || '').split('?')[0];
  return /^\/verses\/(create|generate)$/.test(path)
    || path === '/rora/main/inbox/action' // invitation/ownership acceptance
    || /^\/rora\/main\/cockpit\/(deactivate|reactivate)$/.test(path)
    || /^\/rora\/main\/verses\/(join|leave|default|pin)$/.test(path)
    || /^\/verses\/join\/[^/]+$/.test(path)
    || /^\/verses\/\d+\/(join|leave|archive|restore|transfer)(\/.*)?$/.test(path)
    || /^\/rora\/main\/verses\/(\d+\/transfer|ownership-transfers)$/.test(path);
}

export function notifyVerseHubChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(VERSE_HUB_CHANGED));
}
