import { COMPOSER_STEPS } from "../lib/composerContracts.js";
import { X } from "lucide-react";

export default function ComposerProgressHeader({
  stepIndex = 0,
  onClose,
  onStepSelect,
  isStepEnabled,
}) {
  return (
    <header className="main-composer-header">
      <div className="main-composer-header-top">
        <h2>Create Content</h2>
        <button
          type="button"
          className="main-composer-close-btn"
          onClick={onClose}
          aria-label="Close composer"
          title="Close composer"
        >
          <X size={17} />
        </button>
      </div>
      <ol className="main-composer-progress" aria-label="Composer progress">
        {COMPOSER_STEPS.map((step, index) => (
          <li
            key={step.key}
            className={`main-composer-progress-item-wrap${index === stepIndex ? " is-active" : ""}${index < stepIndex ? " is-done" : ""}`}
          >
            <button
              type="button"
              className={`main-composer-progress-item${index === stepIndex ? " is-active" : ""}${index < stepIndex ? " is-done" : ""}`}
              onClick={() => onStepSelect?.(index)}
              disabled={isStepEnabled ? !isStepEnabled(index) : false}
            >
              <span>{step.label}</span>
            </button>
          </li>
        ))}
      </ol>
    </header>
  );
}
