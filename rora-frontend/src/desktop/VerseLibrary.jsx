import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import { ChevronDown, SquarePen } from 'lucide-react';
import axios from '../axios.jsx';
import { useMain } from '../main/useMain.js';
import LoadingState from '../components/LoadingState.jsx';
import NativeVerseTitle from '../main/feed/NativeVerseTitle.jsx';
import VerseDescription from '../main/engagement/VerseDescription.jsx';
import VerseEngagementActions from '../main/engagement/VerseEngagementActions.jsx';
import FoundingBadge from '../components/FoundingBadge.jsx';
import { foundingAtOf } from '../components/foundingMarker.js';
import { catalogPage, catalogQuery, mergeCatalogRows } from '../main/utils/verseCatalog.js';
import { getVerseMeta, mergeVerseMetadata, normalizeVerseKey, resolveBrowseHeroAsset, resolveBrowsePreviewAsset } from '../main/utils/verseVisuals.js';
import { verseDisplayName, verseDisplayPacket } from '../main/utils/verseDisplay.js';
import { isComingSoonVerse } from '../main/utils/verseAvailability.js';
import { buildVersePreviewPath } from '../main/utils/versePreviewRoute.js';
import { resolveVerseEntryPath } from '../main/utils/verseEntryPath.js';
import { verseEntryIdentity } from '../verses/verseEntryPresentation.js';
import { buildDeepLinkOrigin, rememberDeepLinkOrigin, DEEP_LINK_RESTORE_STATE_KEY } from '../main/utils/deepLinkReturn.js';
import { restoreElementScroll } from '../platform/restoreElementScroll.js';
import { recoveryOwner } from '../platform/browserRecovery.js';
import { failRora } from '../platform/confirmRora.js';
import useBackgroundRefresh from '../components/discussion/useBackgroundRefresh.js';
import { VERSE_HUB_CHANGED } from '../api/verseHubInvalidation.js';
import { emitVerseEnter } from '../main/verses/verseEvents.js';
import { RECIPE_LABELS, recipeUserFacingLabel } from '../commands/providers/recipeProviderRegistry.js';
import VerseGenerateFlow from '../pages/VerseGenerateFlow.jsx';
import { useOutreachCapability } from '../draftPreview/outreach/outreachApi.js';
import OutreachDraftsPanel from '../draftPreview/outreach/OutreachDraftsPanel.jsx';
import { desktopLibraryShelves } from './libraryShelves.js';

export default function VerseLibrary() {
  const { user, verseBrowseSearch, setVerseSearchScope, setVerseShellBackground } = useMain();
  const navigate = useNavigate(), location = useLocation();
  const [filter, setFilter] = useState('');
  const [catalog, setCatalog] = useState({ rows: [], shelves: [], loading: true, error: '' });
  const [metadata, setMetadata] = useState(() => mergeVerseMetadata());
  const [joined, setJoined] = useState([]);
  const [titleHost, setTitleHost] = useState(null);
  const [creator, setCreator] = useState(false), [outreach, setOutreach] = useState(false);
  const outreachEnabled = useOutreachCapability();
  const request = useRef(null), scroll = useRef(null), createButton = useRef(null);
  const shelves = useMemo(() => desktopLibraryShelves(catalog.rows, catalog.shelves), [catalog.rows, catalog.shelves]);

  useLayoutEffect(() => {
    setTitleHost(document.querySelector('.main-top-chrome.is-verse-browse .main-top-left'));
  }, []);
  useEffect(() => {
    setVerseSearchScope('library');
    setVerseShellBackground(null);
  }, [setVerseSearchScope, setVerseShellBackground]);

  const load = useCallback(async ({ background = false } = {}) => {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    const owns = recoveryOwner(user?.id);
    const current = () => owns() && !controller.signal.aborted;
    if (!user?.id) return;
    setCatalog(value => ({ ...value, loading: !background, error: '' }));
    let rows = [], offset = 0, definitions = [];
    try {
      do {
        const { data } = await axios.get('/verses/discover', {
          params: { ...catalogQuery(verseBrowseSearch, filter), limit: 100, offset }, signal: controller.signal,
        });
        if (!current()) return;
        const page = catalogPage(data, offset);
        rows = mergeCatalogRows(rows, page.rows); offset = page.nextOffset; definitions = page.shelves;
        if (!background) setCatalog({ rows, shelves: definitions, loading: offset !== null, error: '' });
      } while (offset !== null);
      if (current()) setCatalog({ rows, shelves: definitions, loading: false, error: '' });
    } catch (error) {
      if (current()) setCatalog(value => ({ ...value, loading: false, error: error?.response?.data?.message || error.message || 'Could not load the Verse library.' }));
    }
  }, [user?.id, verseBrowseSearch, filter]);
  useEffect(() => {
    setCatalog({ rows: [], shelves: [], loading: true, error: '' });
    const timer = setTimeout(() => void load(), 180);
    return () => { clearTimeout(timer); request.current?.abort(); };
  }, [load]);
  useBackgroundRefresh(() => load({ background: true }), Boolean(user?.id && !catalog.loading));

  useEffect(() => {
    const controller = new AbortController();
    const owns = recoveryOwner(user?.id);
    const options = { signal: controller.signal };
    const refresh = async () => {
      const [meta, hub] = await Promise.allSettled([
        axios.get('/rora/main/verses/metadata', options), axios.get('/rora/main/verses/hub', options),
      ]);
      if (!owns() || controller.signal.aborted) return;
      if (meta.status === 'fulfilled') setMetadata(mergeVerseMetadata(meta.value.data?.metadata));
      if (hub.status === 'fulfilled') setJoined(hub.value.data?.joined || []);
    };
    void refresh();
    window.addEventListener(VERSE_HUB_CHANGED, refresh);
    return () => { controller.abort(); window.removeEventListener(VERSE_HUB_CHANGED, refresh); };
  }, [user?.id]);

  useEffect(() => {
    const restore = location.state?.[DEEP_LINK_RESTORE_STATE_KEY];
    if (catalog.loading || !restore || restore.scrollOwner !== 'verseHub'
      || restore.accountId !== String(user?.id || '') || Date.now() - restore.createdAt > 10000) return;
    return restoreElementScroll(scroll.current, restore.scrollY);
  }, [catalog.loading, location.key, location.state, user?.id]);

  const preview = row => {
    if (scroll.current) rememberDeepLinkOrigin(buildDeepLinkOrigin(location, { scrollOwner: 'verseHub', accountId: user?.id, scrollY: scroll.current.scrollTop }));
    navigate(buildVersePreviewPath(row.slug), { state: { versePreviewOrigin: {
      kind: 'verses', path: `${location.pathname}${location.search}${location.hash}`, state: { openVerseLibrary: true },
    } } });
  };
  const memberRow = row => joined.find(item => Number(item.verseId || item.verse_id) === Number(row.verse_id)
    || (row.is_predefined && item.isPredefined && normalizeVerseKey(item.verseType || item.verseKey) === normalizeVerseKey(row.slug)));
  const enter = row => {
    if (row.is_predefined && isComingSoonVerse(row.slug)) { failRora('This verse is in development. Coming soon.'); return; }
    const member = memberRow(row);
    if (!member) { preview(row); return; }
    if (scroll.current) rememberDeepLinkOrigin(buildDeepLinkOrigin(location, { scrollOwner: 'verseHub', accountId: user?.id, scrollY: scroll.current.scrollTop }));
    const verse = { ...row, ...member, slug: row.slug };
    const path = row.is_predefined ? `/verse/${encodeURIComponent(row.slug)}` : resolveVerseEntryPath(verse);
    if (path) {
      void emitVerseEnter({ verseKey: normalizeVerseKey(row.slug), surface: 'versesHub', context: { ui: 'card', verseId: Number(row.verse_id) } });
      navigate(path, { state: { verseId: Number(row.verse_id), verseEntry: verseEntryIdentity(verse) } });
    }
  };
  const filters = new Map([
    ...Object.entries(RECIPE_LABELS).map(([key, label]) => [`recipe:${key}`, `${label} recipe`]),
    ['section:public', 'Public'], ['section:invite_only', 'Invite-only'], ['section:first_generation', 'First generation verses'],
  ]);
  for (const row of catalog.rows) if (row.template_key) filters.set(row.template_key, row.template_key.replaceAll('_', ' ').replace(/\b\w/g, char => char.toUpperCase()));
  if (filter && !filters.has(filter)) filters.set(filter, filter);
  const title = <h2 className="desktop-library-title">The Verse Library</h2>;
  return <section className="main-section main-verses-section is-browse is-library-mode desktop-verse-library" data-tutorial-anchor="verse-hub">
    {titleHost ? createPortal(title, titleHost) : title}
    <div className="desktop-library-toolbar">
      <label className="main-verse-library-filter" aria-label="Filter the Verse Library">
        <select value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="">All templates</option>
          {[...filters].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select><ChevronDown className="main-verse-library-filter-icon" size={14} aria-hidden="true" />
      </label>
      <button ref={createButton} className="main-verse-createBtn" type="button" data-tutorial-anchor="verse-hub-create" onClick={() => setCreator(true)}><SquarePen size={16} /><span>Create a Verse</span></button>
    </div>
    <div className="desktop-library-shelves" ref={scroll}>
      {catalog.error ? <div className="main-empty-state is-error" role="alert"><p>{catalog.error}</p><button type="button" onClick={() => void load()}>Try again</button></div> : null}
      {catalog.loading && !catalog.rows.length ? <div className="main-inline-loader is-verse-center"><LoadingState label="Loading verse library" /></div> : null}
      {!catalog.loading && !catalog.error && !catalog.rows.length ? <div className="main-verse-library-empty"><strong>No verses match this library view.</strong><span>Try a different search or clear the template filter.</span></div> : null}
      {shelves.map(shelf => <section className="desktop-library-shelf" data-shelf={shelf.key} key={shelf.key}>
        <div className="main-verse-library-shelfHead"><h3>{shelf.label}</h3><span>{shelf.rows.length} verses</span></div>
        <div className={`desktop-library-row${shelf.key === 'desktop-predefined' ? ' is-predefined' : ''}`}>
          {shelf.rows.map(row => {
            const key = normalizeVerseKey(row.slug || row.template_key), meta = getVerseMeta(key, metadata);
            const comingSoon = row.is_predefined && isComingSoonVerse(key), joined = Boolean(memberRow(row));
            const hero = String(verseBrowseSearch || '').trim() ? resolveBrowsePreviewAsset(row, meta) : resolveBrowseHeroAsset(meta, row);
            const status = comingSoon ? 'Coming soon' : row.join_mode === 'invite_only' ? 'Invite only' : row.join_mode === 'link' ? 'Link access' : row.is_predefined ? 'Core verse' : 'Public';
            return <article key={row.verse_id} className="desktop-library-card" data-verse-id={row.verse_id}>
              <div className="desktop-library-art" style={hero ? { backgroundImage: `linear-gradient(180deg, #0002 15%, #000e 100%), url(${JSON.stringify(hero)})` } : undefined}>
                <button type="button" className="desktop-library-preview" aria-label={`Preview ${verseDisplayName(row)}`} onClick={() => preview(row)} />
                <div className="desktop-library-badges"><span>{shelf.key === 'desktop-predefined' ? 'Predefined' : row.recipe_key ? recipeUserFacingLabel(row.recipe_key) : 'Custom Verse'}</span><FoundingBadge foundingAt={foundingAtOf(row)} /><span>{status}</span></div>
                <div className="desktop-library-copy">
                  <NativeVerseTitle as="h3" packet={verseDisplayPacket(row)} className={meta?.fontClass || ''}>{verseDisplayName(row)}</NativeVerseTitle>
                  <VerseDescription as="p" verse={row} />
                </div>
              </div>
              <div className="desktop-library-actions"><VerseEngagementActions verseId={row.verse_id} verse={row} /><button type="button" className="main-myverses-enterBtn" aria-disabled={joined && comingSoon || undefined} onClick={() => enter(row)}>{joined ? 'Enter' : 'Preview'}</button></div>
            </article>;
          })}
        </div>
      </section>)}
      {catalog.loading && catalog.rows.length ? <p role="status">Loading more verses…</p> : null}
    </div>
    {creator ? <VerseGenerateFlow returnFocus={() => createButton.current} onClose={() => setCreator(false)} onOpenOutreachDrafts={outreachEnabled ? () => setOutreach(true) : null} /> : null}
    {outreachEnabled && outreach ? <OutreachDraftsPanel onClose={() => setOutreach(false)} /> : null}
  </section>;
}
