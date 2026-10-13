import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { MemoryRouter } from 'react-router';
import MainInboxOverlay from '../../../src/main/components/MainInboxOverlay.jsx';
import ProfileVerseLibrary from '../../../src/main/profileLibrary/ProfileVerseLibrary.jsx';
import { MainContext } from '../../../src/main/MainContext.jsx';
let root, host, existing;
export function unmount() { root?.unmount(); root = null; host?.remove(); host = null; }
export function cleanup() { unmount(); existing?.remove(); existing = null; }
function start() {
  cleanup();
  host = document.createElement('div'); document.body.append(host);
  root = createRoot(host);
  return document.querySelector('.main-shell-root');
}
export function mountInbox(mobileMode = true) {
  const shell = start();
  existing = document.createElement('div'); existing.id = 'review-existing-inert'; existing.inert = true; shell.append(existing);
  function Fixture() {
    const [open, setOpen] = useState(false);
    window.__reviewInbox = { setOpen };
    return createPortal(<>
      <button id="review-inbox-opener" onClick={() => setOpen(true)}>Fixture Inbox</button>
      <MainInboxOverlay open={open} mobileMode={mobileMode} filter="all" events={[]} unreadCount={0} onClose={() => setOpen(false)} />
    </>, shell);
  }
  root.render(<Fixture />);
}
export function mountSaved(packet) {
  const shell = start();
  const item = { id: 'review-bookmark', contentId: 'reader-1', contentType: 'reader_work',
    savedAt: '2026-10-13T08:00:00Z', sourceVerseKey: 'verse:20', titleSnapshot: 'Saved Reader work', mediaSnapshot: packet ? { packet } : null,
    navTarget: { kind:'reader_work',verseId:20,workId:'reader-1',params:{recipeKey:'reader',verseId:20,postId:'reader-1',slug:'verse-20'} } };
  root.render(createPortal(<div id="review-saved" style={{ position:'fixed',inset:0,zIndex:9999,overflow:'auto',background:'white' }}>
    <MemoryRouter><MainContext.Provider value={{ openProfileByUsername() {}, openProfileForUser() {} }}>
      <ProfileVerseLibrary mode="saved" savedItems={[item]} owner={{userId:1001}} viewer={{id:1001}} />
    </MainContext.Provider></MemoryRouter>
  </div>, shell));
}
