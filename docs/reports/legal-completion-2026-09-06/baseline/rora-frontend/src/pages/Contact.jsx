import { ArrowUpRight, Mail } from "lucide-react";
import InfoPageFrame from "./legal/InfoPageFrame.jsx";
import InfoLink from "./legal/InfoLink.jsx";

export default function Contact() {
  return <InfoPageFrame title="Contact us" className="contact-page">
    <main className="contact-main">
      <section className="contact-card" aria-labelledby="contact-title">
        <Mail size={28} aria-hidden="true" />
        <h2 id="contact-title">Let’s talk.</h2>
        <p>Contact Rora for account help, privacy requests, safety or content reports, decision review, and feedback. You can use this route without an account or access to a Verse.</p>
        <a className="contact-email" href="mailto:rora-contact@rorasocial.com">rora-contact@rorasocial.com <ArrowUpRight size={19} aria-hidden="true" /></a>
        <p className="contact-note">Include the relevant account or content link, what happened, and the help you need. For an appeal, include the decision reference if available. Do not send passwords, verification codes, or illegal images.</p>
        <p className="contact-note">You can report an intimate image shared without consent, including a synthetic image, without owning its copyright. Send its location and a safe way to contact you; do not attach the image.</p>
        <p className="contact-note">If someone is in immediate danger, contact local emergency services. Rora is not an emergency response service.</p>
      </section>
      <section className="contact-policy-links" aria-labelledby="contact-policy-title">
        <p className="info-eyebrow" id="contact-policy-title">Policies, in one place</p>
        <InfoLink to="/privacy">Privacy Policy <ArrowUpRight size={18} aria-hidden="true" /></InfoLink>
        <InfoLink to="/terms">Terms of Service <ArrowUpRight size={18} aria-hidden="true" /></InfoLink>
      </section>
    </main>
  </InfoPageFrame>;
}
