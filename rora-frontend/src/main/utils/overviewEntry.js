import { verseEntryIdentity } from "../../verses/verseEntryPresentation.js";
import { normalizeVerseKey } from './verseVisuals.js';
import { buildDeepLinkOrigin, deepLinkDestinationState } from './deepLinkReturn.js';

// Preserve the Overview's recipe destinations and use the existing Verse exit
// handoff. No access decision is made here; entry still resolves on the server.
export function buildOverviewVerseEntryPath(target, { tablet = false } = {}) {
  const key = normalizeVerseKey(target?.verseKey);
  const slug = String(target?.slug || '').trim();
  const isSelfVerse = slug && target?.isPredefined !== true;
  const routeKey = isSelfVerse ? slug : key;
  if (!routeKey) return '';
  const segment = encodeURIComponent(routeKey);
  if (target?.deepLink?.surface === 'boards') {
    return tablet ? `/verse/${segment}/board` : `/verse/${segment}?surface=profile-boards`;
  }
  const surface = String(target?.defaultSurface || '').trim();
  return isSelfVerse && surface
    ? `/verse/${segment}/${encodeURIComponent(surface)}`
    : `/verse/${segment}?surface=activity`;
}

export function overviewEntryState(target, { location, accountId, subaccountId } = {}) {
  const origin = buildDeepLinkOrigin({
    pathname: '/main/overview',
    search: location?.search || '',
    hash: location?.hash || '',
    state: { ...location?.state, overviewSelection: { accountId, subaccountId } },
  });
  const verseId = Number(target?.verseId);
  const verseEntry = verseEntryIdentity(target, accountId);
  return deepLinkDestinationState(origin, Number.isFinite(verseId) && verseId > 0 ? { verseId, ...(verseEntry ? { verseEntry } : {}) } : null);
}

export function restoredOverviewSelection(state, accountId) {
  const selection = state?.overviewSelection;
  return accountId != null && String(selection?.accountId) === String(accountId)
    ? selection.subaccountId ?? null : null;
}
