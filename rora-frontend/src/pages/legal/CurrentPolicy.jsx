import { useEffect, useState } from 'react';
import axios from 'axios';
import LegalDocument from './LegalDocument.jsx';
import InfoLink from './InfoLink.jsx';
import InfoPageFrame from './InfoPageFrame.jsx';
import { legalSelectionPending, useLegalSelection } from './currentLegal.js';
import { describeUpcoming } from './upcomingLegal.js';
import catalog from '../../../../shared/legal/catalog.json';

// Release 2.2.14 (owner, 11 Nov 2026): interim notices the API serves that this
// build does not carry. Some notices hold only while a runtime configuration is
// set (the PhotoDNA notice is served only while PhotoDNA is configured), so they
// can never be bundled. They are added to the reader like the bundled ones, never
// to a document or its acceptance payload, and a notice the bundle already has is
// never replaced. One request per page load; without an answer, nothing is added.
const NOTICE_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
export function servedInterimNotices(served, bundled = catalog.interimNotices) {
  if (!served || typeof served !== 'object' || Array.isArray(served)) return [];
  return Object.values(served).filter(item => item && typeof item === 'object'
    && typeof item.id === 'string' && NOTICE_ID.test(item.id) && !Object.hasOwn(bundled || {}, item.id)
    && (item.kind === 'privacy' || item.kind === 'terms')
    && Array.isArray(item.appliesTo) && item.appliesTo.every(id => typeof id === 'string')
    && typeof item.title === 'string' && item.title.length > 0 && item.title.length <= 200
    && Array.isArray(item.paragraphs) && item.paragraphs.length > 0 && item.paragraphs.length <= 20
    && item.paragraphs.every(p => typeof p === 'string' && p.length > 0 && p.length <= 4000))
    .slice(0, 10)
    .map(({ id, kind, appliesTo, title, paragraphs }) => ({ id, kind, appliesTo, title, paragraphs }));
}
let servedCache; // undefined until the API has answered once in this page load
export function useServedInterimNotices() {
  const [notices, setNotices] = useState(() => servedCache ?? []);
  useEffect(() => {
    if (servedCache !== undefined) return undefined;
    let live = true;
    axios.get('/rora/main/legal/catalog')
      .then(({ data }) => { servedCache = servedInterimNotices(data?.interimNotices); if (live) setNotices(servedCache); })
      .catch(() => { /* the documents read perfectly well without them */ });
    return () => { live = false; };
  }, []);
  return notices;
}

// The current Privacy Policy promises in-app notice of a material change, and
// the current Terms promise reasonable notice. This is where that promise is
// kept for anyone reading the documents themselves: the page they came to read
// says plainly that a later version exists, whether it is in effect, and where
// to read it — without asking them to accept anything.
export default function CurrentPolicy({ kind }) {
  // REFINEMENT 2.2.19z (#2700): the version in force is the server's (currentLegal.js).
  const selection = useLegalSelection();
  const served = useServedInterimNotices();
  const doc = selection.current[kind];
  if (legalSelectionPending(selection)) {
    return <InfoPageFrame title={doc.content.title} className="legal-reader" documentNotice="Loading the version in effect…" />;
  }
  const versionedRelease = Object.hasOwn(doc, 'effectiveDate');
  const status = versionedRelease
    ? `Version ${doc.version}. ${doc.effectiveDate ? `Effective ${doc.effectiveDate}.` : 'Prepared for review; no effective date has been assigned.'}`
    : null;
  const upcoming = describeUpcoming(selection);
  const nextDocument = selection.upcoming?.[kind];
  const sections = [...doc.content.sections];
  const interim = [...Object.values(catalog.interimNotices || {}), ...served]
    .filter(item => item.kind === kind && Array.isArray(item.appliesTo) && item.appliesTo.includes(doc.id))
    .map(({ id, title, paragraphs }) => ({ id, title, paragraphs }));
  // Add notices to the reader, never to the content-addressed document or its
  // acceptance payload. A new current document automatically retires them.
  const overview = sections.findIndex(section => section.id === 'overview');
  sections.splice(overview < 0 ? 0 : overview + 1, 0, ...interim);
  return <LegalDocument title={doc.content.title} updated={versionedRelease ? null : doc.version} policyKey={kind}
    documentNotice={status || upcoming ? <>
      {status ? <p>{status}</p> : null}
      {upcoming ? <p>{upcoming} {nextDocument ? <>
        <InfoLink to={`/legal/upcoming?document=${encodeURIComponent(nextDocument.id)}`}>Read the updated {nextDocument.content.title}</InfoLink> (last updated {nextDocument.version.slice(0, 10)}).{' '}
      </> : null}<InfoLink to="/legal/upcoming">Read the changes</InfoLink>. This version stays in effect until then.</p> : null}
    </> : null}
    sections={sections.map((s) => ({ ...s, body: <>{s.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</> }))} />;
}
