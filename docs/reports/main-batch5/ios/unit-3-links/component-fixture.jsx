// Physical component fixture only. Imports exact published client components;
// no API, recovery storage, upload manager or send action is mounted.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import AttachmentPicker from 'b5/AttachmentPicker';
import { reorderAttachments } from 'b5/reorderAttachments';

const mount = document.createElement('div');
mount.id = 'b5-component-fixture';
mount.style.cssText = 'position:fixed;inset:0;z-index:2147482000;background:#000;color:white;padding:110px 16px 50px;box-sizing:border-box';
document.body.appendChild(mount);
const root = createRoot(mount);
const colors = ['#893f54', '#346a53', '#3a517e', '#89753e'];
const image = color => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${color}"/><circle cx="150" cy="150" r="80" fill="white"/></svg>`)}`;
const inputs = colors.map((color, i) => ({ id: `fixture-${i+1}`, name: `fixture-${i+1}.svg`, type: 'image/svg+xml', previewUrl: image(color) }));
inputs.splice(2, 0, { id: 'fixture-video', name: 'fixture.mp4', type: 'video/mp4', previewUrl: window.__b5VideoURL });
const events = [];
const record = event => events.push({ type: event.type, trusted: event.isTrusted, at: performance.now() });
for (const name of ['touchstart', 'touchmove', 'touchend', 'click']) mount.addEventListener(name, record, true);
function Fixture() {
  const [files, setFiles] = useState(inputs);
  window.__b5Components.result = () => ({ order: files.map(file => file.id), events,
    rects: [...mount.querySelectorAll('[data-attachment-id]')].map(node => ({ id: node.dataset.attachmentId, ...node.getBoundingClientRect().toJSON() })),
    filenamesVisible: [...mount.querySelectorAll('.main-chat-compose-file-name')].length });
  return <section className="main-shell-root is-phone" style={{ background: '#000', height: '100%', overflow: 'hidden' }}>
    <p>Isolated published attachment component · five previews</p>
    <div style={{ marginTop: 100 }}><AttachmentPicker files={files} onRemove={() => {}} onReorder={(from, to) => setFiles(old => reorderAttachments(old, from, to))} /></div>
    <p id="b5-order">{files.map(file => file.id).join(' → ')}</p>
    <p>No upload, send, journal or account state in this fixture.</p>
  </section>;
}
window.__b5Components = { destroy() { root.unmount(); mount.remove(); delete window.__b5Components; } };
root.render(<Fixture />);
