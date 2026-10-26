import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChevronLeft, Terminal } from 'lucide-react';
import { AuthContext } from '../../src/authContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryReady, recoveryStore } from '../../src/platform/browserRecovery.js';
import { reportTargetLabel, reasonLabels, memberRoleLabel, openReportCount } from './verse-cp02-presentation.js';
import { VerseContext } from '../../src/verseContext.js';
import axios from '../../src/axios.jsx';
import { CommandTaskPage as Page, CommandTaskGroup as Group, CommandTaskRow as Row, CommandTaskState as State } from '../../src/commands/pages/CommandTaskPage.jsx';
import Control from '../../src/blocks/features/commandPanelControlSurface.jsx';
import BeforeControl from '../../src/blocks/features/commandPanelControlSurface.jsx?cp02Before';
import { HealthVerdict } from '../../src/blocks/features/commandPanelDiagnostics.jsx';
import members from './verse-cp-v1/fixtures/members.list.operator.json';
import reports from './verse-cp-v1/fixtures/reports.list.owner.json';
import resourceSaved from './verse-cp-v1/fixtures/resources.create.text.confirmed.json';
import pending from './verse-cp-v1/fixtures/resources.list.pending-mine.json';
import pendingCreate from './verse-cp-v1/fixtures/resources.create.pdf.pending-review.json';
import rolesEnvelope from './verse-cp-s2-9/roles.removed.confirmed.json';
import rankRefusal from './verse-cp-v1/fixtures/members.refused.rank.json';
import narrowing from './verse-cp-v1/fixtures/resources.refused.narrowing.json';
import health from './verse-cp-s2-8/health.summary.stale.json';
import outage from './verse-cp-s2-8/health.summary.outage.json';
import { registerNativeDismiss, dismissNativeTop, nativeBackGoesBack } from '../../src/platform/backStack.js';
import useVerseFieldReveal from '../../src/platform/useVerseFieldReveal.js';
import { useSwipeBack } from '../../src/main/mobile/swipeGestures.js';
import { App } from '@capacitor/app';
import useKeyboardInset from '../../src/main/mobile/useKeyboardInset.js';
import './verse-cp02-prototype.css';
import { FixtureReportDecision, FixtureGrantRecovery } from './verse-cp02-governance.jsx';
import { canDecideReport, mergeReportDecision, reportStatusMessage } from '../../src/commands/governanceContract.js';
import { resolveVerseActor } from '../../src/commands/verseAuthority.js';
import ChannelAccessPage from '../../src/commands/pages/ChannelAccessPage.jsx';
import CommandLeaveSheet from '../../src/commands/pages/CommandLeaveSheet.jsx';
import { FixtureControlRecovery, FixtureReportRecovery } from './verse-cp02-recovery.jsx';
import conflict from './verse-cp-s2-11/reports.refused.decided-elsewhere.json';
import revoked from './verse-cp-s2-11/access.grant.status-revoked.json';
import grantUnavailable from './verse-cp-s2-11/access.grant.status-unavailable.json';

// Only in-memory fixture operations exist in this review entry. Nothing reaches
// an account. Projection captures stay unchanged; variant names/role permissions
// and report decision envelopes below are labelled synthetic design examples.
window.__CP02_FIXTURE__ = { requests: [], blocked: [], source: 'd3a9cf4a; exact deltas in verse-cp-s2-11/provenance.json', stored: {} };
const proof = window.__CP02_FIXTURE__;
const stored = proof.stored;
proof.operationRows = () => recoveryStore.entries(999071, 'command:');
let selectedVariant = 'normal';
let fixtureScope = '';
const roleProjection = { ...rolesEnvelope.body, roles: [...rolesEnvelope.body.roles, { id: 'helper', label: 'Helper', capabilities: [] }] };

axios.defaults.adapter = async config => {
  const reportRoute = /^\/verses\/71\/moderation\/reports\/\d+$/.test(config.url);
  if (config.url === '/verses/71/moderation/reports' && config.method === 'get') {
    proof.requests.push({ method: config.method, url: config.url });
    return { status: 200, data: { available: true, reports: [], nextCursor: null }, config };
  }
  const roomRoute = config.url === '/verses/71/rooms';
  const grantRoute = config.url === '/verses/71/channels/1004/grants/11';
  if (!config.url.startsWith('/__cp02/') && !reportRoute && !grantRoute && !roomRoute) { proof.blocked.push(config.url); throw new Error('No fixture route'); }
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  proof.requests.push({ method: config.method, url: config.url, body });
  if (roomRoute) {
    if (config.method === 'get') return { status: 200, data: { rooms: stored.recoveryRoom ? [stored.recoveryRoom] : [] }, config };
    const attempt = proof.requests.filter(item => item.method === 'post' && item.url === config.url).length;
    if (selectedVariant === 'retry' && attempt === 1) throw new Error('Fixture answer lost before commit');
    stored.recoveryRoom = { id: 701, ...body, channels: [] };
    if (attempt === 1) throw new Error('Fixture answer lost after commit');
    return { status: 200, data: { room: stored.recoveryRoom }, config };
  }
  if (reportRoute) {
    const id = Number(config.url.split('/').at(-1));
    const current = stored.recoveryReport || stored.decisions?.[id] || reports.body.reports.find(item => item.id === id);
    const decided = { ...current, status: 'resolved', resolved_by: 999071, resolution_note: body?.resolution_note || null };
    if (config.method === 'get') return { status: 200, data: { available: true, report: current }, config };
    if (['conflict', 'ownerConflict'].includes(selectedVariant)) {
      stored.decisions = { ...stored.decisions, [id]: selectedVariant === 'ownerConflict' ? { ...conflict.body.report, resolved_by: 28 } : conflict.body.report };
      throw Object.assign(new Error('Fixture concurrent decision'), { response: { status: conflict.status, data: { ...structuredClone(conflict.body), report: stored.decisions[id] } } });
    }
    stored.decisions = { ...stored.decisions, [id]: decided };
    if (selectedVariant === 'unknown') throw new Error('Fixture lost report answer');
    return { status: 200, data: { report: decided, resourceModeration: null, replayed: false }, config };
  }
  if (grantRoute) {
    if (config.method === 'delete') { stored.grant = structuredClone(revoked.body.grant); throw new Error('Fixture lost withdrawal answer'); }
    if (proof.failNextGrantRead) { proof.failNextGrantRead = false; throw Object.assign(new Error('Fixture grant read failed'), { response: { status: grantUnavailable.status, data: grantUnavailable.body } }); }
    return { status: 200, data: { grant: stored.grant || { ...revoked.body.grant, status: 'active' } }, config };
  }
  const key = config.url.slice('/__cp02/'.length);
  if (config.method === 'get' && key !== 'roles' && proof.failNextStatus) { proof.failNextStatus = false; throw new Error('Fixture status unavailable'); }
  if (config.method === 'get') return { status: 200, data: key === 'roles' ? structuredClone(roleProjection) : { values: structuredClone(stored[key] || {}) }, config, headers: {} };
  // The role/decision drafts are synthetic; their response envelopes follow
  // GOV-ROLES / GOV-REPORTS. The exact captured refusal/pending samples below
  // are never rewritten. The fixture endpoint is not a proposed HTTP API.
  let sample = resourceSaved;
  if (key === 'role') sample = { status: 200, body: { ...rolesEnvelope.body,
    roles: [{ id: 'helper', label: body.name, capabilities: [body.resources && 'verse.resources.manage', body.reports && 'verse.moderation.review', body.decide && 'verse.moderation.resolve'].filter(Boolean) }],
    removedRoleIds: [], clearedHolders: {}, outcome: { state: 'completed', applied: ['roles_saved'], notApplied: [] } } };
  if (key === 'report') sample = { status: 200, body: { available: true, report: { ...reports.body.reports[0], status: 'resolved', resolution_note: body.note || null } } };
  if (selectedVariant === 'pending') sample = pendingCreate;
  if (selectedVariant === 'denied') sample = rankRefusal;
  if (selectedVariant === 'unknown') { stored[key] = structuredClone(body); throw new Error('Fixture lost answer after commit'); }
  if (selectedVariant === 'rateLimited') throw Object.assign(new Error('Fixture rate limit'), { response: { status: 429, data: { code: 'INVITE_RATE_LIMIT_ACTOR' }, headers: { 'retry-after': '3600' } } });
  if (selectedVariant === 'unavailable' && proof.requests.filter(item => item.url === config.url).length === 1) sample = { status: 503, body: { code: 'FIXTURE_UNAVAILABLE', error: 'This service is unavailable. Try again later.' } };
  if (key === 'resource' && body?.visibility === 'members' && stored.visibility === 'public') sample = narrowing;
  if (sample.status >= 400) throw Object.assign(new Error(sample.body.error), { response: { status: sample.status, data: structuredClone(sample.body) } });
  stored[key] = { ...stored[key], ...body };
  if (key === 'resource') stored.visibility = body.visibility;
  return { status: 200, data: structuredClone(sample.body), config, headers: {}, statusText: 'OK' };
};

const labels = { reader: { resources: 'References', insights: 'Readership', lead: 'Care for your archive, its readers and the work you publish.' }, hub: { resources: 'Resources', insights: 'Activity', lead: 'Keep your channels welcoming and your community connected.' }, showcase: { resources: 'Studio materials', insights: 'Audience', lead: 'Care for your wall, its visitors and the work you share.' } };
const peopleNames = ['Alex Morgan', 'Sam Rivera', 'Jordan Lee', 'Taylor Brooks', 'Casey Chen', 'Morgan Ellis', 'Riley Patel'];
const names = { reader: 'The Reading Room', hub: 'Field Notes', showcase: 'Studio Meridian' };
const roleFields = [
  { key: 'name', label: 'Role name', type: 'text', required: true, default: 'Helper', maxLength: 80 },
  { key: 'resources', label: 'Manage shared resources', description: 'Add, edit and remove items in the shared library.', type: 'toggle', default: true },
  { key: 'reports', label: 'Review reports', description: 'Read the report queue and its safe target context.', type: 'toggle', default: false },
  { key: 'decide', label: 'Decide reports', description: 'Requires Review reports too. Alone, this allows no report access or decisions.', type: 'toggle', default: false },
];
const resourceFields = [
  { key: 'title', label: 'Title', type: 'text', required: true, default: 'Reading notes', maxLength: 180 },
  { key: 'visibility', label: 'Who can see this', type: 'choice', default: 'public', options: [{ value: 'public', label: 'Anyone with the link' }, { value: 'members', label: 'Members' }] },
];
function FixtureForm({ kind, onSaved, onDirtyChange, before = false }) {
  const Component = before ? BeforeControl : Control;
  const fields = kind === 'role' ? roleFields : kind === 'resource' ? resourceFields
    : [{ key: 'note', label: 'Decision note', type: 'longtext', default: '', maxLength: 2000 }];
  const surface = { fields: fields.map(field => ({ ...field, default: stored[kind]?.[field.key] ?? field.default })),
    submitLabel: kind === 'report' ? 'Resolve report' : 'Save', onSuccess: { message: kind === 'report' ? 'Report resolved. The content remains unchanged.' : 'Saved.' },
    submit: { via: 'http', method: 'PATCH', endpoint: `/__cp02/${kind}`, body: Object.fromEntries(fields.map(field => [field.key, { field: field.key }])) } };
  return <Component onRecover={async submitted => {
    const { data } = await axios.get(`/__cp02/${kind}`);
    return { confirmed: Object.entries(submitted.body).every(([key, value]) => data.values[key] === value) };
  }} showHeading={false} requireDirty={kind !== 'report'} onDirtyChange={onDirtyChange}
    successMessage={body => kind === 'role' ? `Saved. ${body.name} can ${body.reports ? 'review reports' : body.resources ? 'manage shared resources' : 'use the selected permissions'}. 3 people have this role.` : kind === 'resource' ? `Saved changes to ${body.title}.` : 'Report resolved. The content remains unchanged.'} surface={surface} command={{ id: `fixture:${fixtureScope}:${kind}`, label: kind === 'role' ? 'Role permissions' : kind === 'resource' ? 'Edit resource' : 'Resolve report', enabled: true }}
    onResult={result => { if (result.outcomeState === 'confirmed') onSaved?.(result); }} />;
}

function Prototype() {
  const params = new URLSearchParams(location.search);
  const [recipe, setRecipe] = useState(params.get('recipe') || 'reader');
  const [tier, setTier] = useState(params.get('tier') || 'owner');
  const [variant, setVariant] = useState(params.get('variant') || 'normal');
  const [stack, setStack] = useState([{ page: params.get('page') || 'overview' }]);
  const [result, setResult] = useState(null);
  const [roles, setRoles] = useState(null);
  useEffect(() => { if (tier === 'owner') void axios.get('/__cp02/roles').then(answer => setRoles(answer.data)); }, [tier]);
  const [person, setPerson] = useState({ ...members.body.members[2], display_name: 'Jordan Lee' });
  const [report, setReport] = useState(['conflict', 'ownerConflict'].includes(variant) ? reports.body.reports.find(item => item.id === conflict.body.report.id) : reports.body.reports[0]);
  const [draft, setDraft] = useState(false);
  const [discard, setDiscard] = useState(false);
  const scroll = useRef(null);
  const viewport = useRef(null);
  const { keyboardOpen } = useKeyboardInset({ targetRef: viewport });
  useVerseFieldReveal(viewport, true);
  const swipePage = useCallback(() => nativeBackGoesBack() ? viewport.current : null, []);
  useSwipeBack({ enabled: true, element: swipePage, onBack: dismissNativeTop, stays: () => true });
  const page = stack.at(-1).page;
  selectedVariant = variant;
  fixtureScope = `${recipe}:${tier}:${variant}`;
  stored.visibility ??= 'public';
  const operator = tier === 'owner' || tier === 'moderator';
  const reportActor = resolveVerseActor(['resolveOnly', 'reviewOnly'].includes(variant) ? { role: 'member', customRoleId: 'fixture', customRoles: [{ id: 'fixture', label: 'Fixture', capabilities: [variant === 'resolveOnly' ? 'verse.moderation.resolve' : 'verse.moderation.review'] }] } : { role: tier });
  const canEditRole = tier === 'owner' && variant !== 'denied';
  const words = labels[recipe];
  const go = next => {
    const entry = { ...stack.at(-1), scroll: scroll.current?.scrollTop || 0, origin: document.activeElement?.getAttribute('data-target') };
    setStack(prior => [...prior.slice(0,-1), entry, { page: next }]); setResult(null); setDraft(false);
  };
  const back = () => {
    if (draft) { setDiscard(true); return; }
    setStack(prior => prior.length > 1 ? prior.slice(0,-1) : [{ page: 'overview' }]); setResult(null);
  };
  useEffect(() => {
    const entry = stack.at(-1);
    if (scroll.current) scroll.current.scrollTop = entry.scroll || 0;
    if (entry.origin) document.querySelector(`[data-target="${entry.origin}"]`)?.focus({ preventScroll: true });
  }, [stack]);
  const backRef = useRef(back);
  backRef.current = back;
  const homeRef = useRef(false);
  homeRef.current = page === 'overview' && !discard;
  useEffect(() => {
    const key = event => { if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[aria-modal="true"]')) backRef.current(); };
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
  }, []);
  useEffect(() => registerNativeDismiss(() => backRef.current(), () => homeRef.current), []);
  useEffect(() => { const listener = App.addListener('backButton', () => { dismissNativeTop(); }); return () => { void listener.then(handle => handle.remove()); }; }, []);
  const reset = setter => event => { setter(event.target.value); setStack([{ page: 'overview' }]); setResult(null); setDraft(false); };
  const list = variant === 'empty' ? [] : Array.from({ length: variant === 'dense' ? 35 : members.body.members.length }, (_, i) => ({ ...members.body.members[i % members.body.members.length], id: variant === 'dense' ? i + 100 : members.body.members[i].id, display_name: `${peopleNames[i % peopleNames.length]}${i >= peopleNames.length ? ` ${['Evans', 'Diaz', 'Park', 'Wong'][Math.floor(i / peopleNames.length) - 1]}` : ''}`, role: i === 0 ? 'owner' : i === 1 ? 'mod' : 'member' }));
  const personName = variant === 'long' ? 'Alexandria Montgomery-Winterbourne · community editor and archivist' : person.display_name;
  const action = (label, next, value, description) => <Row key={next} label={label} value={value} description={description} data-target={next} onOpen={() => go(next)} />;
  const blocked = ['denied','unavailable'].includes(variant);
  const title = { overview: operator ? 'Overview' : 'About', members: 'Members', member: personName, role: 'Edit role', reports: 'Reports', report: 'Review report', resource: 'Reading notes', resources: words.resources, edit: 'Edit resource', health: 'Health', technical: 'Technical details', about: 'About', reportForm: 'Report a concern', appearance: 'Appearance in Rora', accessProduction: 'Channel access recovery', access: 'Channel access', recovery: 'Operation recovery' }[page];
  const rawPayload = { verse: { owner_user_id: 28 } };
  return <AuthContext.Provider value={{ user: { id: 999071 } }}><VerseContext.Provider value={{ verseId: 71, userId: 999071, routeState: {}, recipeState: {},
    refreshRecipeState: async () => variant === 'grantsUnavailable' ? { access_requests: [], channel_grants_available: false, channel_grants_complete: false } : ({ access_requests: [], channel_grants_available: true, channel_grants_complete: variant !== 'grantsCapped', channel_grants: variant === 'empty' || stored.grant?.status === 'revoked' ? [] : [{ id: 1, channelId: 1004, userId: 11, member: { displayName: 'Jordan' } }] }),
    verseRooms: [{ channels: [{ id: 1004, name: 'Field notes' }] }], rawPayload, verseManifest: {}, emitIntent: async () => null }}>
    <div className="cp-review-controls"><details><summary>Prototype review controls</summary>
      <label>Recipe<select value={recipe} onChange={reset(setRecipe)}>{Object.keys(names).map(key => <option key={key} value={key}>{key}</option>)}</select></label>
      <label>Access<select value={tier} onChange={reset(setTier)}>{['owner','moderator','member','visitor'].map(key => <option key={key}>{key}</option>)}</select></label>
      <label>Task<select aria-label="Review task" value={page} onChange={event => { setStack([{ page: 'overview' }, { page: event.target.value }]); setDraft(false); setDiscard(false); }}>
        {['overview','role','report','recovery','reportRecovery','health','accessProduction'].map(key => <option key={key}>{key}</option>)}
      </select></label>
      <label>Sample<select value={variant} onChange={reset(setVariant)}>{['normal','dense','empty','long','large130','large200','denied','unavailable','unknown','rateLimited','pendingUnavailable','outage','conflict','ownerConflict','grantsUnavailable','grantsCapped','resolveOnly','reviewOnly','retry','submitting','embedded'].map(key => <option key={key}>{key}</option>)}</select></label>
      <p>Isolated design fixture. No account or network writes. The report decision and role editor are synthetic contract examples.</p>
    </details></div>
    <main className="cp-prototype rora-verse-runtime" ref={viewport} data-recipe={recipe} data-variant={variant} data-keyboard={keyboardOpen} style={{ fontSize: variant === 'large200' ? '32px' : variant === 'large130' ? '20.8px' : '16px' }}>
      <div className="cp-prototype-shell"><button type="button" aria-label="Back to previous page" onClick={back}><ChevronLeft size={23} /></button><strong>Command Panel</strong><span className="cp-prototype-command" aria-label="Command Panel open"><Terminal size={21} /></span></div>
      <div className="cp-prototype-body" ref={scroll}>
        <p className="cp-prototype-verse">{names[recipe]}</p>
        <Page title={title} description={page === 'overview' && operator ? words.lead : undefined}>
          {page === 'overview' && operator && <><Group title="Needs your attention">{action('Reports', 'reports', variant === 'empty' ? 'No open reports' : `${openReportCount(reports.body.reports, stored.reportId)} open`, 'Review concerns from members')}{action('Health', 'health', 'Checks are out of date', 'Newest check: 26 Sep 2026')}</Group><Group title="Manage this Verse">{action('Members','members',`${list.length} members`)}{action(words.resources,'resources',recipe === 'reader' ? 'Sources, reading notes and files' : recipe === 'showcase' ? 'Press notes, process and files' : 'Links, notes and files')}{action('About','about','Visibility: public introduction')}</Group><Row label="Exit Verse" onOpen={() => setStack([{page:'about'}])} /></>}
          {page === 'members' && <>{blocked ? <State state={variant} title={variant === 'denied' ? 'You no longer have access to members' : 'Members couldn’t be loaded'}>Return to Overview and try again later.</State> : <Group title="People in this Verse">{!list.length && <State state="empty" title="No members yet">People who join will appear here.</State>}{list.map(item => <Row key={item.id} label={<span className="cp-person"><span className="cp-default-avatar" aria-hidden="true" /><span>{variant === 'long' ? personName : item.display_name}</span></span>} value={memberRoleLabel(item, roles)} data-target={`member-${item.id}`} description={item.restriction ? 'Posting is temporarily restricted' : undefined} onOpen={() => { setPerson(item); go('member'); }} />)}</Group>}</>}
          {page === 'member' && <><Group title="Access">{action('Role','role',stored.role?.name || memberRoleLabel(person, roles),'Choose what this person can do')}{<Row label="Restrictions" value={person.restriction ? 'Posting is temporarily restricted' : 'No current restrictions'} />}</Group>{tier === 'owner' && recipe === 'hub' && action('Channel access', 'access', 'Field notes')}{tier === 'owner' && <Group title="Only you can see this"><Row label="Owner note" value="No note" /></Group>}</>}
          {page === 'role' && <><p>Renaming keeps everyone in this role. 3 people have this role.</p>{!canEditRole ? <><State state="denied" title="Only the owner can change roles.">You can read the current role below.</State><Row label="Role" value={stored.role?.name || 'Community helper'} /><Row label="Manage shared resources" value="Allowed" /><Row label="Review reports" value="Not allowed" /></> : <FixtureForm kind="role" onDirtyChange={setDraft} before={params.has('before')} onSaved={answer => { setDraft(false); setResult(answer); }} />}</>}
          {page === 'reports' && <Group title="Open reports">{variant === 'empty' ? <State state="empty" title="No open reports">New concerns will appear here.</State> : reports.body.reports.map(item => <Row key={item.id} label={reportTargetLabel(item.target_summary)} value={stored.reportId === item.id ? 'Resolved' : 'Needs a decision'} description="Reported by a member" data-target={`report-${item.id}`} onOpen={() => { setReport(stored.confirmedDecisions?.[item.id] || item); go('report'); }} />)}</Group>}
          {page === 'accessProduction' && <ChannelAccessPage ctx={{ verseId: 71, isOwner: true }} />}
          {page === 'recovery' && <FixtureControlRecovery variant={variant} />}
          {page === 'reportRecovery' && <FixtureReportRecovery />}
          {page === 'access' && tier === 'owner' && <FixtureGrantRecovery scope={fixtureScope} />}
          {page === 'report' && <><Group title="Concern"><Row label="Reported content" value={reportTargetLabel(report.target_summary)} /><Row label="Reason" value={reasonLabels[report.reason] || 'Concern'} description={report.details || 'No additional details were supplied.'} /></Group>{result?.finished || stored.confirmedDecisions?.[report.id] ? <><State state="confirmed" title={(result?.conflict || stored.conflicts?.[report.id]) ? reportStatusMessage(report, { ownerId: rawPayload.verse.owner_user_id, actorId: 999071 }) : (result?.outcome?.message || 'Report decision saved.')}>{report.resolution_note && <span>{result?.conflict || stored.conflicts?.[report.id] ? "Their note: " : "Decision note: "}{report.resolution_note}</span>}</State><button type="button" onClick={back}>Return to Reports</button></> : <FixtureReportDecision ownerId={rawPayload.verse.owner_user_id} report={report} scope={fixtureScope} allowed={canDecideReport(reportActor)} reviewOnly={variant === 'reviewOnly'} onDirtyChange={setDraft} onFinished={answer => { answer = { ...answer, report: mergeReportDecision(report, answer.report) }; stored.reportId = report.id; stored.confirmedDecisions = { ...stored.confirmedDecisions, [report.id]: answer.report }; stored.conflicts = { ...stored.conflicts, [report.id]: answer.conflict }; setReport(answer.report); setDraft(false); setResult(answer); }} />}</>}
          {page === 'resources' && <><Group title={words.resources}>{variant === 'empty' ? <State state="empty" title="Nothing shared yet">Add a link, note or file when you have something to share.</State> : action(stored.resource?.title || 'Reading notes', 'resource', stored.visibility === 'public' ? 'Visible to: anyone with the link' : 'Visible to: members', 'A file in the shared library')}</Group><Group title="Your uploads awaiting review">{variant === 'pendingUnavailable' ? <State state="error" title="Your uploads being checked couldn’t be loaded" onRetry={() => setVariant('normal')}>The shared library is still available.</State> : pending.body.pendingMine.map(item => <Row key={item.id} label={item.title.replace(/^Held.*/, 'Autumn reading list.pdf')} value="Awaiting review by a person" description="Others can’t see this file yet." />)}</Group><p>Work images and Verse artwork are managed where they are used.</p>{action('Appearance in Rora','appearance','Verse artwork')}</>}
          {page === 'resource' && <><Group title="Current access"><Row label="Who can see this" value={stored.visibility === 'public' ? 'Anyone with the link' : 'Members'} description="This file already has a public link. Changing its audience cannot make that link private." /></Group>{action('Edit','edit',stored.resource?.title || 'Reading notes')}</>}
          {page === 'edit' && <FixtureForm kind="resource" onDirtyChange={setDraft} before={params.has('before')} onSaved={answer => { setDraft(false); setResult(answer); }} />}
          {page === 'appearance' && <State state="unavailable" title="Artwork is managed in Appearance">This prototype keeps managed images out of the shared library.</State>}
          {page === 'health' && <><HealthVerdict health={variant === 'outage' ? outage.body : health.body} />{action('Technical details','technical','Monitoring and individual checks')}</>}
          {page === 'technical' && <Group title="Monitoring"><p>A check-in shows that monitoring ran. A check tests whether a feature is working.</p><Row label="Check freshness" value="Out of date" description="Newest check: 26 Sep 2026" /><Row label="Last check-in" value="25 Oct 2026, 12:00 UTC" /></Group>}
          {(page === 'about' || page === 'overview' && !operator) && <><p>{recipe === 'reader' ? 'A quiet home for essays, letters and shared reading.' : recipe === 'hub' ? 'A place to share field notes and keep in touch.' : 'Selected work, process notes and materials from the studio.'}</p><Group title="Your access"><Row label="Membership" value={tier === 'visitor' ? 'Visitor · public preview' : tier === 'member' ? 'Member' : tier === 'owner' ? 'Owner' : 'Moderator'} />{tier !== 'visitor' && action('Report a concern','reportForm',null,'Tell the moderators about something in this Verse')}</Group>{tier === 'visitor' && <p>Only the public introduction is available here.</p>}</>}
          {page === 'reportForm' && <><label>What happened?<textarea aria-label="Report reason" onChange={() => setDraft(true)} /></label><p>This is a design preview. A report would go to this Verse’s moderators.</p><button onClick={back}>Cancel</button></>}
          <CommandLeaveSheet open={discard} onKeepEditing={() => setDiscard(false)} onDiscard={() => {
            setDiscard(false); setDraft(false);
            setStack(prior => prior.length > 1 ? prior.slice(0,-1) : [{ page: 'overview' }]); setResult(null);
          }} />
        </Page>
      </div>
    </main>
  </VerseContext.Provider></AuthContext.Provider>;
}
// Synthetic account boundary on the isolated fixture origin only. Ordinary builds exclude this entry.
void recoveryReady.then(async () => { nativeSessionBoundary.reset(999071, { reason: 'session_start' });
  // Use the native Verse route policy (including iOS outer-scroll hold).
  if (!location.pathname.startsWith('/verse/')) history.replaceState(history.state, '', `/verse/71${location.search}`);
  const params = new URLSearchParams(location.search);
  if (params.get('page') === 'accessProduction') proof.failNextGrantRead = true;
  if (params.get('page') === 'recovery' && params.get('variant') === 'submitting') {
    stored.recoveryRoom = { id: 701, name: 'Recovery study', topic: 'Original topic', channels: [] };
    recoveryStore.put(999071, 'command:verse:71:control:owner:create-room', {
      operationId: 'fixture-leftover-submitting', phase: 'submitting', method: 'post', url: '/verses/71/rooms',
      body: { name: 'Recovery study', topic: 'Original topic' }, fields: { name: 'Recovery study', topic: 'Original topic' }, previousValues: {},
    }, 'action');
    await recoveryStore.flush();
  }
  createRoot(document.getElementById('root')).render(<Prototype />); });
