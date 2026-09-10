import { useLocation } from "react-router";
import LegalDocument from "./LegalDocument.jsx";
import InfoLink from "./InfoLink.jsx";
import { currentLegal } from "./currentLegal.js";
import { describeUpcoming, upcomingLegal, useUpcomingNotice } from "./upcomingLegal.js";

// Reading an upcoming document records nothing. `policyKey` is deliberately not
// passed to the reader: the acceptance panel belongs to the documents that
// actually apply to you, and offering it here would invite agreement to a
// version that is not in effect.
export default function UpcomingPolicy() {
  const location = useLocation();
  const notice = useUpcomingNotice();
  const status = describeUpcoming(notice);

  if (!upcomingLegal) {
    return <LegalDocument title="Upcoming documents" documentNotice="No update is pending." sections={[{
      id: "none", title: "Nothing is pending", body: <>
        <p>There is no upcoming Terms of Service or Privacy Policy. The documents that apply to you are the current ones.</p>
        <p><InfoLink to="/terms">Terms of Service</InfoLink> · <InfoLink to="/privacy">Privacy Policy</InfoLink></p>
      </>,
    }]} />;
  }

  const requested = new URLSearchParams(location.search).get("document");
  const document = requested === upcomingLegal.terms.id ? upcomingLegal.terms
    : requested === upcomingLegal.privacy.id ? upcomingLegal.privacy : null;

  if (document) {
    return <LegalDocument title={document.content.title} updated={document.version.slice(0, 10)} documentNotice={<>
      <p>Version {document.version}. Not in effect. {status}</p>
      <p>Reading this does not record agreement or acknowledgment.</p>
      <InfoLink to="/legal/upcoming">Back to the summary</InfoLink>
    </>} sections={document.content.sections.map((section) => ({ ...section,
      body: <>{section.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</> }))} />;
  }

  return <LegalDocument title="Upcoming updates" documentNotice={status} sections={[{
    id: "what-changes", title: "What is changing", body: <>
      <p>Rora is updating its Terms of Service and Privacy Policy to describe how the beta works today: account and age requirements, Verses, public-media caching, deletion, and the operator’s responsibilities.</p>
      <p>Section 19 of the upcoming Terms introduces a cap on ordinary contract and ordinary-negligence claims for US residents — the greater of US$100 or payments made in the previous twelve months, per event or related series, with stated exceptions. It does not apply to residents outside the US, and specific duties, mandatory rights and protected remedies are unaffected. Please read that section itself.</p>
      <p>The updated Privacy Policy adds that a content delivery network keeps temporary copies of publicly accessible media, that clearing your browser does not remove a copy held by that network, and that an audience change or removal request starts a controlled-copy cleanup which is not confirmed complete until it finishes.</p>
    </>,
  }, {
    id: "read-them", title: "Read the upcoming documents", body: <>
      <ul>
        <li><InfoLink to={`/legal/upcoming?document=${encodeURIComponent(upcomingLegal.terms.id)}`}>{upcomingLegal.terms.content.title} — version {upcomingLegal.terms.version}</InfoLink></li>
        <li><InfoLink to={`/legal/upcoming?document=${encodeURIComponent(upcomingLegal.privacy.id)}`}>{upcomingLegal.privacy.content.title} — version {upcomingLegal.privacy.version}</InfoLink></li>
      </ul>
      <p>The documents that apply to you right now are <InfoLink to="/terms">{currentLegal.terms.content.title}</InfoLink> (version {currentLegal.terms.version}) and <InfoLink to="/privacy">{currentLegal.privacy.content.title}</InfoLink> (version {currentLegal.privacy.version}). Every version Rora has recorded is listed in the <InfoLink to="/legal/history">legal history</InfoLink>.</p>
    </>,
  }, {
    id: "what-you-need-to-do", title: "What you need to do", body: <>
      <p>Nothing today. When the update applies to your account, Rora will ask you to agree to the Terms and acknowledge the Privacy Policy, and will show you the exact versions at that moment. Reading a document, or this page, is not agreement.</p>
      <p>You do not have to accept an update that is not in effect in order to read these documents, contact the operator, exercise a right, or close your account. If you would rather not continue, the current documents explain the exit and deletion routes, and rights you have already accrued are preserved.</p>
      <p>Questions, corrections and privacy requests: <a href="mailto:rora-contact@rorasocial.com">rora-contact@rorasocial.com</a>, or the <InfoLink to="/contact">contact page</InfoLink>.</p>
    </>,
  }]} />;
}
