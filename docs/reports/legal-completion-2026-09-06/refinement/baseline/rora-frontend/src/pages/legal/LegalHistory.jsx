import { useLocation } from "react-router";
import LegalDocument from "./LegalDocument.jsx";
import InfoLink from "./InfoLink.jsx";
import notices from "./archive/notices.json";

export default function LegalHistory() {
  const location = useLocation();
  const selected = notices.find(item => item.id === new URLSearchParams(location.search).get("document"));
  if (selected) return <LegalDocument title={selected.title} documentNotice={<>
    <p>{selected.label}. {selected.provenance}</p>
    <InfoLink to="/legal/history">All captured notices</InfoLink>
  </>} sections={selected.sections.map(section => ({ ...section,
    body: section.paragraphs.map((paragraph, index) => <p key={index} style={{ whiteSpace: "pre-line" }}>{paragraph}</p>),
  }))} />;

  return <LegalDocument title="Legal history" documentNotice="Captured notices are read-only. Their labels distinguish observed public pages from source snapshots." sections={[{
    id: "captured-notices", title: "Captured notices", body: <>
      <p>Use the Terms of Service and Privacy Policy links above for the current pages. The captures below preserve the wording available during the September 6, 2026 review. They do not establish a complete publication history or prove what an individual accepted.</p>
      <ul>{notices.map(item => <li key={item.id}><InfoLink to={`/legal/history?document=${item.id}`}>{item.label}</InfoLink><p>{item.provenance}</p></li>)}</ul>
    </>,
  }]} />;
}
