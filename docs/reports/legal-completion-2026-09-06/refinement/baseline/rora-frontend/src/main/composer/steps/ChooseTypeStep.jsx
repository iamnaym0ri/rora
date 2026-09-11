import { Image, MessageSquareText } from "lucide-react";
import { CONTENT_TYPES } from "../lib/composerContracts.js";

const OPTIONS = [
  {
    key: CONTENT_TYPES.TWEET,
    title: "Tweet",
    subtitle: "Text-first with optional media",
    Icon: MessageSquareText,
  },
  {
    key: CONTENT_TYPES.POST,
    title: "Post",
    subtitle: "Media-first post with optional caption",
    Icon: Image,
  },
];

export default function ChooseTypeStep({ value, onSelect }) {
  return (
    <section className="main-composer-step main-composer-choose-step">
      <div className="main-composer-step-head">
        <h3>Choose Content Type</h3>
        <p>Pick the publishing mode before you continue.</p>
      </div>
      <div className="main-composer-type-grid">
        {OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            className={`main-composer-type-card${value === option.key ? " is-active" : ""}`}
            onClick={() => onSelect(option.key)}
          >
            <option.Icon size={18} />
            <strong>{option.title}</strong>
            <small>{option.subtitle}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
