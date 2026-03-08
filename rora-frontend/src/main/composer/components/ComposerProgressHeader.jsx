import { COMPOSER_STEPS } from "../lib/composerContracts.js";

export default function ComposerProgressHeader({
  stepIndex = 0,
  onClose,
}) {
  return (
    <header className="main-composer-header">
      <div className="main-composer-header-top">
        <h2>Create On Main</h2>
        <button
          type="button"
          className="main-composer-close-btn"
          onClick={onClose}
        >
          Close
        </button>
      </div>
      <ol className="main-composer-progress" aria-label="Composer progress">
        {COMPOSER_STEPS.map((step, index) => (
          <li
            key={step.key}
            className={`main-composer-progress-item${index === stepIndex ? " is-active" : ""}${index < stepIndex ? " is-done" : ""}`}
          >
            <span>{step.label}</span>
          </li>
        ))}
      </ol>
    </header>
  );
}
