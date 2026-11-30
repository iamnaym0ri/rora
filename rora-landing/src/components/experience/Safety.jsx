import { Icon, Star } from "./Primitives.jsx";
import { LINKS } from "../../lib/experienceContent.js";
// Every line here follows Rora's Terms and Privacy Policy (the versions in force from 2 December 2026) and the
// Community Guidelines; see the landing refresh receipt's claim table. Never a guarantee, never more than they say.
export default function Safety() {
  return (
    <section className="safety-section" id="safety" data-motion-scene>
      <div className="safety-heading">
        <p className="eyebrow">YOUR SPACE, YOUR BOUNDARIES</p>
        <h2>
          Made to feel <em>safe.</em>
          <Star />
        </h2>
      </div>
      <ul className="safety-list">
        <li>
          <Icon name="person" size={20} />
          <p>
            Rora is for people aged 16 and over. Accounts aged 16 or 17 get extra
            protection: direct messages and calls only with people they follow
            or have added as friends, no personalised feed, and they aren’t
            suggested to adults in search unless they’re friends.
          </p>
        </li>
        <li>
          <Icon name="chat" size={20} />
          <p>
            Before a message, comment or profile is sent or saved, its text is
            checked. Slurs and direct threats are refused. Ordinary swearing
            isn’t on the lists.
          </p>
        </li>
        <li>
          <Icon name="image" size={20} />
          <p>
            Every image and video is checked against known child sexual abuse
            material before it’s stored, and checked for nudity. Rora doesn’t
            allow nudity or sexual content.
          </p>
        </li>
        <li>
          <Icon name="bell" size={20} />
          <p>
            Report content or an account, block anyone, and ask for a review of
            a decision. You can report someone from inside a call.
          </p>
        </li>
        <li>
          <Icon name="lock" size={20} />
          <p>
            Choose who can see your profile, message you and send you friend
            requests.
          </p>
        </li>
      </ul>
      <p className="safety-privacy">
        No ads, no purchases. Direct messages are encrypted in transit and
        stored encrypted, but Rora can read them for moderation, child safety
        and lawful requests. Calls are encrypted in transit and not recorded.
      </p>
      <nav className="safety-links" aria-label="Safety and privacy pages">
        <a href={LINKS.guidelines}>
          Community Guidelines <Icon name="diagonal" size={15} />
        </a>
        <a href={LINKS.childSafety}>
          Child Safety <Icon name="diagonal" size={15} />
        </a>
        <a href={LINKS.privacy}>
          Privacy Policy <Icon name="diagonal" size={15} />
        </a>
      </nav>
    </section>
  );
}
