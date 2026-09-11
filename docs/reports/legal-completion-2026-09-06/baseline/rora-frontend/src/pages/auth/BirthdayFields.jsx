const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function BirthdayFields({ value, onChange, error = "", idPrefix = "birthday", disabled = false, compact = false }) {
  const [year = "", month = "", day = ""] = String(value || "").split("-");
  const currentYear = new Date().getUTCFullYear();
  const years = Array.from({ length: currentYear - 1899 }, (_, index) => currentYear - index);
  function update(part, next) {
    const date = { year, month, day, [part]: next };
    onChange(`${date.year}-${date.month}-${date.day}`);
  }
  return (
    <fieldset className={`signup-birthday${compact ? " is-compact" : ""}`} disabled={disabled} aria-describedby={`${idPrefix}-hint${error ? ` ${idPrefix}-error` : ""}`}>
      <legend>Birthday{compact && <span className="signup-birthday-note">16+ · Not public</span>}</legend>
      <div className="signup-birthday-fields">
        <label><span className="signup-sr-only">Birth month</span>
          <select aria-label="Birth month" autoComplete="bday-month" value={month} onChange={event => update("month", event.target.value)} required aria-invalid={Boolean(error)}>
            <option value="" disabled>Month</option>
            {months.map((name, index) => <option key={name} value={String(index + 1).padStart(2, "0")}>{name}</option>)}
          </select>
        </label>
        <label><span className="signup-sr-only">Birth day</span>
          <select aria-label="Birth day" autoComplete="bday-day" value={day} onChange={event => update("day", event.target.value)} required aria-invalid={Boolean(error)}>
            <option value="" disabled>Day</option>
            {Array.from({ length: 31 }, (_, index) => <option key={index} value={String(index + 1).padStart(2, "0")}>{index + 1}</option>)}
          </select>
        </label>
        <label><span className="signup-sr-only">Birth year</span>
          <select aria-label="Birth year" autoComplete="bday-year" value={year} onChange={event => update("year", event.target.value)} required aria-invalid={Boolean(error)}>
            <option value="" disabled>Year</option>
            {years.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      </div>
      <p className={compact ? "signup-sr-only" : "auth-entry-helper-copy"} id={`${idPrefix}-hint`}>We use your full birthday to check that you’re at least 16. Your birthday stays off your public profile.</p>
      {error && <p className="auth-entry-field-error" id={`${idPrefix}-error`} role="alert">{error}</p>}
    </fieldset>
  );
}
