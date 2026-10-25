import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChevronLeft, Terminal } from 'lucide-react';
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
import rolesEnvelope from './verse-cp-v1/fixtures/roles.removed.confirmed.json';
import rankRefusal from './verse-cp-v1/fixtures/members.refused.rank.json';
import narrowing from './verse-cp-v1/fixtures/resources.refused.narrowing.json';
import health from './verse-cp-v1/fixtures/health.summary.stale.json';
import './verse-cp02-prototype.css';

// Only in-memory fixture operations exist in this review entry. Nothing reaches
// an account. Projection captures stay unchanged; variant names/role permissions
// and report decision envelopes below are labelled synthetic design examples.
window.__CP02_FIXTURE__ = { requests: [], blocked: [], source: 'eeab1752 (cumulative cp-v1)', stored: {} };
const proof = window.__CP02_FIXTURE__;
const stored = proof.stored;
let selectedVariant = 'normal';
axios.defaults.adapter = async config => {
  if (!config.url.startsWith('/__cp02/')) { proof.blocked.push(config.url); throw new Error('No fixture route'); }
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  proof.requests.push({ method: config.method, url: config.url, body });
  const key = config.url.slice('/__cp02/'.length);
  // The role/decision drafts are synthetic; their response envelopes follow
  // GOV-ROLES / GOV-REPORTS. The exact captured refusal/pending samples below
  // are never rewritten. The fixture endpoint is not a proposed HTTP API.
  let sample = resourceSaved;
  if (key === 'role') sample = { status: 200, body: { ...rolesEnvelope.body,
    roles: [{ id: 'helper', label: body.name, capabilities: [body.resources && 'verse.resources.manage', body.reports && 'verse.moderation.review'].filter(Boolean) }],
    removedRoleIds: [], clearedHolders: {}, outcome: { state: 'completed', applied: ['roles_saved'], notApplied: [] } } };
  if (key === 'report') sample = { status: 200, body: { available: true, report: { ...reports.body.reports[0], status: 'resolved', resolution_note: body.note || null } } };
  if (selectedVariant === 'pending') sample = pendingCreate;
  if (selectedVariant === 'denied') sample = rankRefusal;
  if (selectedVariant === 'unavailable') sample = { status: 503, body: { code: 'FIXTURE_UNAVAILABLE', error: 'This service is unavailable. Try again later.' } };
  if (key === 'resource' && body?.visibility === 'members' && stored.visibility === 'public') sample = narrowing;
  if (sample.status >= 400) throw Object.assign(new Error(sample.body.error), { response: { status: sample.status, data: structuredClone(sample.body) } });
  stored[key] = { ...stored[key], ...body };
  if (key === 'resource') stored.visibility = body.visibility;
  return { status: 200, data: structuredClone(sample.body), config, headers: {}, statusText: 'OK' };
};

const names = { reader: 'The Reading Room', hub: 'Field Notes', showcase: 'Studio Meridian' };
const roleFields = [
  { key: 'name', label: 'Role name', type: 'text', required: true, default: 'Helper', maxLength: 80 },
  { key: 'resources', label: 'Manage shared resources', type: 'toggle', default: true },
  { key: 'reports', label: 'Review reports', type: 'toggle', default: false },
];
const resourceFields = [
  { key: 'title', label: 'Title', type: 'text', required: true, default: 'Reading notes', maxLength: 180 },
  { key: 'visibility', label: 'Who can see this', type: 'choice', default: 'public', options: [{ value: 'public', label: 'Anyone with the link' }, { value: 'members', label: 'Members' }] },
];
function FixtureForm({ kind, onSaved, before = false }) {
  const Component = before ? BeforeControl : Control;
  const fields = kind === 'role' ? roleFields : kind === 'resource' ? resourceFields
    : [{ key: 'note', label: 'Decision note', type: 'longtext', default: '', maxLength: 2000 }];
  const surface = { fields: fields.map(field => ({ ...field, default: stored[kind]?.[field.key] ?? field.default })),
    submitLabel: kind === 'report' ? 'Resolve report' : 'Save', onSuccess: { message: kind === 'report' ? 'Report resolved. The content remains unchanged.' : 'Saved.' },
    submit: { via: 'http', method: 'PATCH', endpoint: `/__cp02/${kind}`, body: Object.fromEntries(fields.map(field => [field.key, { field: field.key }])) } };
  return <Component showHeading={false} surface={surface} command={{ id: `fixture:${kind}`, label: kind === 'role' ? 'Role permissions' : kind === 'resource' ? 'Edit resource' : 'Resolve report', enabled: true }}
    onResult={result => { if (result.outcomeState === 'confirmed') onSaved?.(result); }} />;
}

function Prototype() {
  const params = new URLSearchParams(location.search);
  const [recipe, setRecipe] = useState(params.get('recipe') || 'reader');
  const [tier, setTier] = useState(params.get('tier') || 'owner');
  const [variant, setVariant] = useState(params.get('variant') || 'normal');
  const [stack, setStack] = useState([{ page: params.get('page') || 'overview' }]);
  const [, setResult] = useState(null);
  const [person, setPerson] = useState(members.body.members[2]);
  const [report, setReport] = useState(reports.body.reports[0]);
  const [draft, setDraft] = useState(false);
  const [discard, setDiscard] = useState(false);
  const scroll = useRef(null);
  const page = stack.at(-1).page;
  selectedVariant = variant;
  stored.visibility ??= 'public';
  const operator = tier === 'owner' || tier === 'moderator';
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
  useEffect(() => {
    const key = event => { if (event.key === 'Escape') back(); };
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
  });
  const reset = setter => event => { setter(event.target.value); setStack([{ page: 'overview' }]); setResult(null); setDraft(false); };
  const list = variant === 'empty' ? [] : variant === 'dense' ? Array.from({ length: 35 }, (_, i) => ({ ...members.body.members[i % members.body.members.length], id: i + 100, display_name: `Member ${i + 1}` })) : members.body.members;
  const personName = variant === 'long' ? 'Alexandria Montgomery-Winterbourne · community editor and archivist' : person.display_name;
  const action = (label, next, value, description) => <Row key={next} label={label} value={value} description={description} data-target={next} onOpen={() => go(next)} />;
  const blocked = ['denied','unavailable'].includes(variant);
  const title = { overview: operator ? 'Overview' : 'About', members: 'Members', member: personName, role: 'Edit role', reports: 'Reports', report: report.target_summary?.title || 'Reported item', resource: 'Reading notes', resources: 'Resources', edit: 'Edit resource', health: 'Health', technical: 'Technical details', about: 'About', reportForm: 'Report a concern', appearance: 'Appearance in Rora' }[page];
  return <VerseContext.Provider value={{ verseId: 71, routeState: {}, recipeState: {}, verseRooms: [], rawPayload: {}, verseManifest: {}, emitIntent: async () => null }}>
    <div className="cp-review-controls"><details><summary>Prototype review controls</summary>
      <label>Recipe<select value={recipe} onChange={reset(setRecipe)}>{Object.keys(names).map(key => <option key={key} value={key}>{key}</option>)}</select></label>
      <label>Access<select value={tier} onChange={reset(setTier)}>{['owner','moderator','member','visitor'].map(key => <option key={key}>{key}</option>)}</select></label>
      <label>Sample<select value={variant} onChange={reset(setVariant)}>{['normal','dense','empty','long','large130','large200','denied','unavailable'].map(key => <option key={key}>{key}</option>)}</select></label>
      <p>Isolated design fixture. No account or network writes. The report decision and role editor are synthetic contract examples.</p>
    </details></div>
    <main className="cp-prototype" data-recipe={recipe} data-variant={variant} style={{ fontSize: variant === 'large200' ? '32px' : variant === 'large130' ? '20.8px' : '16px' }}>
      <div className="cp-prototype-shell"><button type="button" aria-label="Back to previous page" onClick={back}><ChevronLeft size={23} /></button><strong>Command Panel</strong><span className="cp-prototype-command" aria-label="Command Panel open"><Terminal size={21} /></span></div>
      <div className="cp-prototype-body" ref={scroll}>
        <p className="cp-prototype-verse">{names[recipe]}</p>
        <Page title={title} description={page === 'overview' && operator ? 'Make this Verse work for your community.' : undefined}>
          {page === 'overview' && operator && <><Group title="Needs your attention">{action('Reports', 'reports', variant === 'empty' ? 'No open reports' : `${reports.body.reports.length} open`, 'Review concerns from members')}{action('Health', 'health', 'Checks are out of date', 'Last check-in: 25 Oct, 12:00')}</Group><Group title="Manage this Verse">{action('Members','members',`${list.length} members`)}{action('Resources','resources','Links, notes and files')}{action('About','about',names[recipe])}</Group><Row label="Exit Verse" onOpen={() => setStack([{page:'about'}])} /></>}
          {page === 'members' && <>{blocked ? <State state={variant} title={variant === 'denied' ? 'You no longer have access to members' : 'Members couldn’t be loaded'}>Return to Overview and try again later.</State> : <Group title="People in this Verse">{!list.length && <State state="empty" title="No members yet">People who join will appear here.</State>}{list.map(item => <Row key={item.id} label={variant === 'long' ? personName : item.display_name} value={item.custom_role || item.role} data-target={`member-${item.id}`} description={item.restriction ? 'Posting is temporarily restricted' : undefined} onOpen={() => { setPerson(item); go('member'); }} />)}</Group>}</>}
          {page === 'member' && <><Group title="Access">{action('Role','role',stored.role?.name || person.custom_role || person.role,'Choose what this person can do')}{<Row label="Restrictions" value={person.restriction ? 'Posting is temporarily restricted' : 'No current restrictions'} />}</Group>{tier === 'owner' && <Group title="Only you can see this"><Row label="Owner note" value="No note" /></Group>}</>}
          {page === 'role' && <><p>The role keeps its identity when you change its name. Permissions apply to everyone with this role.</p><div onChange={() => setDraft(true)}><FixtureForm kind="role" before={params.has('before')} onSaved={answer => { setDraft(false); setResult(answer); }} /></div></>}
          {page === 'reports' && <Group title="Open reports">{variant === 'empty' ? <State state="empty" title="No open reports">New concerns will appear here.</State> : reports.body.reports.map(item => <Row key={item.id} label={item.target_summary?.title || item.target_summary?.name || 'Reported item'} value={stored.report ? 'Resolved' : 'Needs a decision'} description="Reported by a member" data-target={`report-${item.id}`} onOpen={() => { setReport(item); go('report'); }} />)}</Group>}
          {page === 'report' && <><Group title="Concern"><Row label="Reported content" value={report.target_summary?.title || report.target_summary?.name || 'Content no longer available'} /><Row label="Reason" value={report.reason === 'other' ? 'Other concern' : report.reason} description={report.details || 'No additional details were supplied.'} /></Group><p>Resolve this report after reviewing the concern. This decision keeps the content unchanged.</p><div onChange={() => setDraft(true)}><FixtureForm kind="report" onSaved={answer => { setDraft(false); setResult(answer); }} /></div></>}
          {page === 'resources' && <><Group title="Shared library">{variant === 'empty' ? <State state="empty" title="Nothing shared yet">Add a link, note or file when you have something to share.</State> : action(stored.resource?.title || 'Reading notes', 'resource', stored.visibility === 'public' ? 'Anyone with the link' : 'Members', 'A file in the shared library')}</Group><Group title="Your uploads awaiting review">{pending.body.pendingMine.map(item => <Row key={item.id} label={item.title} value="Awaiting review by a person" description="Others can’t see this file yet." />)}</Group><p>Work images and Verse artwork are managed where they are used.</p>{action('Appearance in Rora','appearance','Verse artwork')}</>}
          {page === 'resource' && <><Group title="Current access"><Row label="Who can see this" value={stored.visibility === 'public' ? 'Anyone with the link' : 'Members'} description="This file already has a public link. Changing its audience cannot make that link private." /></Group>{action('Edit','edit',stored.resource?.title || 'Reading notes')}</>}
          {page === 'edit' && <div onChange={() => setDraft(true)}><FixtureForm kind="resource" before={params.has('before')} onSaved={answer => { setDraft(false); setResult(answer); }} /></div>}
          {page === 'appearance' && <State state="unavailable" title="Artwork is managed in Appearance">This prototype keeps managed images out of the shared library.</State>}
          {page === 'health' && <><HealthVerdict health={health.body} />{action('Technical details','technical','Monitoring and individual checks')}</>}
          {page === 'technical' && <Group title="Monitoring"><Row label="Check freshness" value="Out of date" description="Newest check: 26 September 2026" /><Row label="Last check-in" value="25 October 2026, 12:00 UTC" /><Row label="Coverage" value="287 of 287 declared probes" description="Coverage alone does not confirm that monitoring is current." /></Group>}
          {(page === 'about' || page === 'overview' && !operator) && <><p>{recipe === 'reader' ? 'A quiet home for essays, letters and shared reading.' : recipe === 'hub' ? 'A place to share field notes and keep in touch.' : 'Selected work, process notes and materials from the studio.'}</p><Group title="Your access"><Row label="Membership" value={tier === 'visitor' ? 'Visitor · public preview' : tier === 'member' ? 'Member' : tier === 'owner' ? 'Owner' : 'Moderator'} />{tier !== 'visitor' && action('Report a concern','reportForm',null,'Tell the moderators about something in this Verse')}</Group>{tier === 'visitor' && <p>Only the public introduction is available here.</p>}</>}
          {page === 'reportForm' && <><label>What happened?<textarea aria-label="Report reason" onChange={() => setDraft(true)} /></label><p>This is a design preview. A report would go to this Verse’s moderators.</p><button onClick={back}>Cancel</button></>}
          {discard && <div role="alertdialog" aria-label="Unsaved changes"><strong>Keep editing?</strong><p>Your changes haven’t been saved.</p><button onClick={() => setDiscard(false)}>Keep editing</button><button onClick={() => { setDiscard(false); setDraft(false); setStack(prior => prior.slice(0,-1)); setResult(null); }}>Discard changes</button></div>}
        </Page>
      </div>
    </main>
  </VerseContext.Provider>;
}
createRoot(document.getElementById('root')).render(<Prototype />);
