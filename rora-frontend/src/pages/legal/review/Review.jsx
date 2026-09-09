import { Link, useLocation } from "react-router";
import LegalDocument from "../LegalDocument.jsx";
import drafts from "./drafts.json";

export default function Review() {
  const location = useLocation();
  const key = new URLSearchParams(location.search).get("document") === "terms" ? "terms" : "privacy";
  const draft = drafts[key];
  return <LegalDocument title={draft.title} documentNotice={<>
    <p><strong>Review draft — not in force.</strong> Prepared September 6, 2026. No effective date or version has been selected. Publication depends on the identified operator details, liability decision and verified release steps in the completion report.</p>
    <Link to="/legal-review.html?document=privacy">Proposed Privacy</Link>{" · "}
    <Link to="/legal-review.html?document=terms">Proposed Terms</Link>{" · "}
    <a href="/legal/history">Captured notices</a>
  </>} sections={draft.sections.map(section => ({
    id: section.id, title: `${section.code} — ${section.title}`,
    body: section.blocks.map(block => <p key={block.id} data-claim-id={block.id}>{block.text}</p>),
  }))} />;
}
