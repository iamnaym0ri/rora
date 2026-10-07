import { APPLICABLE_REASON_CODES } from "../lib/constants.js";
import { formatReasonCode } from "../lib/format.js";

export default function ReasonCodeField({
  value = [],
  onChange,
  label = "Reason codes",
  required = false,
}) {
  function toggleReason(reasonCode) {
    const nextValue = value.includes(reasonCode)
      ? value.filter((entry) => entry !== reasonCode)
      : [...value, reasonCode];

    onChange(nextValue);
  }

  return (
    <fieldset className="reason-field">
      <legend>
        {label}
        {required ? " *" : ""}
      </legend>
      <div className="reason-field__grid">
        {APPLICABLE_REASON_CODES.map((reasonCode) => (
          <label key={reasonCode} className="reason-field__option">
            <input
              type="checkbox"
              checked={value.includes(reasonCode)}
              onChange={() => toggleReason(reasonCode)}
            />
            <span>{formatReasonCode(reasonCode)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
