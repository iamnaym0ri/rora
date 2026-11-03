import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import axios from '../../src/axios.jsx';
import { MobileBottomSheet } from '../../src/main/mobile/MobileOverlayPrimitives.jsx';
import MainSurfaceModal from '../../src/main/components/MainSurfaceModal.jsx';
import GifPickerModal from '../../src/main/messages/components/GifPickerModal.jsx';
import AestheticBottomSheet from '../../src/verses/aestheticPhone/AestheticBottomSheet.jsx';
import '../../src/index.css';
import '../../src/mobile/mobileExperience.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/verse-reader-phone.css';
import '../../src/verse-showcase-phone.css';
import '../../src/blocks/features/channel-hub/presentation/channelHubPhone.css';
import '../../src/verses/aestheticPhone/verse-aesthetic-phone.css';

if (!import.meta.env.DEV) throw new Error('Fixture is development only');
document.documentElement.dataset.roraTheme = 'dark';
const viewport = new EventTarget();
Object.assign(viewport, { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 });
Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
window.fixtureKeyboard = (height, top = 0, scale = 1) => {
  Object.assign(viewport, { height, offsetTop: top, scale });
  viewport.dispatchEvent(new Event('resize'));
};
window.fixtureRequests = [];
window.fixturePending = [];
const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#34785b"/></svg>')}`;
axios.get = async (url, options) => {
  if (!url.startsWith('/rora/main/gifs/')) throw Error('Unexpected fixture request');
  const query = options?.params?.q || 'trending';
  window.fixtureRequests.push({ url, query });
  if (query === 'slow') await new Promise(resolve => window.fixturePending.push(resolve));
  if (query === 'fail') throw Object.assign(new Error('Fixture unavailable'), { response: { status: 503 } });
  return { data: { results: Array.from({ length: 24 }, (_, i) => ({ id: `${query}-${i}`, title: `${query} rectangle ${i}`, url: image, previewUrl: image, width: 160, height: 100 })) } };
};
axios.post = async () => { throw Error('Fixture forbids mutation'); };

const mode = new URLSearchParams(location.search).get('surface') || 'main';
const roots = { main: 'main-shell-root is-phone', gif: 'main-shell-root is-phone', modal: 'main-shell-root is-phone', reader: 'rd-reader-phone', showcase: 'sw sw-phone', hub: 'ch-phone', aesthetic: 'rora-verse-runtime is-phone' };
function App() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const gif = ['gif', 'hub'].includes(mode);
  window.fixtureUnmount = () => setOpen(false);
  return <main className={roots[mode]} data-archetype={mode === 'aesthetic' ? 'aesthetic' : undefined} style={{ position: 'fixed', inset: 0, height: '100%', background: '#141a22', color: '#eee', '--panel': '#222a35', '--tx': '#eee', '--rd-panel': '#272326', '--rd-tx': '#eee', '--sbw-panel': '#242735', '--sbw-text': '#eee', '--av-safe-bottom': '0px', '--av-safe-top': '0px', '--av-z-modal': 100 }}>
    <div data-testid="background" style={{ height: 400, padding: 20 }}>Background stays still</div>
    <button onClick={() => setOpen(true)}>Open fixture</button>
    {gif ? <GifPickerModal open={open} enabled onClose={() => setOpen(false)} sheet={mode === 'hub'} onSelect={value => { window.fixtureSelection = value; }} /> : mode === 'modal' ?
      <MainSurfaceModal open={open} title="Fixture editor" onClose={() => setOpen(false)}>
        {Array.from({ length: 16 }, (_, i) => <p key={i}>Synthetic editor row {i}</p>)}
        <textarea aria-label="Editor" style={{ width: '100%', minHeight: 48 }} />
      </MainSurfaceModal> : mode === 'aesthetic' ?
      <AestheticBottomSheet open={open} ariaLabel="Fixture discussion" onClose={() => setOpen(false)} header={<button onClick={() => setOpen(false)}>Close</button>}
        footer={<textarea aria-label="Comment" style={{ minHeight: 48, flexShrink: 0 }} />}>
        {Array.from({ length: 24 }, (_, i) => <p key={i} style={{ minHeight: 40, flexShrink: 0 }}>Synthetic discussion row {i}</p>)}
      </AestheticBottomSheet> :
      <MobileBottomSheet open={open} title="Fixture discussion" onClose={() => setOpen(false)}
        containViewport expandable expanded={expanded} onExpandedChange={setExpanded} resizeWithHandle
        className={mode === 'reader' ? 'rd-discussion-sheet' : mode === 'showcase' ? 'sw-disc-sheet' : 'main-comments-sheet'}
        footer={<form onSubmit={e => e.preventDefault()} style={{ display: 'flex', gap: 8 }}><textarea aria-label="Comment" style={{ minHeight: 48, flex: 1, minWidth: 0 }} /><button type="submit" style={{ minHeight: 48 }}>Send</button></form>}>
        {Array.from({ length: 24 }, (_, i) => <p key={i} style={{ minHeight: 40 }}>Synthetic discussion row {i}</p>)}
      </MobileBottomSheet>}
  </main>;
}
createRoot(document.getElementById('root')).render(<App />);
