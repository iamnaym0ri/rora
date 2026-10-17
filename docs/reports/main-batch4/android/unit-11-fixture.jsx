import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { AuthContext } from '../../../src/authContext.js';
import { MainContext } from '../../../src/main/MainContext.jsx';
import LookIntoWorkDiscussion from '../../../src/main/messages/components/LookIntoWorkDiscussion.jsx';
import { nativeSessionBoundary } from '../../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../../src/platform/browserRecovery.js';
import axios from '../../../src/axios.jsx';
import '../../../src/index.css';
import '../../../src/App.css';
import '../../../src/theme/theme.css';
import '../../../src/main/main.css';
import '../../../src/main/feed/feedBatch.css';

nativeSessionBoundary.reset(90001, { reason: 'session_start' });
const state = window.__work = { rows: [], requests: [], committed: {}, caps: { canComment: true, canReply: true },
  journal: () => recoveryStore.entries(90001, ''), store: recoveryStore, boundary: nativeSessionBoundary };
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const path = new URL(config.url, location.origin).pathname;
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const operationId = config.headers?.get?.('Idempotency-Key');
  state.requests.push({ path, method: config.method, body, params: config.params, operationId });
  let data, status = 200;
  const copy = value => JSON.parse(JSON.stringify(value));
  if (config.method === 'get' && /\/works\/\d+$/.test(path)) data = { work: { id: path.split('/').at(-1), title: 'Fixture work', body: 'Reader text preview', statement: 'Showcase information' } };
  else if (config.method === 'get' && /discussion$/.test(path)) {
    data = { threads: state.rows.filter(row => !row.parentId).map(root => ({ ...copy(root), replies: copy(state.rows.filter(row => row.parentId === root.id)) })), capabilities: copy(state.caps), nextCursor: state.cursor || null };
    if (config.params?.cursor && state.rootPages?.[config.params.cursor]) data = copy(state.rootPages[config.params.cursor]);
    if (state.holdRead) { state.holdRead = false; await new Promise(resolve => { state.releaseRead = resolve; }); }
    if (state.failure) { status = state.failure; data = { code: state.failure === 503 ? 'service_unavailable' : 'forbidden' }; }
  } else if (config.method === 'get' && /\/replies$/.test(path)) {
    data = copy(state.replyPages?.[config.params?.cursor]);
    if (state.holdReply) { state.holdReply = false; await new Promise(resolve => { state.releaseReply = resolve; }); }
    if (state.replyFailure) { status = state.replyFailure; data = { code: 'service_unavailable' }; }
  } else if (/\/actions\/main_comment\//.test(path)) {
    const id = path.split('/').at(-1);
    if (state.committed[id]) data = { state: 'committed', committed: true, result: state.committed[id] };
    else { status = 404; data = { code: 'operation_not_found' }; }
  } else if (config.method === 'patch') {
    const id = path.split('/').at(-1), row = state.rows.find(item => item.id === id), mode = state.patchMode;
    if (!row) throw Error('Fixture edit target missing');
    if (mode === 'hold') await new Promise(resolve => { state.releasePatch = resolve; });
    if (mode === 'unknown') throw Object.assign(Error('Fixture unknown edit'), { config, code: 'ERR_NETWORK' });
    if (mode === 'denied') { status = 403; data = { code: 'forbidden' }; }
    else { Object.assign(row, { text: body.text, editedAt: new Date().toISOString() }); data = { comment: copy(row) }; }
  } else if (config.method === 'post' && /discussion$/.test(path)) {
    const row = { id: String(1000 + state.requests.length), text: body.text, parentId: body.parentId || null,
      author: { subaccountId: 315, displayName: 'Verse persona' }, canManage: true, createdAt: new Date().toISOString() };
    if (state.postMode === 'hold') await new Promise(resolve => { state.releasePost = resolve; });
    state.rows.push(row); data = { comment: copy(row) };
    state.committed[operationId] = { interaction: { ...row, postId: path.split('/').at(-2) } };
    if (state.postMode === 'lost') throw Object.assign(Error('Fixture lost create receipt'), { config, code: 'ERR_NETWORK' });
  } else if (config.method === 'delete' && /discussion\/\d+$/.test(path)) {
    const id = path.split('/').at(-1); state.rows = state.rows.filter(row => row.id !== id && row.parentId !== id); data = { commentId: id, deleted: true };
  } else throw Error(`Unexpected isolated API ${config.method} ${path}`);
  const response = { config, status, data, headers: {} };
  if (status >= 400) throw Object.assign(Error('Fixture refused'), { config, response });
  return response;
};
function Fixture() {
  const readerRef = useRef(null);
  const [target, setTarget] = useState(null), [open, setOpen] = useState(false), [slot, setSlot] = useState(null), [child, setChild] = useState(false);
  const user = { id: 90001, username: 'fixture-main' };
  state.open = (recipe = 'reader', workId = '101') => { setTarget({ surfaceKind: 'work_discussion', recipeKey: recipe, verseKey: recipe,
    verseId: 920, workId, threadId: `work:${workId}`, title: 'Fixture work', selfSubaccountId: 315 }); setOpen(true); };
  state.close = () => setOpen(false); state.child = () => setChild(true); state.remove = () => setTarget(null);
  state.refresh = () => readerRef.current?.refresh(target);
  return <MemoryRouter><AuthContext.Provider value={{ user }}><MainContext.Provider value={{ user }}>
    <main className="main-shell-root is-phone" style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: '#090909', color: '#eee' }}>
      <button onClick={() => setOpen(false)}>Back to conversations</button><button onClick={() => setChild(true)}>Child overlay</button>
      <div className="main-chat-body" style={{ flex: 1, minHeight: 0, overflow: 'auto' }} hidden={!open}>
        {target ? <LookIntoWorkDiscussion {...{ target, open, readerRef }} accountId={user.id} isPhone composerTarget={slot} onSnapshot={(target, snapshot) => { state.snapshot = { target, snapshot }; }} /> : null}
      </div><div className="main-look-work-compose" ref={setSlot} />
      {child ? <div role="dialog"><button onClick={() => setChild(false)}>Close child</button></div> : null}
    </main>
  </MainContext.Provider></AuthContext.Provider></MemoryRouter>;
}
createRoot(document.getElementById('root')).render(<Fixture />);
