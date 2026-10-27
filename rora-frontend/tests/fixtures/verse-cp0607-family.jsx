// Dev-only. The real panel/components over in-memory transport and synthetic account 999071.
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from '@capacitor/app';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import { resolveVerseActor } from '../../src/commands/verseAuthority.js';
import { accepted } from '../../src/commands/commandResult.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryReady, recoveryStore } from '../../src/platform/browserRecovery.js';
import { dismissNativeTop } from '../../src/platform/backStack.js';
import useKeyboardInset from '../../src/main/mobile/useKeyboardInset.js';
import useVerseFieldReveal from '../../src/platform/useVerseFieldReveal.js';
import useRecipePanelReturn from '../../src/commands/useRecipePanelReturn.js';
import Panel from '../../src/blocks/features/commandPanelBlock.jsx';
import axios from '../../src/axios.jsx';
import payloads from './verse-cp0607-payloads.json';
import { readerPresentationStyle } from '../../src/blocks/features/reader/readerPresentationTokens.js';
import { channelHubCommandStyle } from '../../src/blocks/features/channel-hub/presentation/channelHubCommandStyle.js';
import { showcaseCommandStyle } from '../../src/blocks/features/showcase/presentation/showcaseCommandStyle.js';
import '../../src/mobile/mobileExperience.css';
import '../../src/verse.css';
import '../../src/verse-channel-hub.css';
import '../../src/verse-reader.css';
import '../../src/verse-reader-phone.css';
import './verse-cp02-prototype.css';

const q = new URLSearchParams(location.search), recipe = q.get('recipe') || 'reader', tier = q.get('tier') || 'owner', variant = q.get('variant') || 'normal', account = 999071;
// Browser-only text stress. This does not change any physical device setting.
document.documentElement.style.fontSize = `${Number(q.get('scale') || 100)}%`;
const wires = import.meta.glob('../../../shared/contracts/verseCommandPanel/v1/fixtures/*.json', { eager: true, import: 'default' });
const wire = name => structuredClone(Object.entries(wires).find(([path]) => path.endsWith(`/${name}.json`))[1]);
const compiled = payloads[recipe], manifest = compiled.manifest;
const setupSteps = manifest.recipe.firstRunTasks.map((step, index) => ({ ...step, label: `Current: ${step.label}`, done: index < 2 ? true : index === 2 ? null : false, basis: 'observed' }));
if (variant === 'no-command') setupSteps[0].commandId = null;
const recipeState = { setup_tasks: setupSteps.slice(0, 2).map(step => ({ task_key: step.key, completed_at: '2026-10-26T12:00:00Z' })), setup_progress: setupSteps,
  setup_summary: { total: setupSteps.length, done: 2, unknown: 1, remaining: setupSteps.length - 3, steps: setupSteps },
  access_requests: [], channel_grants: [], channel_grants_available: true };
const data = { commentsMembersOnly: false, rooms: [{ id: 10, name: 'Reading room', topic: 'A place for discussion', channels: [{ id: 20, name: 'general', slug: 'general', topic: 'Welcome', kind: 'text', read_policy: 'members', write_policy: 'members', posting_mode: 'free' }] }] };
const proof = window.__CP0607_FIXTURE__ = { requests: [], data, recipeState, contract: 'S2-27', account, operations: () => recoveryStore.entries(account, 'command:') };
axios.defaults.adapter = async config => {
  const url = config.url, method = config.method, body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  proof.requests.push({ url, method, body, params: config.params });
  const ok = data => ({ status: 200, data, config }), fail = (status, data) => { throw Object.assign(new Error('Fixture refusal'), { response: { status, data } }); };
  if (!/^\/(verses\/71\/|rora\/main\/verses\/71\/)/.test(url)) throw new Error('Nonfixture route blocked');
  if (url.endsWith('/operational-telemetry/command-results')) return ok({ accepted: true });
  if (url.endsWith('/operational-telemetry')) {
    if (variant === 'denied') fail(403, {});
    if (variant === 'unavailable') fail(503, {});
    const telemetry = wire(`insights.${recipe === 'showcase_wall' ? 'showcase' : recipe === 'channel_hub' ? 'channel-hub' : 'reader'}`).body.telemetry;
    if (config.params?.scope === 'diagnostics') telemetry.health = { version: 1, current: [], history: [], summary: wire(`health.summary.${variant === 'fine' ? 'fine' : variant === 'outage' ? 'outage' : 'stale'}`).body.summary };
    return ok({ telemetry });
  }
  if (url.endsWith('/admin/audit')) {
    if (variant === 'unavailable') fail(503, {});
    return ok({ audit: { available: true, entries: variant === 'empty' ? [] : [
      { id: 1, summary: 'Updated the Verse description', createdAt: '2026-10-26T12:00:00Z', activity: { kind: 'authored', action: 'owner.config.patched', actor: { kind: 'person', userId: account }, target: { type: 'verse', id: 71 }, at: '2026-10-26T12:00:00Z' } },
      { id: 2, summary: 'Recipe configuration checked', activity: { kind: 'system', actor: { kind: 'system' }, action: 'owner.recipe.drift.detected', target: { type: 'verse', id: 71 }, at: '2026-10-26T12:00:01Z' } },
    ] } });
  }
  if (url.endsWith('/engagement-settings')) {
    if (method === 'patch') { if (variant === 'refused') fail(403, {}); if (variant === 'not-applied') throw new Error('Lost before apply'); data.commentsMembersOnly = body.commentsMembersOnly; if (variant === 'lost') throw new Error('Lost response'); }
    return ok({ commentsMembersOnly: data.commentsMembersOnly });
  }
  if (url.endsWith('/recipeState')) return ok({ recipe_state: recipeState });
  if (url.endsWith('/moderation/reports')) return ok({ reports: [] });
  if (url.endsWith('/members')) return ok({ members: [] });
  if (url.endsWith('/resources')) return ok({ resources: [], pendingMine: [], pendingMineState: 'ok', viewer: { canManage: tier === 'owner' } });
  if (url.endsWith('/lifecycle')) return ok({ state: 'active', canArchive: true });
  const channel = url.match(/\/channels\/(\d+)$/), room = url.match(/\/rooms\/(\d+)$/);
  if (room || channel || url.endsWith('/rooms') || url.endsWith('/channels')) {
    if (method !== 'get' && variant === 'refused') fail(403, { error: 'No longer allowed' });
    if (room) { const item = data.rooms.find(item => item.id === Number(room[1])); if (method === 'patch') Object.assign(item, body); if (method === 'delete') data.rooms = data.rooms.filter(row => row !== item); return ok({ room: item }); }
    if (channel) { const item = data.rooms.flatMap(row => row.channels).find(item => item.id === Number(channel[1])); if (method === 'patch') Object.assign(item, body); if (method === 'delete') data.rooms.forEach(row => { row.channels = row.channels.filter(value => value !== item); }); return ok({ channel: item }); }
    if (method === 'post' && url.endsWith('/rooms')) { const room = { id: 12, ...body, channels: [] }; data.rooms.push(room); return ok({ room }); }
    if (method === 'post') { const channel = { id: 22, ...body }; data.rooms[0].channels.push(channel); return ok({ channel }); }
    return ok({ rooms: data.rooms });
  }
  return ok({});
};

function Fixture() {
  const [revision, setRevision] = useState(0), [payload, setPayload] = useState({ initialSection: q.get('page') || 'overview' }), [runtimeTask, setRuntimeTask] = useState(null);
  const frame = useRef(null), back = useRef(null);
  useKeyboardInset({ targetRef: frame }); useVerseFieldReveal(frame, true);
  const emitIntent = async intent => {
    proof.requests.push({ intent: intent.type, payload: intent.payload });
    if (intent.type === 'OPEN_COMMAND_PANEL') { if (intent.onPanelNavigate) intent.onPanelNavigate(intent.payload); else { setRuntimeTask(null); setPayload(intent.payload || {}); } }
    if (['READER_RUNTIME_ACTION', 'SHOWCASE_RUNTIME_ACTION'].includes(intent.type)) { setRuntimeTask(intent.payload.action); rememberPanel(intent.payload, intent.payload.action); }
    return accepted({ ownsOverlay: true, message: null });
  };
  const refreshRecipeState = async () => { const fresh=(await axios.get('/verses/71/recipeState')).data.recipe_state; setRevision(value => value + 1); return fresh; };
  const { panelOrigin, rememberPanel, returnToPanel } = useRecipePanelReturn({ verseId: 71, emitIntent, refreshRecipeState, editorOpen: ['new-work','edit-profile','edit-curator','edit-statement'].includes(runtimeTask) });
  useEffect(() => { const handle = App.addListener('backButton', () => { if (!dismissNativeTop()) back.current?.(); }); return () => { void handle.then(value => value.remove()); }; }, []);
  const ownerUserId = tier === 'owner' ? account : 7;
  const customRoles = tier === 'noAnalytics' ? [{ id: 'helper', label: 'Helper', capabilities: ['verse.members.view', 'verse.members.moderate'] }] : [];
  const membership = tier === 'visitor' ? null : { status: 'active', role: tier === 'mod' ? 'mod' : 'member', metadata: customRoles.length ? { custom_role: 'helper' } : {} };
  const actor = resolveVerseActor({ viewerUserId: account, ownerUserId, membership, customRoles });
  const rawPayload = { ...compiled, verse: { name: variant === 'long' ? 'The extraordinarily long community name for very careful readers and makers' : 'Fixture community', owner_user_id: ownerUserId, governance: { roles: customRoles }, members: [{ id: account, display_name: 'Alexandria Montgomery-Winterbourne' }] } };
  const state = tier === 'owner' ? variant === 'old' ? { ...recipeState, setup_summary: null } : recipeState : { ...recipeState, setup_summary: null, setup_progress: [] };
  return <AuthContext.Provider value={{ user: { id: account } }}><VerseContext.Provider value={{ verseId: 71, userId: account, verseName: rawPayload.verse.name, verseRuntime: { userId: account }, verseActor: actor, currentUserRole: actor.role, ownerUserId,
    userSubAccount: { user_id: account, membership }, rawPayload, verseManifest: manifest, recipeState: state, verseRooms: data.rooms, routeState: {}, refreshRecipeState,
    refreshVerseRooms: async () => { data.rooms=(await axios.get('/verses/71/rooms')).data.rooms; proof.requests.push({ freshRooms: structuredClone(data.rooms) }); setRevision(value=>value+1); }, emitIntent }}>
    <div className="cp-review-controls"><details><summary>CP-06/07 isolated fixture</summary>{['overview','insights','diagnostics','logs','setup','about','recipe'].map(page => <a key={page} style={{display:'inline-block',padding:12}} href={`?recipe=${recipe}&page=${page}`}>{page} </a>)}
      {Object.entries({ 'Reader overview':'recipe=reader', 'Hub controls':'recipe=channel_hub&page=recipe', 'Showcase controls':'recipe=showcase_wall&page=recipe', 'Visitor About':'tier=visitor&page=about', 'Comments not applied':'variant=not-applied', 'Setup no command':'page=setup&variant=no-command', 'About 200%':'page=about&variant=long&scale=200', 'Hub 130%':'recipe=channel_hub&page=recipe&scale=130', 'Resources carry':'family=cp05', 'Stored draft carry':'family=cp05&variant=stored-no-file', 'Admission states':'family=cp05&variant=admission-states' }).map(([label,params]) => <a key={label} style={{display:'inline-block',padding:12}} href={`?reset=1&${params}`}>{label}</a>)}
    </details></div>
    <main ref={frame} className="cp-prototype rora-verse-runtime" data-verse-phone="true" data-recipe={recipe === 'channel_hub' ? 'hub' : recipe === 'showcase_wall' ? 'showcase' : 'reader'} style={{ fontSize: `${Number(q.get('scale') || 100) * .16}px` }}>
      {runtimeTask ? <div className="cp-prototype-body"><h2>{runtimeTask}</h2><p>This fixture exercises the panel origin only. Recipe writes are not mocked here.</p><button onClick={() => { setRuntimeTask(null); if (!['new-work','edit-profile','edit-curator','edit-statement'].includes(runtimeTask)) returnToPanel(); }}>Back to panel</button><span data-origin={Boolean(panelOrigin)} /></div>
        : <div className="rd rd-command-page" style={{ minHeight: 0, height: '100%', ...(recipe === 'reader' ? readerPresentationStyle() : recipe === 'channel_hub' ? channelHubCommandStyle() : showcaseCommandStyle()) }}><Panel key={JSON.stringify(payload)} phonePage payload={payload} commandBackRef={back} /></div>}
    </main>
  </VerseContext.Provider></AuthContext.Provider>;
}
void recoveryReady.then(() => { nativeSessionBoundary.reset(account, { reason: 'session_start' });
  if (q.get('reset') === '1') recoveryStore.clearAccount(account);
  history.replaceState(history.state, '', `/verse/71${location.search}`);
  createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /></BrowserRouter>);
});
