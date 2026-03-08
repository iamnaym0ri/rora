export default function ComposerFooterNav({
  canGoBack = false,
  canGoNext = true,
  isLastStep = false,
  nextLabel = "Next",
  onBack,
  onNext,
  onPublish,
  publishing = false,
  validationMessage = "",
}) {
  return (
    <footer className="main-composer-footer">
      <div className="main-composer-footer-left">
        {canGoBack ? (
          <button
            type="button"
            className="main-composer-nav-btn"
            onClick={onBack}
            disabled={publishing}
          >
            Back
          </button>
        ) : null}
      </div>

      <div className="main-composer-footer-right">
        {validationMessage ? (
          <p className="main-composer-validation-msg">{validationMessage}</p>
        ) : null}

        {isLastStep ? (
          <button
            type="button"
            className="main-composer-nav-btn is-primary"
            onClick={onPublish}
            disabled={!canGoNext || publishing}
          >
            {publishing ? "Publishing..." : "Publish"}
          </button>
        ) : (
          <button
            type="button"
            className="main-composer-nav-btn is-primary"
            onClick={onNext}
            disabled={!canGoNext || publishing}
          >
            {nextLabel}
          </button>
        )}
      </div>
    </footer>
  );
}
