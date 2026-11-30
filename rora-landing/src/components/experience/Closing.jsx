import { useEffect, useId, useRef, useState } from "react";
import { Icon, Logo, Star } from "./Primitives.jsx";
import { LINKS } from "../../lib/experienceContent.js";
import { asset } from "../../lib/asset.js";
// Where new accounts can be made: Terms r13 "Where Rora is available" (12 countries, in force from 2 Dec 2026) plus
// the live interim notice for the Philippines, Malaysia (18+) and Kenya (18+); the 18+ states from Terms r13.
const COUNTRIES =
  "the United States, Canada, Argentina, Chile, Costa Rica, Trinidad and Tobago, Japan, South Korea, Hong Kong, Singapore, the Philippines, Malaysia, Kenya, New Zealand and Switzerland";
const AGES =
  "You must be 16 or older, and 18 or older in Malaysia and Kenya, and in Mississippi, Tennessee, Texas, Utah and Louisiana.";
const QUESTIONS = [
  [
    "What is a Verse?",
    "A community with its own look, people and way of doing things. Some are Rora’s own, like the Aesthetic Verse. Others are made by people like you.",
  ],
  [
    "What can I build?",
    "A Reader for writing, a Showcase Wall for finished work, or a Channel Hub for conversation. Describe what it’s for and Rora picks the kind, layout and look. Restyle it later whenever you like.",
  ],
  [
    "Who can come in?",
    "You choose: invite only, unlisted (anyone with the link) or public (listed in the Library). People can ask to join an invite-only Verse, and you decide.",
  ],
  [
    "Does Rora use AI?",
    "Rora uses an AI tool from Anthropic to build a Verse, and asks before the first time. Only what you describe is shared: your name, messages and photos aren’t sent, and Anthropic doesn’t use your words to train its AI. What you post is yours.",
  ],
  [
    "Can I be someone different in each Verse?",
    "Yes. One account, with a subaccount in every Verse you join: its own name, picture, banner and bio. Your @handle stays the same.",
  ],
  ["Is Rora free?", "Yes. No ads and no purchases."],
  [
    "Who is Rora for?",
    "People aged 16 and over. Some places require 18 (see “Where can I sign up?”).",
  ],
  [
    "Where can I sign up?",
    `New accounts can be made in ${COUNTRIES}. ${AGES}`,
    true,
  ],
  [
    "Where can I get it?",
    "On iPhone from the App Store, and on the web at rorasocial.com. The Android app is in testing on Google Play.",
  ],
  [
    "How does Rora use my activity?",
    "To shape your feed and your Aesthetic taste profile. Turn learning off in Verse Settings → Data & Learning and Rora stops collecting and using it. In the Aesthetic Verse, “Start my taste over” resets what it learned. Accounts aged 16 or 17 get a feed that isn’t personalised.",
  ],
  [
    "Are messages and calls private?",
    "Direct messages are encrypted in transit and stored encrypted. Rora reads one only when reviewing a report, keeping a conversation linked to a child-safety report, or answering a lawful request. Calls are encrypted in transit and not recorded.",
  ],
  [
    "Can I delete my account?",
    "Yes, in Settings (Delete account). You have 30 days to change your mind.",
  ],
];
// Optional answers open in place. On wider screens the column reserves room for its tallest answer up front, so
// opening one never moves what follows; on a phone it doesn't, so no empty band sits above the footer.
function Questions() {
  const [open, setOpen] = useState(-1);
  const list = useRef(null);
  const baseId = useId();
  useEffect(() => {
    const el = list.current;
    const wide = window.matchMedia("(min-width: 800px)");
    const reserve = () => {
      if (!wide.matches) {
        el.style.minHeight = "";
        return;
      }
      const title = el.querySelector(".questions-title");
      const buttons = [...el.querySelectorAll(".question > h3")];
      const answers = [...el.querySelectorAll(".answer-inner")];
      const box = getComputedStyle(el);
      const base =
        parseFloat(box.paddingTop) +
        parseFloat(box.paddingBottom) +
        title.offsetHeight +
        parseFloat(getComputedStyle(title).marginBottom) +
        buttons.reduce((sum, button) => sum + button.offsetHeight, 0) +
        buttons.length +
        1;
      const tallest = Math.max(0, ...answers.map((a) => a.scrollHeight));
      el.style.minHeight = `${Math.ceil(base + tallest)}px`;
    };
    reserve();
    const observer = new ResizeObserver(reserve);
    observer.observe(el);
    wide.addEventListener("change", reserve);
    return () => {
      observer.disconnect();
      wide.removeEventListener("change", reserve);
    };
  }, []);
  return (
    <div className="questions" ref={list}>
      <h2 className="questions-title">A few things you might be wondering</h2>
      {QUESTIONS.map(([q, a, waitlist], i) => (
        <div className={`question${open === i ? " is-open" : ""}`} key={q}>
          <h3>
            <button
              id={`${baseId}-q${i}`}
              aria-expanded={open === i}
              aria-controls={`${baseId}-a${i}`}
              onClick={() => setOpen((current) => (current === i ? -1 : i))}
            >
              {q}
              <Icon name="plus" size={19} />
            </button>
          </h3>
          <div
            className="answer"
            id={`${baseId}-a${i}`}
            role="region"
            aria-labelledby={`${baseId}-q${i}`}
            aria-hidden={open !== i}
          >
            <div className="answer-inner">
              <p>
                {a}
                {waitlist && (
                  <>
                    {" "}
                    Not in one of these countries yet?{" "}
                    <a href={LINKS.waitlist} tabIndex={open === i ? 0 : -1}>
                      Join the waitlist
                    </a>
                    .
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
export default function Closing() {
  return (
    <section className="closing-section" id="get" data-motion-scene>
      <div className="closing-invite">
        <p className="eyebrow">THERE’S ROOM FOR YOUR KIND OF DIFFERENT.</p>
        <h2>
          Your next
          <br />
          <em>favorite place.</em>
          <Star />
        </h2>
        <p className="lead">Find it. Make it. Make yourself at home.</p>
        <ul className="get-rora" aria-label="Get Rora">
          <li className="get-tile get-tile-iphone">
            <span className="get-label">iPhone</span>
            <a
              className="app-store-badge"
              href={LINKS.appStore}
              aria-label="Download Rora on the App Store"
            >
              <img
                src={asset("badges/app-store-badge-black-en-us.svg")}
                alt="Download on the App Store"
                width="120"
                height="40"
              />
            </a>
            <span className="get-qr">
              <img
                src={asset("badges/app-store-qr.svg")}
                alt="QR code for Rora on the App Store"
                width="148"
                height="148"
              />
              <span>Scan with your phone camera</span>
            </span>
          </li>
          <li className="get-tile">
            <span className="get-label">Web</span>
            <p>Use Rora in any browser at rorasocial.com.</p>
            <a className="button" href={LINKS.web}>
              Use Rora on the web <Icon name="diagonal" size={17} />
            </a>
          </li>
          <li className="get-tile">
            <span className="get-label">Android</span>
            <p>
              In testing on Google Play. Until then, Rora works in your
              phone’s browser.
            </p>
          </li>
        </ul>
        <p className="closing-note">
          Already have an account? <a href={LINKS.login}>Sign in</a>
        </p>
        <p className="availability">
          New accounts can be made in {COUNTRIES}. {AGES}{" "}
          <span>
            Not in one of these countries yet?{" "}
            <a href={LINKS.waitlist}>Join the waitlist</a>.
          </span>
        </p>
      </div>
      <Questions />
    </section>
  );
}
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <a href="#top" className="footer-wordmark" aria-label="Rora, back to top">
        <Logo />
      </a>
      <div className="footer-line">
        <span>© 2026 Rora</span>
        <span>Made for a little more you.</span>
        <nav aria-label="Legal and account links">
          <a href={LINKS.login}>Sign in</a>
          <a href={LINKS.terms}>Terms</a>
          <a href={LINKS.privacy}>Privacy</a>
          <a href={LINKS.guidelines}>Community Guidelines</a>
          <a href={LINKS.childSafety}>Child Safety</a>
          <a href={LINKS.contact}>Contact</a>
        </nav>
      </div>
      <p className="asset-note">
        Product images are screens from the Rora app. Interactive places and
        people on this page are examples. Example photography from Pexels.
      </p>
      <p className="asset-note">
        Apple, the Apple logo and iPhone are trademarks of Apple Inc.,
        registered in the U.S. and other countries and regions. App Store is a
        service mark of Apple Inc. Google Play and Android are trademarks of
        Google LLC.
      </p>
    </footer>
  );
}
