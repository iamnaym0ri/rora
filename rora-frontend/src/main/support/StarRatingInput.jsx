import { Star } from "lucide-react";

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export default function StarRatingInput({
  value,
  onChange,
  disabled = false,
  className = "",
}) {
  const stars = [1, 2, 3, 4, 5];

  function handleSelect(event, star) {
    if (disabled) return;
    const leftValue = star - 0.5;
    const rightValue = star;

    if (event?.detail === 0) {
      onChange(rightValue);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const offsetX = event.clientX - rect.left;
    const nextValue = offsetX <= rect.width / 2 ? leftValue : rightValue;
    onChange(nextValue);
  }

  return (
    <div className={`main-support-rating${className ? ` ${className}` : ""}`} role="group" aria-label="Feedback rating">
      <div className="main-support-rating__stars">
        {stars.map((star) => {
          const fill = clamp((Number(value || 0) - (star - 1)) * 100, 0, 100);
          const rightValue = star;

          return (
            <div key={`star-${star}`} className="main-support-rating__star-shell">
              <button
                type="button"
                className="main-support-rating__star-trigger"
                disabled={disabled}
                aria-label={`Rate Rora ${rightValue} star${rightValue === 1 ? "" : "s"}`}
                aria-pressed={Number(value) === rightValue}
                onClick={(event) => handleSelect(event, star)}
              />
              <span className="main-support-rating__star-base" aria-hidden="true">
                <Star size={28} stroke="currentColor" />
              </span>
              <span className="main-support-rating__star-fill" style={{ width: `${fill}%` }} aria-hidden="true">
                <Star size={28} fill="currentColor" stroke="currentColor" />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
