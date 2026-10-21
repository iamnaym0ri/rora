import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import React, { useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import useCommentController from '../../src/components/discussion/useCommentController.js';
import ProfileVerseComments from '../../src/main/profileLibrary/ProfileVerseComments.jsx';
import { profileVerseCommentResource } from '../../src/main/profileLibrary/profileVerseCommentResource.js';
import { CommentsBody, CommentsComposer } from '../../src/main/feed/MainCommentsSheet.jsx';
import { commentResource } from '../../src/main/feed/commentModel.js';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/mobile/mobileExperience.css';

nativeSessionBoundary.reset(30);
window.calls = []; window.mode = 'hold';
let nextComment = 77;
window.fixtureRows = Array.from({ length: 6 }, (_, index) => ({ id: String(index + 1), verseId: 9999, userId: index === 0 ? 30 : 80 + index,
  displayName: `Fixture member ${index + 1}`, body: `Isolated comment ${index + 1}`, text: `Isolated comment ${index + 1}`,
  isAuthor: index === 0, canManage: index === 0, author: { displayName: `Fixture persona ${index + 1}` },
  createdAt: new Date(Date.now() - (index + 1) * 60000).toISOString() }));
axios.get = async (url, config) => {
  window.calls.push({ method: 'get', url, params: config?.params });
  if (window.mode === 'denied') throw { response: { status: 403, data: {} } };
  if (url.includes('/actions/')) throw { response: { status: 404, data: { code: 'operation_not_found' } } };
  return { data: { comments: window.fixtureRows, threads: window.fixtureRows, interactions: window.fixtureRows, capabilities: { canComment: !window.mutedUntil, canReply: !window.mutedUntil, ...(window.mutedUntil ? { mutedUntil: window.mutedUntil } : {}) },
    ...(window.mutedUntil ? { canComment: false, mutedUntil: window.mutedUntil } : {}) } };
};
axios.patch = async (url, body, config) => {
  window.calls.push({ method: 'patch', url, body, headers: config?.headers });
  if (window.mode === 'muted') throw { response: { status: 403, data: { code: 'comment_muted', details: { mutedUntil: '2027-01-01T12:00:00Z' } } } };
  const finish = () => {
    const id = url.split('/').pop();
    const row = window.fixtureRows.find(item => item.id === id);
    Object.assign(row, { body: body.body || body.text, text: body.body || body.text, editedAt: new Date().toISOString() });
    return { data: { comment: row } };
  };
  if (window.mode === 'success') return finish();
  if (window.mode === 'failure') throw { response: { status: 503, data: {} } };
  return new Promise((resolve, reject) => { window.finishEdit = () => resolve(finish()); window.failEdit = () => reject({ response: { status: 503, data: {} } }); });
};
axios.post = async (url, body, config) => {
  window.calls.push({ method: 'post', url, body, headers: config?.headers });
  if (window.mode === 'muted') throw { response: { status: 403, data: { code: 'comment_muted', details: { mutedUntil: '2027-01-01T12:00:00Z' } } } };
  if (url.endsWith('/bug-report')) return { status: 201, data: { reportId: 'isolated-bug' } };
  if (window.mode === 'failure') throw { response: { status: 503, data: {} } };
  const finish = () => {
    const row = { ...window.fixtureRows[0], id: String(nextComment++), text: body.text || body.body, body: body.text || body.body,
      parentId: body.parentId || body.parentCommentId, parentCommentId: body.parentId || body.parentCommentId };
    window.fixtureRows.push(row);
    return { status: 201, data: { comment: row, interaction: row } };
  };
  if (window.mode === 'success') return finish();
  return new Promise(resolve => { window.finishSend = () => resolve(finish()); });
};
function Fixture() {
  const kind = new URLSearchParams(location.search).get('kind') || 'profile';
  const packet = useMemo(() => ({ verse: { verseId: 9999, verseName: 'Fixture Verse', verseKey: 'self', recipeKey: kind === 'profile' ? undefined : kind }, content: { contentId: '9998' } }), [kind]);
  const resource = useMemo(() => kind === 'profile' ? profileVerseCommentResource({ verseId: 9999, name: 'Fixture Verse' }) : commentResource(packet), [kind, packet]);
  const model = useCommentController({ resource, accountId: 30, open: true, mainSurface: true });
  window.fixtureModel = model;
  return <main className="main-shell-root is-phone" style={{ height: '100dvh', overflowY: 'auto', padding: 12, background: '#000', color: '#fff' }}>
    <h2 style={{ fontSize: 18 }}>Isolated {kind} comments</h2>
    {kind === 'profile' ? <ProfileVerseComments model={model} resource={resource} packet={packet} open viewerUserId={30} />
      : <><CommentsBody {...{ model, resource, packet }} /><CommentsComposer {...{ model, resource }} /></>}
  </main>;
}
const user = { id: 30 };
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user }}><MainContext.Provider value={{ user }}><UserModerationProvider><Fixture /><AppNoticeHost /></UserModerationProvider></MainContext.Provider></AuthContext.Provider></BrowserRouter>);
