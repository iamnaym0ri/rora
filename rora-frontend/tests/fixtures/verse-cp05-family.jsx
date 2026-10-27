import { BrowserRouter } from 'react-router';
import React, { useRef, useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@capacitor/app';
import { dismissNativeTop, nativeBackGoesBack } from '../../src/platform/backStack.js';
import useKeyboardInset from '../../src/main/mobile/useKeyboardInset.js';
import useVerseFieldReveal from '../../src/platform/useVerseFieldReveal.js';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryReady, recoveryStore } from '../../src/platform/browserRecovery.js';
import { CommandPageGuard } from '../../src/commands/pages/commandPageGuard.js';
import { resolveVerseActor } from '../../src/commands/verseAuthority.js';
import Resources from '../../src/blocks/features/commandPanelResourcesSection.jsx';
import BeforeResources from '../../src/blocks/features/commandPanelResourcesSection.jsx?cp05Before';
import Appearance from '../../src/blocks/features/commandPanelDesignSection.jsx';
import { CommandPanelVerseLifecycleControl, CommandPanelAudienceHomeSection } from '../../src/blocks/features/commandPanelAudienceSections.jsx';
import { CommandPanelServicesForSection } from '../../src/blocks/features/commandPanelServices.jsx';
import ConfirmDestructiveDialog from '../../src/commands/ConfirmDestructiveDialog.jsx';
import axios from '../../src/axios.jsx';
import '../../src/verse-channel-hub.css';
import './verse-cp02-prototype.css';

const files = import.meta.glob('../../../shared/contracts/verseCommandPanel/v1/fixtures/*.json', { eager: true, import: 'default' });
const wire = name => structuredClone(files[Object.keys(files).find(path => path.endsWith(`/${name}.json`))]);
const q = new URLSearchParams(location.search), account = 999072, tier = q.get('tier') || 'owner', variant = q.get('variant') || 'normal';
const recipe = q.get('recipe') || 'reader';
const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="300"><rect width="500" height="300" fill="#497077"/><circle cx="120" cy="120" r="70" fill="#e2c995"/><path d="M0 300L280 100L500 300" fill="#263d4a"/></svg>');
const template = wire('resources.create.text.confirmed').body.resource;
const data = { resources: Array.from({ length: variant === 'empty' ? 0 : 65 }, (_, i) => ({ ...template, id: String(i + 1), title: i === 60 ? 'Beyond fifty' : `Field guide ${i + 1}`, description: i === 61 ? 'buried search phrase' : 'A useful reference for this community.', resourceType: 'text', visibility: 'members', status: i === 3 ? 'archived' : 'active', managedBy: null })), links: {}, pending: [], archived: [], imported: false,
  visuals: { ...wire('design.visuals.read.live').body, showcase: { heroImageUrl: image, backgroundImageUrl: image, browseAnimationUrl: image, heroImagePosition: '50.0% 50.0%', backgroundImagePosition: '50.0% 50.0%' } }, services: wire('services.list.showcase').body.services };
if (variant === 'long') data.resources[0].title = 'Alexandria Montgomery-Winterbourne — extensive field notes from the community archive and workshop';
if (variant === 'narrow') data.resources[0].visibility='public';
if (variant === 'sweep-assets') {
 Object.assign(data.resources[0],{title:'Local fixture link',resourceType:'link',url:location.origin+'/fixture-art/I-1600x900.svg'});
 Object.assign(data.resources[1],{title:'Local fixture file',resourceType:'image',url:image});
 Object.assign(data.resources[2],{title:'Managed fixture hero',resourceType:'image',managedBy:'design'});
}
if (variant === 'pending') { data.pending = wire('resources.list.pending-mine').body.pendingMine; data.visuals.pending = wire('design.visuals.read.checking').body.pending; }
if (variant === 'admission-states') data.pending = ['not_queued','queued','decided','withdrawn',null].map((state,index) => ({id:`admission-${index}`,title:`Upload ${index+1}`, ...(state ? { admission:{state} } : {}) }));
if (variant === 'refused') data.visuals.pending = wire('design.visuals.read.refused').body.pending;
if (variant === 'image-awaiting-review') data.visuals.pending = { hero: { admission: { state: 'awaiting_review' } } };
if (variant === 'image-empty') data.visuals = { showcase: {}, pending: {} };
data.services.available = data.services.available.map(item => ({ ...item, ownerManaged: true, summary: 'Helps staff review concerns.', classLabels: [] }));
const proof = window.__CP05_FIXTURE__ = { data, requests: [], events: [], operations: () => recoveryStore.entries(account, 'command:') };
const operationResults = new Map(); let lostOnce = false, visualReads = 0;
const packResources=[0,1].map(i=>({...template,id:`pack-${i}`,title:`Imported reference ${i+1}`,status:'active',resourceType:'text',visibility:'members'}));
if (variant === 'stored-no-file') { const resource = wire('resources.operation.not-queued').body.operation.resource; data.resources.unshift(resource); operationResults.set('fixture-stored', resource); }
if (variant === 'unknown-verse-restore') data.archived = [{ verse_id: 71, name: 'Fixture community', status: 'archived' }];
window.addEventListener('rora:resource-changed', event => proof.events.push(event.detail));
const manager = ['owner','mod','resourceManager'].includes(tier);
axios.defaults.adapter = async config => {
  const method = config.method, url = config.url;
  const raw = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const body = raw instanceof FormData ? Object.fromEntries([...raw.entries()].map(([key,value]) => [key,value instanceof File ? { name: value.name, type: value.type, size: value.size } : value])) : raw || {};
  const operationId = config.headers?.get?.('Idempotency-Key');
  const request={ method, url, body, params: config.params, operationId };proof.requests.push(request);
  const lost = () => { lostOnce = true; throw new Error('Synthetic lost reply'); };
  const ok = (body, status = 200) => { request.response=structuredClone(body);return { data: structuredClone(body), status, config }; };
  const fail = (status, body) => { throw Object.assign(new Error('Synthetic refusal'), { response: { status, data: body } }); };
  const reply = name => { const value = wire(name); if(value.status >= 400) fail(value.status, value.body); return ok(value.body, value.status); };
  if (!url.startsWith('/verses/') && url !== '/rora/main/verses/leave') throw new Error('Nonfixture route refused');
  if (tier === 'visitor' || variant === 'denied') fail(403, { code: 'FORBIDDEN' });
  if (variant === 'unavailable') fail(503, { code: 'NOT_AVAILABLE' });
  if (variant === 'lost' && method !== 'get') throw new Error('Synthetic lost reply');
  if (url.endsWith('/resource-packs')) return ok({ packs: variant === 'withheld' ? [] : [{ slug: 'guide', title: 'Community reference kit', description: 'Useful starting notes.', itemCount: 2, compatible: true }], withheldIncompatible: 2 });
  if (url.includes('/resource-packs/')) {
    if (method === 'post') {
      if(data.imported)return ok({ok:true,alreadyImported:true,createdResources:[],createdLinks:[],changedScopes:[]});
      data.imported = true; data.resources.unshift(...structuredClone(packResources));
      const links=body.mode==='library_only'?[]:packResources.map((r,i)=>({id:`pack-link-${i}`,resourceId:r.id,scopeType:'verse',scopeId:null}));
      for(const r of packResources)data.links[r.id]=links.filter(l=>l.resourceId===r.id);
      return ok({ ok: true, createdResources: packResources, createdLinks: links, changedScopes: [{ scopeType: 'verse', scopeId: null }] });
    }
    return ok({ mode:config.params?.mode||'default', pack: { slug:'guide',version:'1',itemCount:2,title: 'Community reference kit',compatible:true }, items:packResources.map(r=>({...r,key:r.id,resolvedPlacements:config.params?.mode==='library_only'?[]:[{scopeType:'verse'}],unresolvedPlacements:[]})), canImport: !data.imported, alreadyImported: data.imported, compatible: true, summary: { resourceCount: 2 }, warnings: [] });
  }
  if (url === '/verses/archived') return ok({ ok: true, verses: data.archived });
  if (url.endsWith('/archive') && !url.includes('/resources/')) { if (tier !== 'owner') return reply('lifecycle.archive.refused-permission'); data.archived = [{ verse_id: 71, name: 'Fixture community', status: 'archived' }]; return ok({ ...wire('lifecycle.archive.confirmed').body, verseId: 71 }); }
  if (url.endsWith('/restore')) { data.archived = []; if (variant === 'unknown-verse-restore' && !lostOnce) lost(); return ok({ ...wire('lifecycle.restore.confirmed').body, verseId: 71 }); }
  if (url.endsWith('/verses/leave')) { if (variant === 'unknown-leave' && !lostOnce) lost(); return reply(variant === 'already-left' || variant === 'unknown-leave' ? 'lifecycle.leave.already-left' : 'lifecycle.leave.confirmed'); }
  if (url.endsWith('/services')) return ok({ services: data.services });
  if (url.includes('/services/')) {
    if (variant === 'not-offered') return reply('services.attach.not-offered');
    const [, key, action] = url.match(/services\/([^/]+)\/(\w+)/);
    const state = ({ attach: 'active', resume: 'active', pause: 'paused', detach: 'detached' })[action];
    data.services.attached = action==='detach'?[]:[{ ...data.services.available[0], serviceKey: key, state, results: [] }];
    return ok({ binding: { serviceKey: key, state } });
  }
  if (url.includes('/design/visuals')) {
    if (tier !== 'owner') return reply('design.visuals.refused.permission');
    if (method === 'get') {
      visualReads++;
      // Native Retry is the only way to advance these reads. No real network changes.
      if (visualReads <= 2 && variant === 'image-read-failed') fail(503, { code: 'SERVICE_UNAVAILABLE' });
      if (visualReads === 1 && variant === 'image-not-found') fail(404, { code: 'NOT_FOUND' });
      if (visualReads === 1 && variant === 'image-network') throw new Error('Synthetic network failure');
      if (visualReads === 1 && variant === 'image-unknown') return ok({ unexpected: true });
    }
    if (method === 'get') return ok(data.visuals);
    if (method === 'patch') {
      if (variant === 'conflict') fail(409, { code: 'VISUAL_SLOT_CHANGED', currentUrl: image });
      if (body.expectedUrl !== data.visuals.showcase[`${body.slot}ImageUrl`]) fail(409, { code: 'VISUAL_SLOT_CHANGED' });
      data.visuals.showcase[`${body.slot}ImagePosition`] = body.imagePosition;
      return ok({ ok: true, changed: true, slot: body.slot, imagePosition: body.imagePosition });
    }
    data.visuals.pending[body.slot] = { admission: { state: 'checking', since: 'new-fixture-time' }, review: { stage: 'automated' } };
    if (variant === 'unknown-visual' && !lostOnce) lost();
    return reply('design.visuals.upload.pending');
  }
  if (url.includes('/resources/operations/')) {
    const id = url.split('/').at(-1), resource = operationResults.get(id);
    if (variant === 'refused-read') return reply('resources.operation.refused-permission');
    if (variant === 'missing-access') fail(404, { code: 'NOT_FOUND' });
    if (['admission-failed', 'admission-state', 'admission-retry-failed','stored-no-file'].includes(variant) && resource) {
      const result = wire('resources.operation.not-queued').body; result.operation.id = id; result.operation.resource = resource;
      return ok(result);
    }
    if (['partial-read', 'placement-unknown'].includes(variant) && resource) {
      const result = wire('resources.operation.committed-partial').body; result.operation.id = id; result.operation.resource = resource;
      if (variant === 'placement-unknown') { result.operation.links = null; result.operation.outcome.notApplied = []; result.operation.outcome.unknown = ['requested_placement_attached']; }
      return ok(result);
    }
    return ok({ ok: true, operation: { id, state: resource ? resource.status === 'deleted' ? 'committed_removed' : 'committed' : 'not_found', resource, ...(resource?.moderationStatus === 'pending' ? { admission: { state: 'queued' }, pending: true } : {}) } });
  }
  if (url.endsWith('/resources')) {
    if (method === 'get') {
      const { status = 'active', q = '', cursor, limit = 50, visibility, resource_type } = config.params || {};
      const all = data.resources.filter(item => !item.managedBy && item.status === status && (!visibility || item.visibility === visibility) && (!resource_type || item.resourceType === resource_type) && `${item.title} ${item.description}`.toLowerCase().includes(q.toLowerCase()));
      const start = Number(cursor) || 0;
      return ok({ resources: all.slice(start,start + limit), nextCursor: all.length > start + limit ? String(start + limit) : null, pendingMine: data.pending, pendingMineState: 'available', viewer: { canManage: manager, canCreate: manager } });
    }
    if (!manager) fail(403, { code: 'FORBIDDEN' });
    if (variant === 'missing-create' && !lostOnce) lost();
    if (operationResults.has(operationId) && variant.startsWith('admission-')) {
      if (variant === 'admission-retry-failed') return reply('resources.create.admission-unavailable');
      const replay = wire('resources.create.replayed-requeued').body;
      const resource = operationResults.get(operationId);
      Object.assign(resource, { admission: replay.admission, _moderation: replay._moderation });
      data.pending = [resource];
      return ok({ ...replay, resource });
    }
    if (operationResults.has(operationId)) return ok({ ok: true, replayed: true, resource: operationResults.get(operationId) });
    if (body.file && variant.startsWith('admission-')) {
      const result = wire('resources.operation.not-queued').body.operation.resource;
      Object.assign(result,{resourceType:body.resource_type,title:body.title,description:body.description,visibility:body.visibility,admission:{state:'not_queued'}});
      Object.assign(result.storage,{mimeType:body.file.type,sizeBytes:body.file.size,originalFilename:body.file.name});
      operationResults.set(operationId, result); data.pending.push(result); data.resources.unshift(result);
      const failure = wire('resources.create.admission-unavailable');
      if (variant === 'admission-state') failure.body.code = 'MEDIA_ADMISSION_STATE_UNAVAILABLE';
      fail(failure.status, failure.body);
    }
    if (body.file) { const result = wire('resources.create.image.pending-review');
      Object.assign(result.body.resource,{id:'upload-'+(data.pending.length+1),resourceType:body.resource_type,title:body.title,description:body.description,visibility:body.visibility,admission:{state:'queued'}});
      Object.assign(result.body.resource.storage,{mimeType:body.file.type,sizeBytes:body.file.size,originalFilename:body.file.name});
      if(variant==='human-review'){result.body._moderation={admission:{state:'awaiting_review'},review:{stage:'human'}};result.body.resource._moderation=result.body._moderation;}
      data.pending.push(result.body.resource); data.resources.unshift(result.body.resource); operationResults.set(operationId, result.body.resource);
      if (variant === 'unknown-create' && !lostOnce) lost(); return ok(result.body, result.status); }
    const resource = { ...template, id: String(100 + data.resources.length), resourceType: body.resource_type, title: body.title, description: body.description, visibility: body.visibility, url: body.url, status: 'active' };
    data.resources.unshift(resource); operationResults.set(operationId, resource);
    if (variant === 'removed-create') resource.status = 'deleted';
    if (['unknown-create', 'removed-create', 'partial-read', 'placement-unknown', 'refused-read', 'missing-access'].includes(variant) && !lostOnce) lost();
    return ok({ ok: true, resource, changedScopes: [{ scopeType: 'verse', scopeId: null }] });
  }
  const resourceId = url.match(/\/resources\/([^/]+)/)?.[1], item = data.resources.find(item => item.id === resourceId);
  if (item) {
    if (method !== 'get' && !manager) fail(403, { code: 'FORBIDDEN' });
    if (url.endsWith('/access')) return ok({ access: { url: image, mode: 'private' } });
    if (url.includes('/links')) {
      data.links[resourceId] ||= [];
      if (method === 'get') return ok({ links: data.links[resourceId] });
      if (method === 'post') { const link = { id: 'link-1', scopeType: body.scope_type, scopeId: body.scope_id ?? null }; data.links[resourceId].push(link); return ok({ ok: true, link, changedScopes: [{ scopeType: 'verse', scopeId: null }] }); }
      data.links[resourceId] = []; return ok({ ok: true, changedScopes: [{ scopeType: 'verse', scopeId: null }] });
    }
    if (method === 'patch') { if (variant === 'narrow') return reply('resources.refused.narrowing'); Object.assign(item, body); if (variant === 'unknown-restore' && !lostOnce) lost(); }
    if (method === 'post') { item.status = 'archived'; if (variant === 'unknown-archive' && !lostOnce) lost(); }
    if (method === 'delete') { item.status = 'deleted'; if (variant === 'unknown-delete' && !lostOnce) lost(); return ok({ ...wire('resources.delete.confirmed').body, resource: item }); }
    return ok({ ok: true, resource: item, links: data.links[resourceId] || [] });
  }
  fail(404, { code: 'NOT_FOUND' });
};

function Fixture() {
  const [page, setPage] = useState(q.get('page') || 'resources'), guard = useRef(null), viewport = useRef(null);
  const keyboard = useKeyboardInset({ targetRef: viewport }); useVerseFieldReveal(viewport, keyboard.keyboardOpen);
  const ownerUserId = tier === 'owner' ? account : 7;
  const custom = tier === 'resourceManager' ? [{ id: 'librarian', label: 'Librarian', capabilities: ['verse.resources.manage','verse.resources.view'] }] : [];
  const actor = resolveVerseActor({ viewerUserId: account, ownerUserId, membership: tier === 'visitor' ? null : { role: tier === 'mod' ? 'mod' : 'member', status: 'active', metadata: custom.length ? { custom_role: 'librarian' } : {} }, customRoles: custom });
  useEffect(() => { const handle = App.addListener('backButton', () => { if (!dismissNativeTop() && !nativeBackGoesBack()) setPage('resources'); }); return () => { void handle.then(value => value.remove()); }; }, []);
  const ResourcePage = q.has('before') ? BeforeResources : Resources;
  return <AuthContext.Provider value={{ user: { id: account } }}><VerseContext.Provider value={{ verseId: 71, verseName: 'Fixture community', verseRuntime: { userId: account }, verseActor: actor, currentUserRole: actor.role, ownerUserId, userSubAccount: { user_id: account, membership: { status: 'active', role: actor.role } }, rawPayload: { verse: { name: 'Fixture community', governance: { roles: custom } } }, routeState: {}, applyVerseUpdate: () => {}, emitIntent: intent => proof.requests.push({ intent }) }}><CommandPageGuard.Provider value={guard}>
    <div className="cp-review-controls"><details><summary>CP-05 isolated fixture</summary>{['resources','appearance','lifecycle','services','member'].map(value => <button key={value} onClick={() => { if (!guard.current?.()) setPage(value); }}>{value}</button>)}
      <button onClick={() => window.dispatchEvent(new Event('focus'))}>Quiet refresh</button><a href="?reset=1&page=overview">CP06/07</a>
      {Object.entries({ Reader: '', Hub: 'recipe=hub', Showcase: 'recipe=showcase', 'Large text': 'scale=200', '130% text': 'scale=130', 'Create lost': 'variant=unknown-create', 'Create missing': 'variant=missing-create', 'Create removed': 'variant=removed-create', 'Remove lost': 'variant=unknown-delete', 'Archive lost': 'variant=unknown-archive', 'Restore lost': 'variant=unknown-restore', 'Visual lost': 'page=appearance&variant=unknown-visual', 'Verse Restore lost': 'page=lifecycle&variant=unknown-verse-restore', 'Leave lost': 'page=member&tier=member&variant=unknown-leave', 'CP04 corrections': 'family=cp04', 'Stored held': 'variant=admission-failed', 'Check unknown': 'variant=admission-state', 'Retry unavailable': 'variant=admission-retry-failed', 'Partial placement': 'variant=partial-read', 'Placement unknown': 'variant=placement-unknown', 'Access refused': 'variant=refused-read', 'Access hidden': 'variant=missing-access' }).map(([label, params]) => <a key={label} style={{ display: 'inline-block', padding: 12 }} href={`?reset=1&${params}`}>{label}</a>)}
    </details></div>
    <main ref={viewport} className="cp-prototype rora-verse-runtime" data-verse-phone="true" data-keyboard={keyboard.keyboardOpen ? 'true' : 'false'} data-recipe={recipe} style={{ fontSize: q.get('scale') === '200' ? 32 : q.get('scale') === '130' ? 20.8 : 16 }}>
      <header className="cp-prototype-shell"><button aria-label="Back" onClick={() => { if (!guard.current?.()) setPage('resources'); }}>‹</button><strong>Command Panel</strong><span>&gt;_</span></header>
      <div className="cp-prototype-body v-command-panel-body"><p className="cp-prototype-verse">Fixture community</p>
        {page === 'resources' && <ResourcePage attachmentScopes={[{ key: 'verse', label: 'Attach to shared shelf', scopeType: 'verse', target: { kind: 'none' }, transport: 'resource_link' }]} />}
        {page === 'appearance' && <Appearance />}
        {page === 'lifecycle' && <CommandPanelVerseLifecycleControl actor={actor} />}
        {page === 'services' && <CommandPanelServicesForSection section="moderation" />}
        {page === 'member' && <CommandPanelAudienceHomeSection actor={actor} tier="member" recipeKey="reader" onExitVerse={() => setPage('resources')} />}
      </div>
    </main><ConfirmDestructiveDialog /></CommandPageGuard.Provider></VerseContext.Provider></AuthContext.Provider>;
}
void recoveryReady.then(() => { nativeSessionBoundary.reset(account, { reason: 'session_start' });
if (q.get('reset') === '1') recoveryStore.clearAccount(account);
if (variant === 'stored-no-file') { recoveryStore.put(account, 'command:verse:71:resources', {operationId:'fixture-stored',phase:'uncertain',action:'create',keyed:true,body:{resource_type:'image',title:'Saved fixture upload',description:'Keep my draft',visibility:'members'},resourceId:String(operationResults.get('fixture-stored').id)}, 'action'); }
if (variant === 'old-unkeyed') { recoveryStore.put(account, 'command:verse:71:resources', {operationId:'fixture-old',phase:'uncertain',action:'create',keyed:false,body:{resource_type:'image',title:'Old fixture upload',description:'Retain this text',visibility:'members'}}, 'action'); }
if (!location.pathname.startsWith('/verse/')) history.replaceState(history.state, '', `/verse/71${location.search}`);
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /></BrowserRouter>);
});
