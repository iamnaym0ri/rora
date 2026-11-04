/* eslint-disable react-refresh/only-export-components -- Serve-only actual component fixture. */
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { VerseContext } from '../../src/verseContext.js';
import { AuthContext } from '../../src/authContext.js';
import ReaderView from '../../src/blocks/features/reader/ReaderView.jsx';
import BaseReaderView from '../../src/blocks/features/reader/ReaderView.jsx?sweepShareBase';
import { ReaderWorkRow, ReaderCuratorCard, ReaderCuratorPage } from '../../src/blocks/features/reader/parts/ReaderParts.jsx';
import { ReaderWorkRow as BaseRow } from '../../src/blocks/features/reader/parts/ReaderParts.jsx?sweepShareBase';
import ReaderInk from '../../src/blocks/features/reader/roots/ReaderInkArchiveRoot.jsx';
import ReaderRoom from '../../src/blocks/features/reader/roots/ReaderReadingRoomRoot.jsx';
import ReaderBroad from '../../src/blocks/features/reader/roots/ReaderBroadsheetRoot.jsx';
import { normalizeWork } from '../../src/blocks/features/reader/readerWork.js';
import ShowcaseWorkView from '../../src/blocks/features/showcase/ShowcaseWorkView.jsx';
import BaseShowcaseWorkView from '../../src/blocks/features/showcase/ShowcaseWorkView.jsx?sweepShareBase';
import { resolveShowcaseLayoutRoot } from '../../src/blocks/features/showcase/presentation/showcaseLayoutRegistry.js';
import { SHOWCASE_LAYOUT } from '../../src/blocks/features/showcase/presentation/showcaseLayoutCatalog.js';
import useRecipeShareGuard from '../../src/blocks/features/useRecipeShareGuard.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/verse.css';
import '../../src/verse-reader.css';
import '../../src/verse-reader-phone.css';
import '../../src/verse-showcase.css';
import '../../src/verse-showcase-promenade.css';
import '../../src/verse-showcase-cabinet.css';
import '../../src/verse-showcase-phone.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const f = window.shareFixture = { events: [], requests: [], pending: [], resumed: [] };
nativeSessionBoundary.reset(900001);
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => { f.requests.push({ url: config.url, method: config.method }); return { data: { items: [], threads: [] }, status: 200, headers: {}, config }; };
const noop = () => {};
const actions = new Proxy({ shareWork: work => f.events.push({ kind: 'work', id: work.id }), shareArchive: () => f.events.push({ kind: 'archive' }) }, { get: (obj, key) => obj[key] || noop });
function Guard({ scope }) {
  const capture = useRecipeShareGuard(scope);
  f.start = () => { const live = capture(); f.pending.push(() => f.resumed.push(live())); };
  return <span data-guard>Guard mounted</span>;
}
function Fixture() {
  const [settings, set] = useState({ surface: 'row', cap: true, verseCap: true, layout: 'INK', phone: true, scope: '81', mounted: true });
  f.set = next => set(current => ({ ...current, ...next }));
  f.retire = () => nativeSessionBoundary.reset(900002);
  f.release = () => f.pending.splice(0).forEach(run => run());
  const { surface, cap, verseCap, layout, phone, scope, mounted } = settings;
  const mainRef = useRef(null), composeRef = useRef(null);
  const work = normalizeWork({ id: 41, caption: 'A quiet fixture paragraph.', reader: { title: 'Shape study', excerpt: 'Fixture excerpt', featured: true },
    visibility: 'public', capabilities: { canShare: cap }, share: cap === 'invalid' ? null : { type: 'verse-post', id: '91', url: 'https://rorasocial.com/s/verse-post/91/work' } });
  const caps = { canShare: verseCap === true };
  const identity = { verseTitle: 'Fixture Verse', archiveTitle: 'Fixture archive', archiveDescription: 'A fixture archive.', curator: { displayName: 'Fixture curator' }, curatorLinks: [], curatorFavourites: [], notes: [] };
  const rowCtx = { capabilities: caps, pending: {}, actions, curatorName: 'Fixture curator' };
  const props = {
    server: { works: [work], archivedWorks: [], savedWorks: [], resources: [], runtime: { viewer: {} }, online: true },
    semantic: { capabilities: caps, topicPresets: [], setupTasks: [] },
    presentation: { nav: { section: 'archive', topic: 'all' }, pending: {}, discussion: {} }, actions, identity,
    derived: { sortedWorks: [work], featured: [work], topics: [], filteredWorks: [work], attachedResources: [], stats: { works: 1 }, worksState: 'ready', resourcesState: 'empty', archivedState: 'empty' },
    paperMode: false, setPaperMode: noop, resolvedDesignStyle: {}, focusRefs: { mainRef, composeRef }, overlays: null, ui: {}, workRowCtx: rowCtx,
  };
  const ReaderRoot = { INK: ReaderInk, ROOM: ReaderRoom, BROAD: ReaderBroad }[layout] || ReaderInk;
  const ShowcaseRoot = resolveShowcaseLayoutRoot(SHOWCASE_LAYOUT[layout] || SHOWCASE_LAYOUT.HOME_RAIL);
  const scWork = { ...work, statement: 'Shape study', image: { kind: 'unavailable' }, resourceIds: [], series: '' };
  const model = { phone, verseId: 81, canShare: verseCap === true, verseName: 'Fixture gallery', wallTitle: 'Shapes', materialsLabel: 'Materials',
    section: surface === 'showcase-about' ? 'about' : 'wall', workId: surface === 'showcase-detail' ? '41' : null, activeWork: scWork,
    attachedResources: [], resources: [], works: [scWork], sortedWorks: [scWork], featured: scWork, seriesFacets: [], stats: { works: 1 },
    setup: { visible: false }, discussion: { available: false }, goSection: noop, backToWall: noop, openWork: noop,
    shareWork: actions.shareWork, shareWall: actions.shareArchive, artist: { displayName: 'Fixture artist' }, identity: {}, summary: { workCount: 1 } };
  const WorkView = surface === 'base-reader' ? BaseReaderView : ReaderView;
  const ScView = surface === 'base-showcase' ? BaseShowcaseWorkView : ShowcaseWorkView;
  return <AuthContext.Provider value={{ user: { id: 900001 } }}><VerseContext.Provider value={{ verseId: 81, emitIntent: noop }}><MemoryRouter>
    <label>Preserved draft<input aria-label="Preserved draft" defaultValue="keep this draft" /></label>
    {mounted && <>
      <Guard scope={scope} />
      {surface === 'row' && <div className="rd"><ReaderWorkRow work={work} ctx={rowCtx} /></div>}
      {surface === 'base-row' && <div className="rd"><BaseRow work={work} ctx={rowCtx} /></div>}
      {['reader-view', 'base-reader'].includes(surface) && <div className="rd"><WorkView work={work} onShare={actions.shareWork} onToggleSave={noop} phoneReading={phone} /></div>}
      {surface === 'reader-root' && <ReaderRoot {...props} />}
      {surface === 'curator' && <div className="rd"><ReaderCuratorCard identity={identity} capabilities={caps} actions={actions} stats={{}} /><ReaderCuratorPage identity={identity} capabilities={caps} actions={actions} stats={{}} /></div>}
      {['showcase-view', 'base-showcase'].includes(surface) && <div className="sw"><ScView work={scWork} onShare={actions.shareWork} phone={phone} /></div>}
      {['showcase-root', 'showcase-detail', 'showcase-about'].includes(surface) && <div className={`sw ${phone ? 'sw-phone' : ''}`}><ShowcaseRoot model={model} /></div>}
    </>}
  </MemoryRouter></VerseContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
