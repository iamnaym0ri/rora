import { useRevealOnScroll } from "../hooks/useRevealOnScroll.js";

export default function Reveal({
  as: Tag = "div",
  className = "",
  delay = 0,
  children,
}) {
  const { ref, isVisible } = useRevealOnScroll();
  const classes = [className, "reveal", isVisible ? "is-visible" : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <Tag
      ref={ref}
      className={classes}
      style={{ "--reveal-delay": `${delay}ms` }}
    >
      {children}
    </Tag>
  );
}
