import { useLocation } from "react-router";
import LegalDocument from "./LegalDocument.jsx";
import InfoLink from "./InfoLink.jsx";
import notices from "./archive/notices.json";
import catalog from "../../../../shared/legal/catalog.json";

export default function LegalHistory() {
  const location = useLocation();
  const id = new URLSearchParams(location.search).get("document");
  const recorded = catalog.documents[id];
  const selected = recorded ? { ...recorded.content, label: `${recorded.content.title} — version ${recorded.version}`,
    provenance: "Immutable document record. Reading it does not record agreement or acknowledgment." } : notices.find(item => item.id === id);
  if (selected) return <LegalDocument title={selected.title} documentNotice={<>
    <p>{selected.label}. {selected.provenance}</p>
    <InfoLink to="/legal/history">All captured notices</InfoLink>
  </>} sections={selected.sections.map(section => ({ ...section,
    body: section.paragraphs.map((paragraph, index) => <p key={index} style={{ whiteSpace: "pre-line" }}>{paragraph}</p>),
  }))} />;

  return <LegalDocument title="Legal history" documentNotice="Historical readers are read-only. Captures and immutable version records have distinct provenance." sections={[{
    id: "version-records", title: "Document versions", body: <>
      <p>These records preserve exact wording and document identifiers. Their presence does not prove what a particular person accepted or when a captured source was published.</p>
      <ul>{Object.values(catalog.documents).map(doc => <li key={doc.id}><InfoLink to={`/legal/history?document=${encodeURIComponent(doc.id)}`}>{doc.content.title} — {doc.version}{catalog.current[doc.kind] === doc.id ? " (current reader)" : catalog.upcoming?.[doc.kind] === doc.id ? " (upcoming, not in effect)" : ""}</InfoLink></li>)}</ul>
    </>,
  }, {
    id: "captured-notices", title: "Captured notices", body: <>
      <p>Use the Terms of Service and Privacy Policy links above for the current pages. The captures below preserve the wording available during the September 6, 2026 review. They do not establish a complete publication history or prove what an individual accepted.</p>
      <ul>{notices.map(item => <li key={item.id}><InfoLink to={`/legal/history?document=${item.id}`}>{item.label}</InfoLink><p>{item.provenance}</p></li>)}</ul>
    </>,
  }]} />;
}
