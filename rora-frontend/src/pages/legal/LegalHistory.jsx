import { useLocation } from "react-router";
import LegalDocument from "./LegalDocument.jsx";
import InfoLink from "./InfoLink.jsx";
import notices from "./archive/notices.json";
import catalog from "../../../../shared/legal/catalog.json";
import { legalSelectionPending, useLegalSelection } from "./currentLegal.js";

export default function LegalHistory() {
  const location = useLocation();
  const id = new URLSearchParams(location.search).get("document");
  // REFINEMENT 2.2.19z (#2700): the labels follow the server's selection (currentLegal.js), and a served version this
  // bundle lacks is listed with the rest. While the bundle's pair may be superseded and nothing has answered, no label.
  const legalSelection = useLegalSelection();
  const labelled = !legalSelectionPending(legalSelection);
  const documents = { ...catalog.documents, ...legalSelection.documents };
  const recorded = documents[id];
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
      <ul>{Object.values(documents).map(doc => <li key={doc.id}><InfoLink to={`/legal/history?document=${encodeURIComponent(doc.id)}`}>{doc.content.title} — {doc.version}{!labelled ? "" : legalSelection.current[doc.kind]?.id === doc.id ? " (current reader)" : legalSelection.upcoming?.[doc.kind]?.id === doc.id ? " (upcoming, not in effect)" : ""}</InfoLink></li>)}</ul>
    </>,
  }, {
    id: "captured-notices", title: "Captured notices", body: <>
      <p>Use the Terms of Service and Privacy Policy links above for the current pages. The captures below preserve the wording available during the September 6, 2026 review. They do not establish a complete publication history or prove what an individual accepted.</p>
      <ul>{notices.map(item => <li key={item.id}><InfoLink to={`/legal/history?document=${item.id}`}>{item.label}</InfoLink><p>{item.provenance}</p></li>)}</ul>
    </>,
  }]} />;
}
