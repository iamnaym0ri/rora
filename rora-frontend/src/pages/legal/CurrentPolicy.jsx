import LegalDocument from './LegalDocument.jsx';
import { currentLegal } from './currentLegal.js';
export default function CurrentPolicy({ kind }) {
  const doc = currentLegal[kind];
  const versionedRelease = Object.hasOwn(doc, 'effectiveDate');
  return <LegalDocument title={doc.content.title} updated={versionedRelease ? null : doc.version} policyKey={kind}
    documentNotice={versionedRelease ? `Version ${doc.version}. ${doc.effectiveDate ? `Effective ${doc.effectiveDate}.` : 'Prepared for review; no effective date has been assigned.'}` : null}
    sections={doc.content.sections.map((s) => ({ ...s, body: <>{s.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</> }))} />;
}
