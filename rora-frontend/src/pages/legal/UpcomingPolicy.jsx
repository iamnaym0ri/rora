import catalog from '../../../../shared/legal/catalog.json';
import { useLocation } from "react-router";
import LegalDocument from "./LegalDocument.jsx";
import InfoLink from "./InfoLink.jsx";
import InfoPageFrame from "./InfoPageFrame.jsx";
import { legalSelectionPending, useLegalSelection } from "./currentLegal.js";
import { describeUpcoming } from "./upcomingLegal.js";
import { useServedInterimNotices } from "./CurrentPolicy.jsx";

// Reading an upcoming document records nothing. `policyKey` is deliberately not
// passed to the reader: the acceptance panel belongs to the documents that
// actually apply to you, and offering it here would invite agreement to a
// version that is not in effect.
export default function UpcomingPolicy() {
  const location = useLocation();
  // REFINEMENT 2.2.19z (#2700): upcoming relative to the version in force on the server (currentLegal.js).
  const selection = useLegalSelection();
  // Release 2.2.14: the API-served notices this build lacks (CurrentPolicy.jsx), e.g. the PhotoDNA notice on r11.
  const served = useServedInterimNotices();
  const status = describeUpcoming(selection);
  const { current: currentLegal, upcoming: upcomingLegal } = selection;

  if (legalSelectionPending(selection)) {
    return <InfoPageFrame title="Upcoming updates" className="legal-reader" documentNotice="Loading the version in effect…" />;
  }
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
    const kind = document.id === upcomingLegal.privacy.id ? 'privacy' : 'terms';
    const sections = [...document.content.sections];
    const notices = [...Object.values(catalog.interimNotices || {}), ...served]
      .filter(item => item.kind === kind && item.appliesTo?.includes(document.id))
      .map(({ id, title, paragraphs }) => ({ id, title, paragraphs }));
    const overview = sections.findIndex(section => section.id === 'overview');
    sections.splice(overview < 0 ? 0 : overview + 1, 0, ...notices);
    return <LegalDocument title={document.content.title} updated={document.version.slice(0, 10)} documentNotice={<>
      <p>Version {document.version}. Not in effect. {status}</p>
      <p>Reading this does not record agreement or acknowledgment.</p>
      <InfoLink to="/legal/upcoming">Back to the summary</InfoLink>
    </>} sections={sections.map((section) => ({ ...section,
      body: <>{section.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</> }))} />;
  }

  return <LegalDocument title="Upcoming updates" documentNotice={status} sections={[{
    id: "what-changes", title: "What is changing", body: <>
      <p>Rora is updating its Terms of Service and Privacy Policy to describe how the service works today: who can join and from which countries, Verses, direct messages and calls, safety checks, deletion, and the operator's responsibilities.</p>
      <p>The main changes: uploaded images and videos, including those in PDFs, audio artwork and video covers, are checked for known child sexual abuse material and usually for nudity. GIFs you send in direct messages from the built-in GIPHY picker are shown directly from GIPHY's servers, and Rora doesn't store them; when one is shown, GIPHY receives your device's IP address and standard request details, under GIPHY's own privacy policy. Verified GIFs from the built-in GIPHY picker use only the known-material check in Channel Hub messages whose attachments are all picker GIFs; a mixed Channel Hub message keeps the ordinary checks for all its media. Text in messages, comments and profiles is checked before it is delivered or saved; reported conversations can be preserved for child-safety review; accounts aged 16 and 17 have built-in protections and optional parent links; sign-up is open only in listed countries; and deleting an account is described step by step.</p>
      <p>For users who live in the United States, the updated Terms add a limit on liability for ordinary contract and negligence claims: the greater of US$100 or the amount paid to Rora in the 12 months before the event, with stated exceptions. It does not apply to users outside the United States. Please read the section "Service responsibility and liability" itself.</p>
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
