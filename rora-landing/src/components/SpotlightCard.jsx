import { useRef } from "react";

export default function SpotlightCard({ eyebrow, title, description, points }) {
  const ref = useRef(null);

  const handlePointerMove = (event) => {
    const node = ref.current;

    if (!node) {
      return;
    }

    const rect = node.getBoundingClientRect();
    node.style.setProperty("--spotlight-x", `${event.clientX - rect.left}px`);
    node.style.setProperty("--spotlight-y", `${event.clientY - rect.top}px`);
  };

  return (
    <article
      ref={ref}
      className="spotlight-card"
      onPointerMove={handlePointerMove}
    >
      <p className="spotlight-card__eyebrow">{eyebrow}</p>
      <h3>{title}</h3>
      <p className="spotlight-card__description">{description}</p>
      <ul className="spotlight-card__list">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </article>
  );
}
