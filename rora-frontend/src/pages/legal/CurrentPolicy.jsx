import LegalDocument from './LegalDocument.jsx';
import InfoLink from './InfoLink.jsx';
import { currentLegal } from './currentLegal.js';
import { describeUpcoming, upcomingLegal, useUpcomingNotice } from './upcomingLegal.js';
import catalog from '../../../../shared/legal/catalog.json';

// The current Privacy Policy promises in-app notice of a material change, and
// the current Terms promise reasonable notice. This is where that promise is
// kept for anyone reading the documents themselves: the page they came to read
// says plainly that a later version exists, whether it is in effect, and where
// to read it — without asking them to accept anything.
export default function CurrentPolicy({ kind }) {
  const doc = currentLegal[kind];
  const notice = useUpcomingNotice();
  const versionedRelease = Object.hasOwn(doc, 'effectiveDate');
  const status = versionedRelease
    ? `Version ${doc.version}. ${doc.effectiveDate ? `Effective ${doc.effectiveDate}.` : 'Prepared for review; no effective date has been assigned.'}`
    : null;
  const upcoming = describeUpcoming(notice);
  const nextDocument = upcomingLegal?.[kind];
  const sections = [...doc.content.sections];
  const interim = Object.values(catalog.interimNotices || {})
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
