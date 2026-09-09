import { useEffect, useId, useRef, useState } from "react";
import { Icon, Logo, Star } from "./Primitives.jsx";
import { LINKS } from "../../lib/experienceContent.js";
const QUESTIONS = [
  [
    "What can I make?",
    "A Room Network for conversation, a Reader for writing, or a Showcase Wall for visual work. Each has three layouts and its own compatible finishes. The kind stays the same; the look can keep evolving.",
  ],
  [
    "Who can come in?",
    "You choose: invite only, unlisted, or public. Invite-only spaces are for people you invite. Unlisted spaces are reachable by address without being listed. Public spaces can appear in the Verse Library.",
  ],
  [
    "Does Rora create my content?",
    "Rora prepares the structure, appearance, and framing of your space. You add the posts, written works, images, and conversations that make it yours.",
  ],
  [
    "Can I be someone different in each place?",
    "Yes. One account, with a separate name, image, and bio for every Verse you’re in. Each place sees the version of you that you set up for it.",
  ],
  [
    "How do people find my Verse?",
    "You invite them, share the address, or list it in the Verse Library. Rora suggests places rather than posts, explains why, and lets you switch any of that off.",
  ],
  [
    "How do I start?",
    "Create a Rora account, head to Verses, and choose Create. Give your place a name, address, access setting, optional images, and a description. Or look around and find a Verse to join. Rora runs in your web browser, including on your phone.",
  ],
];
// Optional answers open in place. The column reserves room for its tallest
// answer up front, so opening one never moves the wordmark below it.
function Questions() {
  const [open, setOpen] = useState(-1);
  const list = useRef(null);
  const baseId = useId();
  useEffect(() => {
    const el = list.current;
    const reserve = () => {
      const eyebrow = el.querySelector(".eyebrow");
      const buttons = [...el.querySelectorAll(".question > button")];
      const answers = [...el.querySelectorAll(".answer-inner")];
      const box = getComputedStyle(el);
      const base =
        parseFloat(box.paddingTop) +
        parseFloat(box.paddingBottom) +
        eyebrow.offsetHeight +
        parseFloat(getComputedStyle(eyebrow).marginBottom) +
        buttons.reduce((sum, button) => sum + button.offsetHeight, 0) +
        buttons.length + 1;
      const tallest = Math.max(0, ...answers.map((a) => a.scrollHeight));
      el.style.minHeight = `${Math.ceil(base + tallest)}px`;
    };
    reserve();
    const observer = new ResizeObserver(reserve);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="questions" ref={list}>
      <p className="eyebrow">A FEW THINGS YOU MIGHT BE WONDERING</p>
      {QUESTIONS.map(([q, a], i) => (
        <div className={`question${open === i ? " is-open" : ""}`} key={q}>
          <button
            id={`${baseId}-q${i}`}
            aria-expanded={open === i}
            aria-controls={`${baseId}-a${i}`}
            onClick={() => setOpen((current) => (current === i ? -1 : i))}
          >
            {q}
            <Icon name="plus" size={19} />
          </button>
          <div
            className="answer"
            id={`${baseId}-a${i}`}
            role="region"
            aria-labelledby={`${baseId}-q${i}`}
            aria-hidden={open !== i}
          >
            <div className="answer-inner">
              <p>{a}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
export default function Closing() {
  return (
    <>
      <section className="closing-section" data-motion-scene>
        <div className="closing-invite">
          <p className="eyebrow">THERE’S ROOM FOR YOUR KIND OF DIFFERENT.</p>
          <h2>
            Your next
            <br />
            <em>favorite place.</em>
            <Star />
          </h2>
          <p className="lead">Find it. Make it. Make yourself at home.</p>
          <a className="button button-pink" href={LINKS.home}>
            Get started with Rora <Icon name="diagonal" />
          </a>
          <span className="closing-note">
            Log in or create an account, then explore or make a Verse.
          </span>
        </div>
        <Questions />
      </section>
      <footer className="site-footer">
        <a
          href="#top"
          className="footer-wordmark"
          aria-label="Rora, back to top"
        >
          <Logo />
        </a>
        <div className="footer-line">
          <span>© 2026 Rora</span>
          <span>Made for a little more you.</span>
          <nav aria-label="Legal and account links">
            <a href={LINKS.login}>Log in</a>
            <a href={LINKS.terms}>Terms</a>
            <a href={LINKS.privacy}>Privacy</a>
          </nav>
        </div>
        <p className="asset-note">
          Product images from Rora. Interactive places and people are examples.
          Demo photography from Rora’s Pexels image library.
        </p>
      </footer>
    </>
  );
}
