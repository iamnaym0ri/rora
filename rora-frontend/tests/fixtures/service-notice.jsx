import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useNavigate } from 'react-router';
import ServiceNoticeHost from '../../src/platform/ServiceNoticeHost.jsx';
import { serviceNotices } from '../../src/api/serviceNoticeStore.js';
import useModalFocus from '../../src/main/mobile/useModalFocus.js';
import useBodyScrollLock from '../../src/main/mobile/useBodyScrollLock.js';
import { showFixture, recoverFixture } from './service-notice-controls.js';

function Successor({ close }) {
  const ref = useRef(null);
  useModalFocus({ active: true, containerRef: ref, onEscape: close });
  useBodyScrollLock(true);
  return <div><section role="dialog" aria-modal="true" aria-label="Fixture sheet" ref={ref}>
    <input aria-label="Fixture field" /><button onClick={close}>Close fixture sheet</button>
  </section></div>;
}
function Harness() {
  const navigate = useNavigate();
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    window.noticeTest = {
      show: showFixture, recover: recoverFixture,
      state: () => serviceNotices.getSnapshot(),
      navigate, interrupt: () => setSheet(true),
    };
    return () => { delete window.noticeTest; };
  }, [navigate]);
  return <>
    <button id="background">Background control</button>
    {sheet && <Successor close={() => setSheet(false)} />}
    <ServiceNoticeHost />
  </>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter><Harness /></MemoryRouter>);
