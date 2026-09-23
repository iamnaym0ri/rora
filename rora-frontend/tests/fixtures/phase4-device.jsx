import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import ProtectedVideo from '../../src/components/media/ProtectedVideo.jsx';
import MediaGridPicker from '../../src/main/composer/components/MediaGridPicker.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { setMediaActive } from '../../src/platform/mediaLifecycle.js';
import '../../src/mobile/mobileExperience.css';
function Harness() {
  const [names, setNames] = useState('');
  return <MemoryRouter>
    <ProtectedVideo src={`${import.meta.env.VITE_BACKEND_URL}/media/v1/o/fixture`} controls preload="metadata" />
    <button onClick={() => nativeSessionBoundary.reset('other')}>Change account</button>
    <button onClick={() => setMediaActive(false)}>Interrupt</button>
    <button onClick={() => setMediaActive(true)}>Foreground</button>
    <MediaGridPicker contentType="post" onAddFiles={files => setNames([...files].map(f => f.name).join(','))} />
    <output>{names}</output>
  </MemoryRouter>;
}
createRoot(document.getElementById('root')).render(<Harness />);
