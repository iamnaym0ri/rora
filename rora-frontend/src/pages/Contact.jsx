import { ArrowUpRight } from "lucide-react";
import LegalDocument from "./legal/LegalDocument.jsx";
import InfoLink from "./legal/InfoLink.jsx";
const email = 'rora-contact@rorasocial.com';
const sections = [
  {
    id: "help",
    title: "Help, reports and requests",
    body: <>
        <p>Rora is operated by Joshua Nyamori, known publicly as naym0ri, from Texas, United States. Contact rora-contact@rorasocial.com. Joshua personally checks this inbox regularly, without a fixed response timetable. You can contact us without an account, while your account is restricted, or without access to a Verse.</p>
        <p><a className="contact-email" href={`mailto:${email}`}>{email} <ArrowUpRight size={19} aria-hidden="true" /></a></p>
        <p>Need an intimate image removed? <InfoLink to="/contact#intimate-image-removal">Read the removal instructions</InfoLink>. For your information or account, see <InfoLink to="/contact#privacy-requests">privacy and birthday requests</InfoLink>.</p>
        <p>Include the relevant account, Verse or content link, what happened, and the help you need. For review of a decision, include its reference if available. Do not send passwords, verification codes or illegal images.</p>
        <p>We use correspondence and restricted case notes to respond, investigate and meet applicable duties. The <InfoLink to="/privacy">Privacy Policy</InfoLink> explains those records, retention and your rights. Give only what is needed; a report is not proof of its allegation.</p>
        <p>If someone is in immediate danger, contact local emergency services. Rora is not an emergency response service and does not provide round-the-clock support.</p>
    </>,
  },
  {
    id: "intimate-image-removal",
    title: "Remove an intimate image shared without consent",
    body: <>
        <p>If an intimate photo or video depicts you and was shared without your consent, you or your authorized representative can request its removal. This includes digitally altered or AI-generated imagery. You do not need a Rora account or ownership of the copyright.</p>
        <p>Use the <InfoLink to="/takedown-request">intimate image removal form</InfoLink> to receive a request reference, or contact us by email below.</p>
        <p>Email <a href={`mailto:${email}?subject=Intimate%20image%20removal%20request`}>{email}</a> with the subject “Intimate image removal request” and include:</p>
        <ul>
          <li>Your electronic or physical signature. Typing your name as your signature is acceptable.</li>
          <li>The image or video’s location on Rora and enough information to identify it, such as a post, message or Verse link. Do not attach the imagery.</li>
          <li>A brief statement that you have a good-faith belief it was shared without the depicted individual’s consent, with relevant information supporting that belief.</li>
          <li>A safe way to contact you. If you represent the depicted person, identify that relationship and your authority to act.</li>
        </ul>
        <p>For a valid request covered by the TAKE IT DOWN Act, we will remove the reported material within 48 hours of receiving it and make reasonable efforts to find and remove known identical copies within that period. Weekends and review time do not restart that clock. You do not have to locate the copies yourself. We will provide a request reference and explain the action taken or any information needed to complete the request.</p>
        <p>Incomplete requests can still be considered under Rora’s safety rules. Tell us if contacting you in a particular way could put you at risk.</p>
    </>,
  },
  {
    id: "privacy-requests",
    title: "Privacy, account and birthday requests",
    body: <>
        <p>Email with the subject “Privacy request” and explain whether you seek access, a copy, correction, deletion, restriction, portability, or an objection to a particular use. Give only enough information to locate the relevant account or material. You can ask on behalf of someone else where the law permits it.</p>
        <p>You can ask about information concerning you in platform staff notes, moderation records and privileged-action logs, and earlier audience records, or object to a proposed use of your information. New audience measurement and portal staff-note browsing are paused pending review. An internal record is not automatically excluded from your rights; we assess relevant records, applicable exceptions and information about other people before arranging a restricted response.</p>
        <p>We may need proportionate evidence of identity or authority before disclosing or changing information. Do not send identity documents unless we explain why they are needed and agree a suitable way to provide them. We will explain a refusal and how to challenge it; applicable rights to contact a regulator remain available.</p>
        <p>You cannot edit a saved birthday yourself. For an incorrect birthday or a registration stopped by the birthday check, use the subject “Birthday correction.” Explain the mistake and include any decision reference you have. A missing or invalid birthday is not a finding that you are underage. The operator will discuss what is needed to review it; do not send identity documents without being asked through an agreed secure route. A rejected signup is held in that browser session for up to 24 hours; there is no permanent identity ban from that marker. The operator can review a mistake and explain restarting after the hold. An existing account restriction remains until reviewed; waiting for a signup marker to expire does not remove it.</p>
        <p>To report an account that may not meet the age requirement, use the subject “Account eligibility” and include the account or Verse link and the reason for your concern. We investigate reports; a report alone is not proof that someone is underage. If review confirms a user is under 16, we restrict and close the account, with proportionate correction or reconsideration for mistakes. Restricting access does not itself erase data. A confirmed mistake can be corrected before cleanup is claimed; contact us promptly, because completed erasure cannot be undone. Legal documents, privacy/help and logout remain available. Known under-13 cases receive prompt, distinct child-privacy and local-law review, including required deletion and stopping unnecessary collection. This process is separate from ordinary account recovery. Do not send illegal imagery or unnecessary identity documents with a report.</p>
        <p><InfoLink to="/delete-account">Deleting your Rora account</InfoLink> explains both routes, including the one for people who can no longer sign in. You can request ordinary account deletion in Settings. It hides your content from ordinary Rora access, closes still-owned Verses and provides 30 days for an explicit Restore action; signing in alone does not cancel deletion. Previously transferred Verses continue, while your personal content follows deletion. If you need legal erasure or urgent removal, explain that in your request so it can be assessed separately from the recovery period.</p>
    </>,
  },
  {
    id: "copyright",
    title: "Copyright and other safety reports",
    body: <>
        <p>Send copyright notices to <a href="mailto:rora-contact@rorasocial.com">rora-contact@rorasocial.com</a>. Identify the protected work (or a representative list), the challenged material and its exact Rora location, and your name, address, telephone number and email. Include your physical or electronic signature, a good-faith statement that the use is not authorized by the rights holder, its agent or law, and a statement that the information is accurate and, under penalty of perjury, you are authorized to act for the owner. Consider fair use and other applicable exceptions.</p>
        <p>A complaint is an allegation, not a court finding. We review notices, seek necessary missing information, act promptly on valid notices and notify the uploader when we restrict an identified use. An incomplete copyright notice can still raise a separate safety concern.</p>
        <h3>Responding to a mistaken removal</h3>
        <p>You can ask for ordinary review using the decision reference. For a U.S. statutory counter-notice, identify the removed material and where it appeared, and provide your signature, name, address and telephone number. State under penalty of perjury that you believe in good faith the removal resulted from a mistake or misidentification. Consent to the jurisdiction of the Federal District Court for your address, or, if outside the United States, a judicial district where Rora may be found, and agree to accept service of process from the original notifier or their agent.</p>
        <p>We forward a valid counter-notice to the original notifier, including its required identifying and contact information, and explain the restoration timetable. Where this procedure applies, we restore the challenged access no earlier than 10 and no later than 14 business days after receiving a valid counter-notice, unless the notifier informs us that they filed a court action seeking an order restraining the challenged activity. Independent safety, account or other legal restrictions still apply. We review those reasons separately and explain any remaining restriction.</p>
        <h3>Review, disclosures and records</h3>
        <p>We may share the relevant notice and removal details with the uploader to explain the decision; we limit unrelated personal information. Counter-notices have the forwarding requirements above. Correspondence is restricted while the case is handled. At closure we remove unnecessary copied correspondence and verification material, and keep the closed case index for up to 90 days, with a necessity review within 30 days. A minimal active restriction record remains while needed to enforce the decision. A specific evidence hold needs a documented purpose, expiry and review; it does not authorize public delivery.</p>
        <p>Rora may restrict or terminate accounts in appropriate circumstances for repeated infringement, following review of the cases, mistakes, counter-notices and relevant circumstances. Unexamined complaint counts do not establish infringement. We accommodate and do not interfere with qualifying standard technical measures under U.S. copyright law.</p>
        <p>This reporting inbox remains available independently of DMCA registration. We have not verified a current Copyright Office agent designation and do not represent registration or safe-harbor eligibility as complete. The operator is Joshua Nyamori, publicly naym0ri. These U.S. copyright instructions do not replace privacy or safety reporting.</p>
        <p>For harassment, threats, fraud, privacy violations or child-exploitation concerns, identify the material and the safety issue. Do not download, forward or email child sexual abuse material. Give its location instead. We may restrict material urgently and preserve or report evidence where law requires.</p>
    </>,
  },
  {
    id: "policies",
    title: "Policies, in one place",
    body: <ul>
      <li><InfoLink to="/privacy">Privacy Policy</InfoLink></li>
      <li><InfoLink to="/terms">Terms of Service</InfoLink></li>
      <li><InfoLink to="/child-safety">Child safety standards</InfoLink></li>
      <li><InfoLink to="/delete-account">Delete your account</InfoLink></li>
    </ul>,
  },
];

export default function Contact() {
  return <LegalDocument title="Contact us" sections={sections} />;
}
