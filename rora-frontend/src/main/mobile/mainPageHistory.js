import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { MAIN_HOME_PATH } from '../utils/mainHome.js';

// Only actual Main pages enter this history. Route-backed detours are still
// owned by their existing Back/dismissal contracts, not by this stack.
export function mainPageIdentity(location, user) {
  const pathname = String(location?.pathname || '');
  const main = pathname.match(/^\/main\/(feed|messages|verses|overview)\/?$/i);
  if (main) return main[1].toLowerCase();
  if (location?.state?.mainProfileReturn) return null;
  const profile = pathname.match(/^\/profile\/([^/]+)\/?$/i);
  try {
    if (profile && user?.username && decodeURIComponent(profile[1]).toLowerCase() === String(user.username).replace(/^@/, '').toLowerCase()) return 'profile';
  } catch { /* Invalid route identifiers are not navigation targets. */ }
  return null;
}

export function createMainPageHistory() {
  let owner = null;
  let entries = [];
  const clear = () => { owner = null; entries = []; };
  const claim = user => {
    if (user?.id == null) { clear(); return false; }
    if (owner !== String(user.id)) { clear(); owner = String(user.id); }
    return true;
  };
  return {
    clear,
    visit(location, user, navigationType = 'PUSH') {
      if (!claim(user)) return;
      const identity = mainPageIdentity(location, user);
      if (!identity) return;
      const entry = { identity, key: location.key, path: `${location.pathname}${location.search || ''}${location.hash || ''}`, state: location.state || null };
      const existing = location.key ? entries.findIndex(row => row.key === location.key) : -1;
      if (navigationType === 'POP' && existing >= 0) entries = entries.slice(0, existing + 1);
      // Returning from a detour or replacing query/state is the same page.
      if (entries.at(-1)?.identity === identity) entries[entries.length - 1] = entry;
      else entries.push(entry);
      if (entries.length > 24) entries.shift();
    },
    back(location, user) {
      if (!claim(user)) return { path: MAIN_HOME_PATH, state: null };
      const current = mainPageIdentity(location, user);
      if (entries.at(-1)?.identity === current) entries.pop();
      const previous = entries.at(-1);
      return previous ? { path: previous.path, state: previous.state } : { path: MAIN_HOME_PATH, state: null };
    },
  };
}

export const mainPageHistory = createMainPageHistory();
nativeSessionBoundary.onReset(() => mainPageHistory.clear());
