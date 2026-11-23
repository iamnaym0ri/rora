import LegalDocument from './legal/LegalDocument.jsx';
import InfoLink from './legal/InfoLink.jsx';
import { useLegalSelection } from './legal/currentLegal.js';

export default function CommunityGuidelines() {
  // Keep the published conduct rules tied to the Terms actually being served,
  // rather than copying a future legal revision into today's standards.
  const rules = useLegalSelection().current.terms.content.sections.find(section => section.id === 'community-rules-and-prohibited-conduct');
  if (!rules) throw new Error('The current Terms must include community rules.');
  return <LegalDocument title="Community guidelines" sections={[{
    id: 'scope', title: 'Everywhere on Rora', body: <>
      <p>These guidelines apply to posts, comments, direct messages, profiles, Verses and uploaded media. Private conversations and private Verses are covered too.</p>
      <p>Rora is a service for people aged 16 and older. Nudity and sexual content are not allowed on Rora.</p>
      <p>These standards sit alongside the <InfoLink to="/terms">Terms of Service</InfoLink> and <InfoLink to="/child-safety">child safety standards</InfoLink>.</p>
    </>,
  }, {
    ...rules, body: <>{rules.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</>,
  }, {
    id: 'child-safety', title: 'Protect children', body: <>
      <p>Child sexual abuse and exploitation, grooming, sextortion and sexualising minors are prohibited without exception. This includes computer-generated material.</p>
      <p>Do not download, screenshot, forward or email this material. Report its location on Rora instead. Read the <InfoLink to="/child-safety">child safety standards</InfoLink> for reporting instructions.</p>
    </>,
  }, {
    id: 'reporting', title: 'Report a concern or ask for review', body: <>
      <p>Use the report action on content or an account to tell us about a concern. You can also block or restrict an account to control contact.</p>
      <p>You do not need a Rora account to email <a href="mailto:rora-contact@rorasocial.com">rora-contact@rorasocial.com</a>. Include the relevant content link and what happened, without passwords, verification codes or illegal images.</p>
      <p>For an intimate image shared without consent, follow the <InfoLink to="/contact#intimate-image-removal">removal instructions</InfoLink>. For review of a moderation decision, include its reference when you <InfoLink to="/contact">contact us</InfoLink>.</p>
      <p>If someone is in immediate danger, contact local emergency services. Rora is not an emergency response service.</p>
    </>,
  }]} />;
}
