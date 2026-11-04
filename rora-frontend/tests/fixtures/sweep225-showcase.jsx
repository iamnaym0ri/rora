import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { resolveShowcaseLayoutRoot } from '../../src/blocks/features/showcase/presentation/showcaseLayoutRegistry.js';
import { SHOWCASE_LAYOUT } from '../../src/blocks/features/showcase/presentation/showcaseLayoutCatalog.js';
import ShowcasePhoneFrame from '../../src/blocks/features/showcase/presentation/ShowcasePhoneFrame.jsx';
import { dismissNativeTop, nativeDismissDepth } from '../../src/platform/backStack.js';
import '../../src/index.css';
import '../../src/main/main.css';
import '../../src/verse-showcase.css';
import '../../src/verse-showcase-promenade.css';
import '../../src/verse-showcase-cabinet.css';
import '../../src/verse-showcase-phone.css';

if (!import.meta.env.DEV) throw Error('Fixture is development only');
nativeSessionBoundary.reset(900001);
window.fixtureMutations = 0;
axios.get = async () => ({ data: { threads: Array.from({ length: 24 }, (_, i) => ({ id: `fixture-comment-${i}`, text: `Generated discussion line ${i}`, author: { displayName: 'Fixture member' }, replies: [] })), capabilities: { canComment: true, canReply: true }, cursor: null } });
for (const method of ['post', 'patch', 'delete', 'put']) axios[method] = async () => { window.fixtureMutations++; throw Error('Fixture forbids mutation'); };
const viewport = new EventTarget();
Object.assign(viewport, { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 });
Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
window.fixtureKeyboard = height => { viewport.height = height; viewport.dispatchEvent(new Event('resize')); };
window.fixtureBack = dismissNativeTop;
window.fixtureDepth = nativeDismissDepth;
const layout = new URLSearchParams(location.search).get('layout') || 'HOME_RAIL';
const layoutId = SHOWCASE_LAYOUT[layout];
const Root = resolveShowcaseLayoutRoot(layoutId);
const image = { kind: 'legacy_public', src: new URL('./sweep225-showcase.svg', location.href).href, width: 800, height: 600 };
const work = { id: 'sweep225-work', title: 'Circle study', statement: 'Benign generated shapes. '.repeat(30), visibility: 'public', image };
const noop = () => {};
function App() {
  const [mounted, setMounted] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [workId, setWorkId] = useState(work.id);
  window.fixtureUnmount = () => setMounted(false);
  window.fixtureRemoveImage = () => setUnavailable(true);
  window.fixtureReplaceWork = () => setWorkId('sweep225-other-work');
  const model = { phone: true, verseId: 999, verseName: 'Shape gallery', wallTitle: 'Shape gallery', materialsLabel: 'Materials',
    section: 'wall', seriesKey: 'all', workId, activeWork: { ...work, id: workId, ...(unavailable ? { image: { kind: 'unavailable' } } : {}) },
    attachedResources: [], resources: [], works: [work], sortedWorks: [work], seriesFacets: [], filteredWorks: [work],
    stats: { works: 1, series: 0, materials: 0 }, setup: { visible: false }, artist: { displayName: 'Fixture artist' },
    discussion: { available: true, verseId: 999, workId: 888, recipeKey: 'showcase_wall' },
    goSection: noop, backToWall: noop, selectSeries: noop, openCompose: noop, shareWall: noop };
  return <AuthContext.Provider value={{ user: { id: 900001 } }}><MemoryRouter>
    <button data-testid="outside" style={{ position: 'fixed', top: 0, right: 0, zIndex: 1000000 }}>Outside chrome</button>
    {mounted && <main className="sw sw-phone" style={{ position: 'fixed', inset: 0, height: '100%', transform: 'translateZ(0)', contain: 'paint', '--verse-safe-top': '24px' }}>
      <ShowcasePhoneFrame model={model} layoutId={layoutId} /><Root model={model} />
    </main>}
  </MemoryRouter></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<App />);
