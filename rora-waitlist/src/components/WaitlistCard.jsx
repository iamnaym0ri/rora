import { useState } from "react";
import OptionalFields from "./OptionalFields.jsx";
import { useWaitlistForm } from "../hooks/useWaitlistForm.js";

function SuccessState({ content, instagramUrl }) {
  return (
    <div
      className="waitlist-card__success"
      data-testid="success-state"
      aria-live="polite"
    >
      <div className="waitlist-card__success-mark" aria-hidden="true">
        ✓
      </div>
      <div>
        <h2>{content.successTitle}</h2>
        <p>{content.successBody}</p>
      </div>
      {instagramUrl ? (
        <div>
          <p>{content.successInstagramLine}</p>
          <a
            className="waitlist-card__cta"
            href={instagramUrl}
            target="_blank"
            rel="noreferrer"
          >
            Follow the journey on Instagram
          </a>
        </div>
      ) : null}
    </div>
  );
}

export default function WaitlistCard({ content, instagramUrl }) {
  const {
    fields,
    isSubmitting,
    isSuccess,
    errorMessage,
    liveMessage,
    handleFieldChange,
    handleSubmit,
  } = useWaitlistForm();
  const [optionalOpen, setOptionalOpen] = useState(false);

  const statusTone = (() => {
    if (!liveMessage) return "";
    if (errorMessage) return "error";
    if (isSubmitting) return "loading";
    return "";
  })();

  const handleToggle = () => {
    setOptionalOpen((current) => !current);
  };

  if (isSuccess) {
    return (
      <section className="waitlist-card" aria-label="Waitlist confirmation">
        <div className="waitlist-card__inner">
          <SuccessState content={content} instagramUrl={instagramUrl} />
        </div>
      </section>
    );
  }

  return (
    <section className="waitlist-card" aria-label="Waitlist signup">
      <div className="waitlist-card__inner">
        <div className="waitlist-card__eyebrow">Rora waitlist</div>
        <h2 className="waitlist-card__title">Request early access</h2>
        <p className="waitlist-card__subcopy">
          Leave your email first. Add the rest only if you want to.
        </p>

        <p className="sr-only" aria-live="polite">
          {liveMessage}
        </p>

        {liveMessage ? (
          <p
            className="waitlist-card__status"
            data-testid="status-message"
            data-tone={statusTone}
            role={errorMessage ? "alert" : "status"}
          >
            {liveMessage}
          </p>
        ) : null}

        <form
          className="waitlist-form"
          data-testid="waitlist-form"
          onSubmit={handleSubmit}
          noValidate
        >
          <fieldset disabled={isSubmitting}>
            <div className="waitlist-form__stack">
              <div className="field">
                <label htmlFor="waitlist-email">Email</label>
                <input
                  id="waitlist-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  required
                  value={fields.email}
                  onChange={handleFieldChange}
                />
              </div>

              <OptionalFields
                expanded={optionalOpen}
                onToggle={handleToggle}
                fields={fields}
                onFieldChange={handleFieldChange}
              />

              <button
                type="submit"
                className="waitlist-form__submit"
                data-testid="submit-button"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Joining..." : content.buttonLabel}
              </button>
            </div>
          </fieldset>
        </form>

        {content.reassuranceLine ? (
          <p className="waitlist-card__meta">{content.reassuranceLine}</p>
        ) : null}
      </div>
    </section>
  );
}
