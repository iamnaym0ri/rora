import LegalDocument from './LegalDocument.jsx';
import { currentLegal } from './currentLegal.js';
export default function CurrentPolicy({ kind }) {
  const doc = currentLegal[kind];
  return <LegalDocument title={doc.content.title} updated={doc.version} policyKey={kind}
    sections={doc.content.sections.map((s) => ({ ...s, body: <>{s.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</> }))} />;
}
